import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { MAX_TICKS, replayProject, TICK_MS, traceSchema } from "@oddly/shared/engine";
import {
  PARTY_VERSION,
  PARTY_PHRASES,
  PARTY_STICKERS,
  partyGames,
  partyHourGames,
  validDistribution,
  isCoGame,
  partyReplay,
} from "@oddly/shared/party";
import { prisma } from "../db/client.js";
import { getAuthAccount } from "../auth/tokens.js";
import { partyHourDay } from "../services/party-hour.js";
import {
  type Room,
  type Input,
  fail,
  partySettings,
  lookup,
  reconcile,
  active,
  view,
  changeMember,
  inCircle,
  conflicts,
  currentRound,
  inputs,
  advanceClock,
  events,
  phase,
  seal,
  buildBoard,
  editionNumber,
  HOST_GRACE,
  raceChoices,
  raceDocument,
} from "../services/party-state.js";

const uuid = z.string().uuid(),
  roomKind = z.enum(["friends", "twins"]);
const token = z.string().regex(/^[\w-]{32}$/);
const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("ready"), enabled: z.boolean() }).strict(),
  z
    .object({
      action: z.enum(["approve", "deny", "block", "transfer"]),
      seat: z.number().int().min(1).max(24),
    })
    .strict(),
  z.object({ action: z.enum(["leave", "next", "skip", "finish", "rotate"]) }).strict(),
  z
    .object({
      action: z.literal("start"),
      game: z.enum(partyGames),
      partial: z.boolean().optional(),
      project: uuid.optional(),
    })
    .strict(),
  z.object({ action: z.literal("finish-race"), match: z.number().int().min(1), round: z.number().int().min(1),
    ticks: z.number().int().min(1).max(MAX_TICKS), inputs: traceSchema }).strict(),
  z
    .object({
      action: z.literal("answer"),
      match: z.number().int().min(1),
      round: z.number().int().min(1),
      choice: z.number().int().min(0).max(5),
      guess: z.number().int().min(0).max(5).optional(),
      distribution: z.array(z.number().int().min(0).max(100)).max(6).optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal("move"),
      match: z.number().int().min(1),
      round: z.number().int().min(1),
      id: uuid,
      move: z.enum(["left", "right", "up", "down", "beat"]),
    })
    .strict(),
  z.object({ action: z.literal("mark"), mark: z.string().max(40) }).strict(),
  z.object({ action: z.enum(["share", "rematch"]), enabled: z.boolean() }).strict(),
]);
const makeToken = () => randomBytes(24).toString("base64url");
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const rules = { maxWait: 8000, timeout: 8000 };
const writeRate = { config: { rateLimit: { max: 120, timeWindow: "1 minute" } } };

async function identity(req: Parameters<typeof getAuthAccount>[0]) {
  const account = (await getAuthAccount(req))?.accountId;
  if (!account) return null;
  const [player] = await prisma.$queryRaw<{ id: string }[]>`
    SELECT p.id FROM players p JOIN accounts a ON a.id=p.account_id
    WHERE a.id=${account} AND a.deleted_at IS NULL AND p.age_confirmed_at IS NOT NULL ORDER BY p.id LIMIT 1`;
  return player ? { account, player: player.id } : null;
}

export const partyRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook("onRequest", async (_, reply) => {
    reply.header("Cache-Control", "private,no-store");
  });
  app.get("/v1/parties", async (req, reply) => {
    const player = await identity(req);
    if (!player) return reply.code(401).send(fail(401, "Sign in and confirm your age to play."));
    const [rooms, settings, [reminder]] = await Promise.all([
      prisma.$queryRaw`SELECT r.id,r.kind,r.phase,r.expires_at AS expires,m.status FROM party_members m JOIN party_rooms r ON r.id=m.room_id
        WHERE m.account_id=${player.account} AND m.status IN ('active','waiting') AND r.expires_at>clock_timestamp()
        ORDER BY r.created_at DESC LIMIT 15`,
      partySettings(prisma),
      prisma.$queryRaw<
        { enabled: boolean }[]
      >`SELECT EXISTS(SELECT 1 FROM party_reminders WHERE account_id=${player.account}) enabled`,
    ]);
    return { rooms, ...settings, reminder: reminder?.enabled ?? false };
  });
  app.get("/v1/parties/races", async (req, reply) => {
    if (!(await identity(req))) return reply.code(401).send(fail(401, "Sign in to see Party races."));
    return { games: (await raceChoices(prisma)).map(({ id, name }) => ({ id, name })) };
  });
  app.get("/v1/parties/:id/race", async (req, reply) => {
    const player = await identity(req), id = uuid.safeParse((req.params as { id: string }).id);
    if (!player || !id.success) return reply.code(404).send(fail(404, "This race is unavailable."));
    const out = await prisma.$transaction(async (db) => {
      const room = await lookup(db, id.data, player.account);
      if (!room || room.phase !== "play") return fail(404, "This race is unavailable.");
      const state = await reconcile(db, room, player.account);
      const mine = active(state).find((member) => member.account_id === player.account);
      const round = await currentRound(db, room);
      if (!mine || !round?.board.race || round.status !== "open" || !round.roster.includes(mine.seat))
        return fail(404, "This race is unavailable.");
      if (state.now < +round.opens_at || state.now >= +round.closes_at)
        return fail(409, "The race board opens with the start signal.");
      const document = await raceDocument(db, round.board.race);
      return document ? { document, match: round.match_no, round: round.round_no } : fail(404, "This board is unavailable.");
    }, rules);
    return "status" in out ? reply.code(out.status).send(out) : out;
  });
  app.post(
    "/v1/parties",
    { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const player = await identity(req);
      const parsed = z
        .discriminatedUnion("action", [
          z
            .object({
              action: z.literal("create"),
              kind: roomKind,
              edition: z.boolean().optional(),
            })
            .strict(),
          z.object({ action: z.literal("join"), token }).strict(),
          z.object({ action: z.literal("reminder"), enabled: z.boolean() }).strict(),
        ])
        .safeParse(req.body);
      if (!player) return reply.code(401).send(fail(401, "Sign in and confirm your age to play."));
      if (!parsed.success) return reply.code(400).send(fail(400, "Invalid party action."));
      const c = parsed.data,
        account = player.account;
      const outcome = await prisma.$transaction(async (db) => {
        if (c.action === "reminder") {
          if (c.enabled)
            await db.$executeRaw`INSERT INTO party_reminders(account_id) VALUES(${account}) ON CONFLICT DO NOTHING`;
          else {
            await db.$executeRaw`DELETE FROM party_reminders WHERE account_id=${account}`;
            await db.$executeRaw`UPDATE ot_news SET due=NULL,seen=coalesce(seen,now()) WHERE recipient=${account} AND kind='party_hour' AND delivered IS NULL`;
          }
          return { reminder: c.enabled };
        }
        if (c.action === "create") {
          await db.$queryRaw`SELECT id FROM accounts WHERE id=${account} FOR UPDATE`;
          const [counts] = await db.$queryRaw<{ recent: number; open: number }[]>`
          SELECT count(*)::int recent,count(*) FILTER(WHERE expires_at>now() AND phase<>'finished')::int open
          FROM party_rooms WHERE creator=${account} AND created_at>now()-interval '1 day'`;
          if ((counts?.recent ?? 0) >= 10 || (counts?.open ?? 0) >= 3)
            return fail(429, "You’ve reached your room limit for now.");
          const id = randomUUID(),
            invite = makeToken();
          const settings = await partySettings(db);
          const edition = c.edition ? partyHourDay(new Date(), settings.hour) : null;
          if (c.edition && !edition)
            return fail(409, "Party Hour is closed. You can still open a regular room.");
          const capacity = c.kind === "twins" ? 4 : settings.capacity;
          await db.$executeRaw`
          INSERT INTO party_rooms(id,creator,host,kind,capacity,invite_hash,expires_at,edition_day)
          VALUES(${id},${account},${account},${c.kind},${capacity},${digest(invite)},clock_timestamp()+interval '2 hours',${edition}::date)`;
          await db.$executeRaw`INSERT INTO party_members(room_id,account_id,seat,status) VALUES(${id},${account},1,'active')`;
          return { id, token: invite };
        }
        const [room] = await db.$queryRaw<
          Room[]
        >`SELECT * FROM party_rooms WHERE invite_hash=${digest(c.token)} AND expires_at>clock_timestamp() FOR UPDATE`;
        if (!room || room.phase === "finished") return fail(404, "This invitation is unavailable.");
        const s = await reconcile(db, room);
        if (s.room.phase === "finished") return fail(404, "This invitation is unavailable.");
        const existing = s.members.find((x) => x.account_id === account);
        if (existing?.status === "active" || existing?.status === "waiting") return { id: room.id };
        if (room.kind === "twins" && !(await inCircle(db, room.creator, account)))
          return fail(404, "This invitation is unavailable.");
        if (
          (await conflicts(db, [...active(s).map((m) => m.account_id), account])).some(
            (p) => p.blocker === account || p.target === account
          )
        )
          return fail(404, "This invitation is unavailable.");
        const [old] = await db.$queryRaw<
          { status: string }[]
        >`SELECT status FROM party_members WHERE room_id=${room.id} AND account_id=${account}`;
        if (old) return fail(404, "This invitation is unavailable.");
        if (
          active(s).length >= room.capacity ||
          s.members.filter((m) => m.status === "waiting").length >= 8
        )
          return fail(409, "The room has no available requests.");
        const [next] = await db.$queryRaw<
          { seat: number }[]
        >`SELECT (coalesce(max(seat),0)+1)::int seat FROM party_members WHERE room_id=${room.id}`;
        if (!next || next.seat > 24) return fail(409, "The room has reached its invitation limit.");
        await db.$executeRaw`INSERT INTO party_members(room_id,account_id,seat,status) VALUES(${room.id},${account},${next.seat},'waiting')`;
        return { id: room.id };
      }, rules);
      return "status" in outcome ? reply.code(outcome.status).send(outcome) : outcome;
    }
  );
  app.get(
    "/v1/parties/:id",
    { config: { rateLimit: { max: 150, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const player = await identity(req),
        id = uuid.safeParse((req.params as { id: string }).id);
      if (!player) return reply.code(401).send(fail(401, "Sign in and confirm your age to play."));
      if (!id.success) return reply.code(404).send(fail(404, "This room is unavailable."));
      const out = await prisma.$transaction(async (db) => {
        const r = await lookup(db, id.data, player.account);
        return r
          ? view(db, await reconcile(db, r, player.account), player.account)
          : fail(404, "This room is unavailable.");
      }, rules);
      return "status" in out ? reply.code(out.status).send(out) : out;
    }
  );
  app.post("/v1/parties/:id", writeRate, async (req, reply) => {
    const player = await identity(req),
      id = uuid.safeParse((req.params as { id: string }).id),
      parsed = command.safeParse(req.body);
    if (!player || !id.success) return reply.code(404).send(fail(404, "This room is unavailable."));
    if (!parsed.success) return reply.code(400).send(fail(400, "Invalid room action."));
    const account = player.account,
      c = parsed.data;
    const out = await prisma.$transaction(async (db) => {
      const r = await lookup(db, id.data, account);
      if (!r) return fail(404, "This room is unavailable.");
      const s = await reconcile(db, r, account);
      const mine = s.members.find(
        (m) => m.account_id === account && ["active", "waiting"].includes(m.status)
      );
      if (!mine) return fail(404, "This room is unavailable.");
      if (c.action === "leave") {
        await changeMember(db, s, mine, "left");
        await reconcile(db, r);
        return { left: true };
      }
      if (mine.status !== "active") return fail(403, "Wait for the host to approve your request.");
      if (
        ["approve", "deny", "transfer", "start", "next", "skip", "finish", "rotate"].includes(
          c.action
        ) &&
        r.host !== account
      )
        return fail(403, "Only the host can do that.");
      const round = r.phase === "lobby" ? undefined : await currentRound(db, r);
      const rows =
        round && (r.phase === "play" || c.action === "answer" || c.action === "move" || c.action === "finish-race")
          ? await inputs(db, s, round)
          : [];
      if (round && r.phase === "play") await advanceClock(db, s, round, rows);
      if (
        c.action === "approve" ||
        c.action === "deny" ||
        c.action === "block" ||
        c.action === "transfer"
      ) {
        const target = s.members.find(
          (m) =>
            m.seat === c.seat &&
            m.account_id !== account &&
            ["active", "waiting"].includes(m.status)
        );
        if (!target) return fail(404, "This seat is unavailable.");
        if (c.action === "block") {
          if (target.status !== "active") return fail(404, "This seat is unavailable.");
          const [peer] = await db.$queryRaw<{ id: string }[]>`SELECT id FROM players
            WHERE account_id=${target.account_id} AND age_confirmed_at IS NOT NULL ORDER BY id LIMIT 1`;
          if (!peer) return fail(404, "This seat is unavailable.");
          await db.block.upsert({
            where: { blocker_id_blocked_id: { blocker_id: player.player, blocked_id: peer.id } },
            create: { blocker_id: player.player, blocked_id: peer.id },
            update: {},
          });
          await db.$executeRaw`
            UPDATE orbits o SET status='ended',ended_on=current_date,ended_by=${player.player},updated_at=now()
            FROM players a,players b WHERE o.player_a_id=a.id AND o.player_b_id=b.id AND o.status='active'
              AND ((a.account_id=${account} AND b.account_id=${target.account_id}) OR (a.account_id=${target.account_id} AND b.account_id=${account}))`;
          await changeMember(db, s, target, "removed");
        } else if (c.action === "transfer") {
          if (target.status !== "active") return fail(409, "Choose a player already in the room.");
          r.host = target.account_id;
          await db.$executeRaw`UPDATE party_rooms SET host=${r.host} WHERE id=${r.id}`;
        } else {
          if (target.status !== "waiting")
            return fail(409, "This request has already been handled.");
          if (c.action === "approve") {
            if (r.phase !== "lobby" || active(s).length >= r.capacity)
              return fail(409, "Approve players from a lobby with an open seat.");
            if (
              (await conflicts(db, [...active(s).map((m) => m.account_id), target.account_id]))
                .length
            )
              return fail(404, "This seat is unavailable.");
          }
          await changeMember(db, s, target, c.action === "approve" ? "active" : "removed");
        }
      } else if (c.action === "ready") {
        if (r.phase !== "lobby") return fail(409, "Readiness is changed in the lobby.");
        mine.ready = c.enabled;
        await db.$executeRaw`UPDATE party_members SET ready=${c.enabled} WHERE room_id=${r.id} AND account_id=${account}`;
      } else if (c.action === "rotate") {
        if (r.phase === "finished") return fail(409, "This room has finished.");
        const invite = makeToken();
        await db.$executeRaw`UPDATE party_rooms SET invite_hash=${digest(invite)} WHERE id=${r.id}`;
        for (const m of s.members.filter((m) => m.status === "waiting"))
          await changeMember(db, s, m, "removed");
        return { token: invite };
      } else if (c.action === "start") {
        const players = active(s);
        const day = r.edition_day ? editionNumber(r.edition_day) : null;
        const scheduled = day === null ? null : partyHourGames(day);
        if (
          r.phase !== "lobby" ||
          r.round_no >= (scheduled?.length ?? 8) ||
          players.length < 2 ||
          players.some((m) => !m.ready || s.now - m.seen_at.getTime() >= HOST_GRACE)
        )
          return fail(409, "Two or more online players must all be ready in the lobby.");
        const game = scheduled?.[r.round_no] ?? c.game;
        const seed = day === null ? undefined : day * 67 + r.round_no * 13 + r.match_no;
        const seats = players.map((m) => m.seat);
        const selected = game === "race" && c.project ? (await raceChoices(db, c.project))[0] : undefined;
        if (game === "race" && !selected) return fail(404, "Choose a published Workshop race.");
        const board = game === "race" ? { name: selected!.name, prompt: "Finish the same course before the other seats.", options: [], race: selected!.revision } : buildBoard(game, !!c.partial, seed);
        const coop = isCoGame(game),
          opens = s.now + (game === "echo" ? 6000 : 3500),
          closes = Math.min(r.expires_at.getTime(), opens + (game === "echo" ? 8500 : game === "race" ? 90000 : 60000));
        if (closes - opens < 8000) return fail(409, "This room is nearly out of time.");
        r.round_no++;
        const offset = (r.round_no - 1) % seats.length;
        const roster = coop ? [seats[offset]!, seats[(offset + 1) % seats.length]!] : seats;
        await db.$executeRaw`
          INSERT INTO party_rounds(room_id,match_no,round_no,version,game,board,roster,opens_at,closes_at)
          VALUES(${r.id},${r.match_no},${r.round_no},${PARTY_VERSION},${game},${JSON.stringify(board)}::jsonb,${roster}::smallint[],${new Date(opens)},${new Date(closes)})`;
        await db.$executeRaw`UPDATE party_rooms SET round_no=${r.round_no} WHERE id=${r.id}`;
        await phase(db, s, "play");
      } else if (c.action === "answer" || c.action === "move" || c.action === "finish-race") {
        if (
          !round ||
          round.version !== PARTY_VERSION ||
          round.match_no !== c.match ||
          round.round_no !== c.round ||
          !round.roster.includes(mine.seat)
        )
          return fail(409, "Refresh to play the current round.");
        const prior = rows.find((i) => i.seat === mine.seat),
          elapsed = s.now - round.opens_at.getTime();
        if ((c.action === "answer" || c.action === "finish-race") && prior) return view(db, s, account);
        if (
          c.action === "move" &&
          Array.isArray(prior?.value) &&
          prior.value.some((event) => event.id === c.id)
        )
          return view(db, s, account);
        if (
          round.status !== "open" ||
          s.now >= round.closes_at.getTime() ||
          elapsed < (round.board.flash ? 2600 : 0)
        )
          return fail(409, "This round is outside its play window.");
        let value: Input["value"];
        if (c.action === "finish-race") {
          if (round.game !== "race" || !round.board.race || c.ticks * TICK_MS > elapsed + TICK_MS)
            return fail(400, "Only a completed run from this race can score.");
          const document = await raceDocument(db, round.board.race);
          const verified = document && replayProject(document, { role: 0, ticks: c.ticks, inputs: c.inputs });
          if (!verified || !verified.valid || !verified.frame?.result?.win)
            return fail(400, "Finish the course to record a race time.");
          value = { race: true };
        } else if (c.action === "answer") {
          const size = round.board.options.length;
          if (
            isCoGame(round.game) || round.game === "race" ||
            c.choice >= size ||
            (round.game === "crowd" && !validDistribution(c.distribution, size)) ||
            (["odd", "prediction"].includes(round.game) && (c.guess == null || c.guess >= size))
          )
            return fail(400, "Choose a valid answer for this puzzle.");
          value = { choice: c.choice, guess: c.guess, distribution: c.distribution };
        } else {
          if (!isCoGame(round.game)) return fail(400, "This round takes a sealed answer.");
          const stream = events(rows);
          if (stream.length >= 48) return fail(409, "This puzzle has reached its move limit.");
          const event = {
            id: c.id,
            seat: mine.seat,
            move: c.move,
            ms: elapsed,
            order: stream.length,
          };
          const before = partyReplay(round.game, round.roster, stream);
          const after = partyReplay(round.game, round.roster, [...stream, event]);
          if (after.accounted === before.accounted) return view(db, s, account);
          value = [...(Array.isArray(prior?.value) ? prior.value : []), event];
        }
        await db.$executeRaw`
          INSERT INTO party_inputs(room_id,match_no,round_no,account_id,value,submitted_at)
          VALUES(${r.id},${r.match_no},${r.round_no},${account},${JSON.stringify(value)}::jsonb,${new Date(s.now)})
          ON CONFLICT(room_id,match_no,round_no,account_id) DO UPDATE SET value=excluded.value,submitted_at=excluded.submitted_at`;
      } else if (c.action === "skip" || c.action === "finish" || c.action === "next") {
        if (r.phase === "finished") return fail(409, "This room has finished.");
        if (c.action !== "next" && round?.game === "race" && round.status === "open" && rows.length)
          return fail(409, "This race already has a finisher. Let the table finish this round.");
        if (c.action === "skip") {
          if (!round || round.status !== "open")
            return fail(409, "Only an open round can be skipped.");
          await seal(db, s, round, "skipped");
        } else if (c.action === "next") {
          if (
            r.phase !== "reveal" ||
            r.round_no >= (r.edition_day ? partyHourGames(editionNumber(r.edition_day)).length : 8)
          )
            return fail(409, "Finish the current game first.");
          await db.$executeRaw`UPDATE party_members SET ready=false WHERE room_id=${r.id}`;
          s.members.forEach((m) => {
            m.ready = false;
          });
          await phase(db, s, "lobby");
        } else {
          if (round?.status === "open") await seal(db, s, round, "skipped");
          await phase(db, s, "finished");
        }
      } else if (c.action === "share" || c.action === "rematch") {
        if (r.phase !== "finished") return fail(409, "Finish the game first.");
        if (c.action === "share") {
          mine.sharing = c.enabled;
          await db.$executeRaw`UPDATE party_members SET sharing=${c.enabled} WHERE room_id=${r.id} AND account_id=${account}`;
        } else {
          if (r.match_no >= 4) return fail(409, "Create a new party for more rematches.");
          mine.rematch = c.enabled;
          await db.$executeRaw`UPDATE party_members SET rematch=${c.enabled} WHERE room_id=${r.id} AND account_id=${account}`;
          if (active(s).length >= 2 && active(s).every((m) => m.rematch)) {
            r.match_no++;
            r.round_no = 0;
            await db.$executeRaw`UPDATE party_rooms SET match_no=${r.match_no},round_no=0 WHERE id=${r.id}`;
            await db.$executeRaw`UPDATE party_members SET ready=false,sharing=false,rematch=false WHERE room_id=${r.id}`;
            s.members.forEach((m) => {
              m.ready = false;
              m.sharing = false;
              m.rematch = false;
            });
            await phase(db, s, "lobby");
          }
        }
      } else if (c.action === "mark") {
        if (!Object.hasOwn(PARTY_STICKERS, c.mark) && !Object.hasOwn(PARTY_PHRASES, c.mark))
          return fail(400, "Choose a room sticker or preset phrase.");
        const [limit] = await db.$queryRaw<
          { n: number }[]
        >`SELECT count(*)::int n FROM party_marks WHERE room_id=${r.id} AND account_id=${account} AND created_at>now()-interval '1 minute'`;
        if ((limit?.n ?? 0) >= 8)
          return fail(429, "Give the room a moment before sending another mark.");
        await db.$executeRaw`INSERT INTO party_marks(room_id,account_id,mark) VALUES(${r.id},${account},${c.mark})`;
      }
      return view(db, s, account);
    }, rules);
    return "status" in out ? reply.code(out.status).send(out) : out;
  });
};
