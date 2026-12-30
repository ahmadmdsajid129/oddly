import { createHash, randomBytes, randomInt, randomUUID } from "node:crypto";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { dropOpensAt, getTwinDay, offsetDate, type Prisma } from "@oddly/shared";
import {
  ENGINE_VERSION,
  authoredPaperEdition,
  paperAccuracy,
  competitiveEdition,
  paperSync,
  sprintWinner,
  type EngineProject,
  type EditionKind,
  type PaperItem,
} from "@oddly/shared/engine";
import { prisma } from "../db/client.js";
import { getAuthAccount } from "../auth/tokens.js";
import { getOrbitConfig } from "../config/orbit.config.js";
import { membership } from "./conversation.js";
import { paperContentKey, recordContentSignal } from "../services/content-engagement.js";

type DB = Prisma.TransactionClient;
type Mode = "async" | "live" | "calm" | "predict";
type Room = {
  id: string;
  host: string;
  guest: string | null;
  orbit_id: string | null;
  kind: EditionKind;
  mode: Mode;
  items: PaperItem[];
  expires_at: Date;
  revoked_at: Date | null;
  starts_at: Date | null;
  host_ready: boolean;
  guest_ready: boolean;
  host_share: boolean;
  guest_share: boolean;
  host_rematch: boolean;
  guest_rematch: boolean;
  host_connect: boolean;
  guest_connect: boolean;
  rematch: string | null;
  friend_orbit: string | null;
};
type Run = {
  id: string;
  account_id: string;
  room_id: string | null;
  kind: EditionKind;
  day: Date | null;
  items: PaperItem[] | null;
  answers: (number | null)[];
  guesses: number[] | null;
  round_at: Date;
  started_at: Date;
  finish_by: Date;
  elapsed: number;
  score: number | null;
  finished_at: Date | null;
};

const MINUTE = 60_000;
const DAY = 1440 * MINUTE;
const ROUND = 30_000;
const FLASH = 2600;
const transactionBudget = { maxWait: 10_000, timeout: 10_000 };
const rate = { config: { rateLimit: { max: 90, timeWindow: "1 minute" } } };
const uuid = z.string().uuid();
const kind = z.enum(["sprint", "perception"]);
const token = z.string().regex(/^[\w-]{43}$/);
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((v) => {
    const t = Date.parse(v);
    return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v;
  });
const today = () => getTwinDay(new Date());
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const daySeed = (day: string) => Date.parse(day) / DAY;
const fail = (status: number, message: string) => ({ status, message });

async function adult(db: DB, account: string) {
  return db.player.findFirst({
    where: { account_id: account, age_confirmed_at: { not: null }, account: { deleted_at: null } },
    orderBy: { id: "asc" },
    select: { id: true },
  });
}
async function pairAllowed(db: DB, a: string, b: string) {
  if (a === b || !(await adult(db, a)) || !(await adult(db, b))) return false;
  return !(await db.block.findFirst({
    where: {
      OR: [
        { blocker: { account_id: a }, blocked: { account_id: b } },
        { blocker: { account_id: b }, blocked: { account_id: a } },
      ],
    },
    select: { blocker_id: true },
  }));
}

async function dailyEdition(db: DB, game: EditionKind, day: string) {
  let [stored] = await db.$queryRaw<
    { items: PaperItem[] }[]
  >`SELECT items FROM paper_editions WHERE kind=${game} AND day=${day}::date`;
  if (stored) return stored.items;
  await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${`paper-edition:${game}`}), hashtext(${day}))`;
  [stored] = await db.$queryRaw<
    { items: PaperItem[] }[]
  >`SELECT items FROM paper_editions WHERE kind=${game} AND day=${day}::date`;
  if (stored) return stored.items;
  const [release] = await db.$queryRaw<{ id: string; document: EngineProject }[]>`
    SELECT r.id, r.document FROM engine_publications p
    JOIN engine_revisions r ON r.id=p.revision_id
    WHERE p.active AND p.day=${day}::date AND r.engine_version=${ENGINE_VERSION}
      AND r.document->>'edition'=${game}
    ORDER BY r.created_at DESC,r.id LIMIT 1`;
  const items =
    (release && authoredPaperEdition(release.document)) ||
    competitiveEdition(game, daySeed(day) + (game === "sprint" ? 59 : 0), randomInt(1, 2147483647));
  [stored] = await db.$queryRaw<{ items: PaperItem[] }[]>`
    INSERT INTO paper_editions(kind,day,revision_id,items) VALUES(${game},${day}::date,${release?.id ?? null},${JSON.stringify(items)}::jsonb)
    ON CONFLICT(kind,day) DO UPDATE SET day=excluded.day RETURNING items`;
  return stored!.items;
}

async function readRoom(db: DB, id: string, locking = false) {
  const rows = locking
    ? await db.$queryRaw<Room[]>`SELECT * FROM paper_rooms WHERE id=${id} FOR UPDATE`
    : await db.$queryRaw<Room[]>`SELECT * FROM paper_rooms WHERE id=${id}`;
  return rows[0];
}
async function paperNote(
  db: DB,
  room: Pick<Room, "id" | "kind">,
  recipient: string,
  peer: string,
  note: "paper_invite" | "paper_result"
) {
  await db.$executeRaw`INSERT INTO ot_news(recipient,peer,kind,ref)
    VALUES(${recipient},${peer},${note},${`${room.id}:${room.kind}`}) ON CONFLICT DO NOTHING`;
}
async function canAccess(db: DB, room: Room | undefined, account: string): Promise<boolean> {
  return (
    !!room &&
    !room.revoked_at &&
    room.expires_at.getTime() > Date.now() &&
    (room.host === account || room.guest === account) &&
    (room.orbit_id
      ? !!(await membership(db, room.orbit_id, account))
      : !room.guest || (await pairAllowed(db, room.host, room.guest))) &&
    (!room.friend_orbit || !!(await membership(db, room.friend_orbit, account)))
  );
}

const scoreRun = (items: PaperItem[], answers: Run["answers"], game: EditionKind) =>
  game === "perception"
    ? paperAccuracy(items, answers)
    : items.filter((item, i) => item.correct === answers[i]).length;
const isTimed = (mode?: Mode) => mode === "async" || mode === "live";
const forecastScore = (own: Run, peer: Run) =>
  own.guesses!.filter((pick, i) => pick === peer.answers[i]).length;
const hydrated = (run: Run, items: PaperItem[], now: number, calm: boolean) => {
  if (run.score !== null) return { id: run.id, complete: true, count: items.length };
  const item = items[run.answers.length]!;
  const starts = run.round_at.getTime();
  const opens = starts + (item.flash ? FLASH : 0);
  const deadline = Math.min(
    run.finish_by.getTime(),
    calm ? run.finish_by.getTime() : opens + ROUND
  );
  return {
    id: run.id,
    index: run.answers.length,
    count: items.length,
    complete: false,
    now,
    starts,
    opens,
    deadline,
    expires: run.finish_by.getTime(),
    question:
      now < starts
        ? null
        : {
            name: item.name,
            prompt: item.prompt,
            art: item.art,
            ...(now < opens ? { flash: item.flash } : { options: item.options }),
          },
  };
};

async function roomView(db: DB, r: Room, account: string, now: number) {
  const rows = await db.$queryRaw<Run[]>`SELECT * FROM paper_runs WHERE room_id=${r.id}`;
  const mine = rows.find((a) => a.account_id === account);
  const other = rows.find((a) => a.account_id !== account);
  const predicting = r.mode === "predict";
  const host = r.host === account;
  const mode = r.mode;
  const deadline = r.starts_at ? r.starts_at.getTime() + 3 * MINUTE : null;
  let result = null;
  if (
    mine?.score != null &&
    other?.score != null &&
    (!predicting || (mine.guesses && other.guesses))
  ) {
    const a = {
      score: predicting ? forecastScore(mine, other) : mine.score,
      elapsed: mine.elapsed,
    };
    const b = {
      score: predicting ? forecastScore(other, mine) : other.score,
      elapsed: other.elapsed,
    };
    result = {
      mine: { ...a, elapsed: isTimed(mode) ? a.elapsed : null },
      peer: { ...b, elapsed: isTimed(mode) ? b.elapsed : null },
      winner: r.kind === "sprint" ? sprintWinner(a, b, isTimed(mode)) : null,
      sync: r.kind === "perception" ? paperSync(r.items, mine.answers, other.answers) : null,
    };
  }
  return {
    id: r.id,
    kind: r.kind,
    mode,
    host,
    joined: !!r.guest,
    expires: r.expires_at.getTime(),
    ready: host ? r.host_ready : r.guest_ready,
    peerReady: host ? r.guest_ready : r.host_ready,
    closed:
      !result &&
      ((deadline !== null && deadline <= now) ||
        rows.some((row) => row.score === null && row.finish_by.getTime() <= now)),
    mine: mine ? hydrated(mine, r.items, now, !isTimed(mode)) : null,
    prediction:
      predicting && mine?.score != null && !mine.guesses
        ? r.items.map(({ name, prompt, options, flash, art }) => ({
            name,
            prompt,
            options,
            flash,
            art,
          }))
        : null,
    result,
    share: host ? r.host_share : r.guest_share,
    shareReady: !!result && r.host_share && r.guest_share,
    rematchRequested: host ? r.host_rematch : r.guest_rematch,
    rematch: r.rematch,
    connect: host ? r.host_connect : r.guest_connect,
    canConnect: !!result && !r.orbit_id,
    friendOrbit: r.friend_orbit,
  };
}

async function friendOrbit(db: DB, room: Room) {
  const guest = room.guest!;
  await db.$queryRaw`SELECT id FROM accounts WHERE id IN (${room.host},${guest}) ORDER BY id FOR UPDATE`;
  if (!(await pairAllowed(db, room.host, guest))) return null;
  const [a, b] = await Promise.all([adult(db, room.host), adult(db, guest)]);
  if (!a || !b) return null;
  await db.$queryRaw`SELECT id FROM players WHERE id IN (${a.id},${b.id}) ORDER BY id FOR UPDATE`;
  const existing = await db.orbit.findFirst({
    where: {
      status: "active",
      OR: [
        { player_a: { account_id: room.host }, player_b: { account_id: guest } },
        { player_a: { account_id: guest }, player_b: { account_id: room.host } },
      ],
    },
    select: { id: true },
  });
  if (existing) return existing.id;
  const limit = (await getOrbitConfig()).maxActivePerPlayer;
  for (const account of [room.host, guest]) {
    const count = await db.orbit.count({
      where: {
        status: "active",
        OR: [{ player_a: { account_id: account } }, { player_b: { account_id: account } }],
      },
    });
    if (count >= limit) return null;
  }
  const [player_a_id, player_b_id] = [a.id, b.id].sort() as [string, string];
  const orbit = await db.orbit.create({
    data: { player_a_id, player_b_id, started_on: new Date(today()) },
    select: { id: true },
  });
  return orbit.id;
}

export const paperCompetitionRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook("onRequest", async (_, reply) => {
    reply.header("Cache-Control", "private, no-store");
  });
  async function identity(req: Parameters<typeof getAuthAccount>[0]) {
    const id = (await getAuthAccount(req))?.accountId;
    return id && (await adult(prisma, id)) ? id : null;
  }
  app.get("/v1/paper", async (req, reply) => {
    const account = await identity(req);
    if (!account) return reply.code(401).send(fail(401, "Sign in and confirm your age to play."));
    const [rooms, history, editions] = await Promise.all([
      prisma.$queryRaw<{ id: string; kind: EditionKind; mode: Mode }[]>`
        SELECT r.id,r.kind,r.mode FROM paper_rooms r
        WHERE (r.host=${account} OR r.guest=${account}) AND r.revoked_at IS NULL AND r.expires_at>now()
        AND NOT EXISTS (
          SELECT 1 FROM blocks b JOIN players p ON p.id=b.blocker_id JOIN players q ON q.id=b.blocked_id
          WHERE (p.account_id=r.host AND q.account_id=r.guest) OR (p.account_id=r.guest AND q.account_id=r.host))
        AND (r.guest IS NULL OR EXISTS(SELECT 1 FROM accounts a WHERE a.id=CASE WHEN r.host=${account} THEN r.guest ELSE r.host END AND a.deleted_at IS NULL))
        AND (r.orbit_id IS NULL OR EXISTS(SELECT 1 FROM orbits o WHERE o.id=r.orbit_id AND o.status='active'))
        AND (r.friend_orbit IS NULL OR EXISTS(SELECT 1 FROM orbits o WHERE o.id=r.friend_orbit AND o.status='active'))
        ORDER BY r.created_at DESC LIMIT 20`,
      prisma.$queryRaw<{ id: string; day: string; kind: EditionKind; score: number }[]>`
        SELECT id,day::text,kind,score FROM paper_runs WHERE account_id=${account} AND day IS NOT NULL AND score IS NOT NULL ORDER BY day DESC LIMIT 90`,
      prisma.$queryRaw<{ id: string; name: string; kind: EditionKind }[]>`
        SELECT r.id,r.document->>'name' AS name,r.document->>'edition' AS kind
        FROM engine_publications p JOIN engine_revisions r ON r.id=p.revision_id
        WHERE p.active AND p.day<${today()}::date AND p.day>=${offsetDate(today(), -90)}::date
          AND r.engine_version=${ENGINE_VERSION} AND r.document ? 'edition'
          AND NOT EXISTS (SELECT 1 FROM engine_publications future JOIN engine_revisions revision ON revision.id=future.revision_id
            WHERE future.project_id=p.project_id AND future.active AND future.day>=${today()}::date
              AND revision.document->'scenes'=r.document->'scenes')
        ORDER BY p.day DESC,r.id LIMIT 20`,
    ]);
    const day = today();
    const offered = kind.safeParse((req.query as { catalog?: string }).catalog);
    if (offered.success) {
      const content = await paperContentKey(offered.data, day).catch(() => null);
      if (content) await recordContentSignal(req, { surface:offered.data,content,mode:"daily",stage:"exposed",day });
    }
    return { today: day, rooms, history, editions };
  });

  app.post("/v1/paper/start", rate, async (req, reply) => {
    const account = await identity(req);
    if (!account) return reply.code(401).send(fail(401, "Sign in and confirm your age to play."));
    const input = z
      .object({ kind, mode: z.enum(["daily", "practice"]) })
      .strict()
      .safeParse(req.body);
    if (!input.success) return reply.code(400).send(fail(400, "Invalid edition."));
    const { kind: game, mode } = input.data;
    const result = await prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM accounts WHERE id=${account} FOR UPDATE`;
      const day = today(),
        now = Date.now();
      if (mode === "daily") {
        const [prior] = await db.$queryRaw<
          Run[]
        >`SELECT * FROM paper_runs WHERE account_id=${account} AND kind=${game} AND day=${day}::date`;
        const items = await dailyEdition(db, game, day);
        if (prior) return { view: hydrated(prior, items, now, true), started: null };
        const [run] = await db.$queryRaw<Run[]>`
          INSERT INTO paper_runs(id,account_id,kind,day,round_at,finish_by)
          VALUES(${randomUUID()},${account},${game},${day}::date,${new Date(now)},${dropOpensAt(offsetDate(day, 1))}) RETURNING *`;
        return { view: hydrated(run!, items, now, true), started: day };
      }
      await db.$executeRaw`DELETE FROM paper_runs WHERE account_id=${account} AND items IS NOT NULL AND finish_by<now()-interval '1 day'`;
      const [{ n } = { n: 0 }] = await db.$queryRaw<
        { n: number }[]
      >`SELECT count(*)::int n FROM paper_runs WHERE account_id=${account} AND items IS NOT NULL AND round_at>now()-interval '1 hour'`;
      if (n >= 20) return fail(429, "Take a break before starting more practice rounds.");
      const items = competitiveEdition(game, randomInt(1, 2147483647));
      const [run] = await db.$queryRaw<Run[]>`
        INSERT INTO paper_runs(id,account_id,kind,items,round_at,finish_by)
        VALUES(${randomUUID()},${account},${game},${JSON.stringify(items)}::jsonb,${new Date(now)},${new Date(now + DAY)}) RETURNING *`;
      return { view: hydrated(run!, items, now, true), started: null };
    }, transactionBudget);
    if ("status" in result) return reply.code(result.status).send(result);
    if (result.started) {
      const content = await paperContentKey(game,result.started).catch(()=>null);
      if (content) await recordContentSignal(req,{ surface:game,content,mode:"daily",stage:"started",day:result.started });
    }
    return result.view;
  });

  app.post("/v1/paper/rooms", rate, async (req, reply) => {
    const account = await identity(req);
    if (!account) return reply.code(401).send(fail(401, "Sign in and confirm your age to play."));
    const input = z
      .object({
        kind,
        mode: z.enum(["async", "live", "calm", "predict"]),
        orbit: uuid.optional(),
        edition: uuid.optional(),
      })
      .strict()
      .safeParse(req.body);
    if (!input.success) return reply.code(400).send(fail(400, "Invalid challenge."));
    const { kind: game, mode, orbit, edition } = input.data;
    if (mode === "predict" && (!orbit || game !== "sprint"))
      return reply.code(400).send(fail(400, "Prediction Sprint needs an active Twin Orbit."));
    const result = await prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM accounts WHERE id=${account} FOR UPDATE`;
      const [{ n } = { n: 0 }] = await db.$queryRaw<
        { n: number }[]
      >`SELECT count(*)::int n FROM paper_rooms WHERE host=${account} AND created_at>now()-interval '1 day'`;
      if (n >= 12) return fail(429, "You have reached today's private challenge limit.");
      const peer = orbit ? (await membership(db, orbit, account))?.peer : null;
      if (orbit && !peer) return fail(404, "Orbit unavailable.");
      const id = randomUUID(),
        secret = orbit ? null : randomBytes(32).toString("base64url");
      let items = competitiveEdition(game, randomInt(1, 2147483647));
      if (edition) {
        const [release] = await db.$queryRaw<{ document: EngineProject }[]>`
          SELECT r.document FROM engine_publications p JOIN engine_revisions r ON r.id=p.revision_id
          WHERE r.id=${edition} AND r.document->>'edition'=${game} AND p.active AND p.day<${today()}::date
            AND p.day>=${offsetDate(today(), -90)}::date AND r.engine_version=${ENGINE_VERSION}
            AND NOT EXISTS(SELECT 1 FROM engine_publications future JOIN engine_revisions revision ON revision.id=future.revision_id
              WHERE future.project_id=p.project_id AND future.active AND future.day>=${today()}::date
                AND revision.document->'scenes'=r.document->'scenes')`;
        const compiled = release && authoredPaperEdition(release.document);
        if (!compiled) return fail(404, "This Studio edition is unavailable.");
        items = compiled;
      }
      const expires = new Date(Date.now() + 7 * DAY);
      await db.$executeRaw`
        INSERT INTO paper_rooms(id,token_hash,orbit_id,host,guest,kind,mode,items,expires_at)
        VALUES(${id},${secret ? digest(secret) : null},${orbit ?? null},${account},${peer ?? null},${game},${mode},${JSON.stringify(items)}::jsonb,${expires})`;
      if (peer) await paperNote(db, { id, kind: game }, peer, account, "paper_invite");
      return { id, token: secret };
    }, transactionBudget);
    return "status" in result ? reply.code(result.status).send(result) : result;
  });

  app.post("/v1/paper/join", rate, async (req, reply) => {
    const account = await identity(req);
    if (!account) return reply.code(401).send(fail(401, "Sign in and confirm your age to play."));
    const input = z.object({ token }).strict().safeParse(req.body);
    if (!input.success) return reply.code(400).send(fail(400, "Invalid invitation."));
    const joined = await prisma.$transaction(async (db) => {
      const [r] = await db.$queryRaw<
        Room[]
      >`SELECT * FROM paper_rooms WHERE token_hash=${digest(input.data.token)} FOR UPDATE`;
      if (
        !r ||
        r.revoked_at ||
        r.expires_at.getTime() <= Date.now() ||
        (r.guest && r.guest !== account && r.host !== account)
      )
        return null;
      if (r.host === account) return { id: r.id };
      if (!(await pairAllowed(db, r.host, account))) return null;
      if (!r.guest) await db.$executeRaw`UPDATE paper_rooms SET guest=${account} WHERE id=${r.id}`;
      return { id: r.id };
    });
    return joined ?? reply.code(404).send(fail(404, "Invitation unavailable."));
  });

  app.get("/v1/paper/rooms/:id", async (req, reply) => {
    const account = await identity(req);
    const id = uuid.safeParse((req.params as { id: string }).id);
    if (!account || !id.success) return reply.code(404).send(fail(404, "Challenge unavailable."));
    const r = await readRoom(prisma, id.data);
    if (!r || !(await canAccess(prisma, r, account)))
      return reply.code(404).send(fail(404, "Challenge unavailable."));
    return roomView(prisma, r, account, Date.now());
  });

  app.post("/v1/paper/rooms/:id", rate, async (req, reply) => {
    const account = await identity(req);
    const id = uuid.safeParse((req.params as { id: string }).id);
    const input = z
      .object({
        action: z.enum(["start", "revoke", "share", "rematch", "connect"]),
        enabled: z.boolean().default(true),
      })
      .strict()
      .safeParse(req.body);
    if (!account || !id.success || !input.success)
      return reply.code(400).send(fail(400, "Invalid challenge action."));
    const result = await prisma.$transaction(async (db) => {
      const r = await readRoom(db, id.data, true);
      if (!r || !(await canAccess(db, r, account))) return fail(404, "Challenge unavailable.");
      const host = r.host === account,
        now = Date.now();
      const { action, enabled } = input.data;
      if (action === "revoke") {
        if (!host) return fail(403, "Only the host can revoke an invitation.");
        await db.$executeRaw`UPDATE paper_rooms SET revoked_at=clock_timestamp() WHERE id=${r.id}`;
        return { revoked: true };
      }
      if (action === "start") {
        if (r.mode === "live") {
          if (!r.guest) return fail(409, "Wait for your opponent to accept first.");
          if (!r.starts_at) {
            r.host_ready ||= host;
            r.guest_ready ||= !host;
            if (r.host_ready && r.guest_ready) r.starts_at = new Date(now + 6000);
            await db.$executeRaw`UPDATE paper_rooms SET host_ready=${r.host_ready},guest_ready=${r.guest_ready},starts_at=${r.starts_at} WHERE id=${r.id}`;
            if (r.starts_at) {
              const end = new Date(
                Math.min(r.expires_at.getTime(), r.starts_at.getTime() + 3 * MINUTE)
              );
              for (const player of [r.host, r.guest])
                await db.$executeRaw`
                INSERT INTO paper_runs(id,account_id,room_id,kind,round_at,finish_by)
                VALUES(${randomUUID()},${player},${r.id},${r.kind},${r.starts_at},${end}) ON CONFLICT DO NOTHING`;
            }
          }
        } else {
          const end = new Date(Math.min(r.expires_at.getTime(), now + DAY));
          await db.$executeRaw`INSERT INTO paper_runs(id,account_id,room_id,kind,round_at,finish_by)
            VALUES(${randomUUID()},${account},${r.id},${r.kind},${new Date(now)},${end}) ON CONFLICT DO NOTHING`;
        }
      } else {
        const view = await roomView(db, r, account, now);
        if (!view.result && !(action === "rematch" && view.closed))
          return fail(409, "Finish the challenge together first.");
        if (action === "share") {
          r.host_share = host ? enabled : r.host_share;
          r.guest_share = host ? r.guest_share : enabled;
          await db.$executeRaw`UPDATE paper_rooms SET host_share=${r.host_share},guest_share=${r.guest_share} WHERE id=${r.id}`;
        } else if (action === "rematch") {
          r.host_rematch = host ? enabled : r.host_rematch;
          r.guest_rematch = host ? r.guest_rematch : enabled;
          if (r.host_rematch && r.guest_rematch && !r.rematch) {
            if (!r.guest) return fail(409, "Wait for your opponent first.");
            const next = randomUUID(),
              replays = competitiveEdition(r.kind, randomInt(1, 2147483647));
            await db.$executeRaw`INSERT INTO paper_rooms(id,orbit_id,host,guest,kind,mode,items,expires_at)
              VALUES(${next},${r.orbit_id},${r.host},${r.guest},${r.kind},${r.mode},${JSON.stringify(replays)}::jsonb,${new Date(now + 7 * DAY)})`;
            r.rematch = next;
          }
          await db.$executeRaw`UPDATE paper_rooms SET host_rematch=${r.host_rematch},guest_rematch=${r.guest_rematch},rematch=${r.rematch} WHERE id=${r.id}`;
        } else if (view.canConnect) {
          r.host_connect = host ? enabled : r.host_connect;
          r.guest_connect = host ? r.guest_connect : enabled;
          if (r.host_connect && r.guest_connect && !r.friend_orbit) {
            r.friend_orbit = await friendOrbit(db, r);
            if (!r.friend_orbit)
              return fail(
                409,
                "A Friend Orbit is unavailable. Both players need an open Orbit slot."
              );
          }
          await db.$executeRaw`UPDATE paper_rooms SET host_connect=${r.host_connect},guest_connect=${r.guest_connect},friend_orbit=${r.friend_orbit} WHERE id=${r.id}`;
        }
      }
      return roomView(db, r, account, now);
    }, transactionBudget);
    return "status" in result ? reply.code(result.status).send(result) : result;
  });

  async function runView(db: DB, run: Run, account: string, now: number) {
    const r = run.room_id ? await readRoom(db, run.room_id) : null;
    if (run.room_id && (!r || !(await canAccess(db, r, account)))) return null;
    const items =
      r?.items ??
      run.items ??
      (await dailyEdition(db, run.kind, run.day!.toISOString().slice(0, 10)));
    const visible = hydrated(run, items, now, !isTimed(r?.mode));
    if (r) return { ...visible, room: r.id };
    if (run.score === null) return visible;
    const day = run.day?.toISOString().slice(0, 10);
    let rank = null;
    if (day) {
      const [counts] = await db.$queryRaw<{ place: number }[]>`
        SELECT (1+count(*))::int place FROM paper_runs WHERE kind=${run.kind} AND day=${day}::date AND score>${run.score}`;
      rank = { place: counts!.place, settled: day < today() };
    }
    return { ...visible, score: run.score, rank, kind: run.kind, day,
      elapsedMs: run.finished_at && run.finished_at >= run.started_at
        ? run.finished_at.getTime()-run.started_at.getTime() : undefined };
  }

  app.get("/v1/paper/runs/:id", async (req, reply) => {
    const account = await identity(req);
    const id = uuid.safeParse((req.params as { id: string }).id);
    if (!account || !id.success) return reply.code(404).send(fail(404, "Attempt unavailable."));
    const [run] = await prisma.$queryRaw<
      Run[]
    >`SELECT * FROM paper_runs WHERE id=${id.data} AND account_id=${account}`;
    const view = run ? await runView(prisma, run, account, Date.now()) : null;
    return view ?? reply.code(404).send(fail(404, "Attempt unavailable."));
  });

  app.post("/v1/paper/runs/:id", rate, async (req, reply) => {
    const account = await identity(req);
    const id = uuid.safeParse((req.params as { id: string }).id);
    const input = z
      .object({
        index: z.number().int().min(0).max(4),
        option: z.number().int().min(0).max(5).nullable(),
      })
      .strict()
      .safeParse(req.body);
    if (!account || !id.success || !input.success)
      return reply.code(400).send(fail(400, "Invalid answer."));
    const received = Date.now();
    const response = await prisma.$transaction(async (db) => {
      const [ref] = await db.$queryRaw<
        { room_id: string | null }[]
      >`SELECT room_id FROM paper_runs WHERE id=${id.data} AND account_id=${account}`;
      if (!ref) return fail(404, "Attempt unavailable.");
      const r = ref.room_id ? await readRoom(db, ref.room_id, true) : null;
      if (ref.room_id && (!r || !(await canAccess(db, r, account))))
        return fail(404, "Challenge unavailable.");
      const [run] = await db.$queryRaw<
        Run[]
      >`SELECT * FROM paper_runs WHERE id=${id.data} AND account_id=${account} FOR UPDATE`;
      if (!run) return fail(404, "Attempt unavailable.");
      const items =
        r?.items ??
        run.items ??
        (await dailyEdition(db, run.kind, run.day!.toISOString().slice(0, 10)));
      const { index, option } = input.data;
      if (index < run.answers.length || run.score !== null)
        return runView(db, run, account, Date.now());
      if (index !== run.answers.length) return fail(409, "Resume the current round first.");
      if (received >= run.finish_by.getTime()) return fail(409, "This attempt has expired.");
      const item = items[index]!;
      if (option !== null && option >= item.options.length)
        return fail(400, "Choose a listed option.");
      const open = run.round_at.getTime() + (item.flash ? FLASH : 0);
      if (received < open) return fail(409, "Wait for the round to open.");
      const timed = isTimed(r?.mode),
        expired = timed && received >= open + ROUND;
      if (option === null && !expired)
        return fail(400, "Choose an option while the round is open.");
      run.answers.push(expired ? null : option);
      run.elapsed += timed ? Math.min(ROUND, received - open) : 0;
      run.round_at = new Date(Date.now());
      if (run.answers.length === items.length) {
        run.score = scoreRun(items, run.answers, run.kind);
        run.finished_at = run.round_at;
      }
      await db.$executeRaw`
        UPDATE paper_runs SET answers=${JSON.stringify(run.answers)}::jsonb,elapsed=${run.elapsed},
          round_at=${run.round_at},score=${run.score},finished_at=${run.finished_at} WHERE id=${run.id}`;
      if (r && r.mode !== "predict" && run.score !== null && r.guest) {
        const peer = r.host === account ? r.guest : r.host;
        const [other] = await db.$queryRaw<
          { id: string }[]
        >`SELECT id FROM paper_runs WHERE room_id=${r.id} AND account_id=${peer} AND score IS NOT NULL`;
        if (other) await paperNote(db, r, peer, account, "paper_result");
      }
      return runView(db, run, account, Date.now());
    }, transactionBudget);
    if (!response) return reply.code(404).send(fail(404, "Attempt unavailable."));
    if ("status" in response) return reply.code(response.status).send(response);
    if (response.complete && "rank" in response && response.rank && "kind" in response &&
      (response.kind==="sprint" || response.kind==="perception") && "day" in response &&
      typeof response.day==="string" && "score" in response && typeof response.score==="number") {
      const content = await paperContentKey(response.kind,response.day).catch(()=>null);
      if (content) await recordContentSignal(req, {
        surface: response.kind, content, mode: "daily", stage: "completed", day:response.day,
        accuracy: response.kind==="sprint" ? response.score*20 : response.score,
        durationMs: "elapsedMs" in response && typeof response.elapsedMs==="number" ? response.elapsedMs : undefined,
      });
    }
    return response;
  });

  app.post("/v1/paper/rooms/:id/predict", rate, async (req, reply) => {
    const account = await identity(req);
    const id = uuid.safeParse((req.params as { id: string }).id);
    const input = z
      .object({ guesses: z.array(z.number().int().min(0).max(5)).length(5) })
      .strict()
      .safeParse(req.body);
    if (!account || !id.success || !input.success)
      return reply.code(400).send(fail(400, "Choose one prediction per round."));
    const result = await prisma.$transaction(async (db) => {
      const r = await readRoom(db, id.data, true);
      if (!r || r.mode !== "predict" || !(await canAccess(db, r, account)))
        return fail(404, "Prediction Sprint unavailable.");
      const [{ id: run, guesses } = { id: null, guesses: null }] = await db.$queryRaw<
        { id: string; guesses: number[] | null }[]
      >`
        SELECT id,guesses FROM paper_runs WHERE room_id=${r.id} AND account_id=${account} AND score IS NOT NULL`;
      if (!run) return fail(409, "Finish your puzzle run before predicting.");
      if (guesses) return roomView(db, r, account, Date.now());
      if (input.data.guesses.some((guess, i) => guess >= r.items[i]!.options.length))
        return fail(400, "Choose a listed option for every round.");
      await db.$executeRaw`UPDATE paper_runs SET guesses=${JSON.stringify(input.data.guesses)}::jsonb WHERE id=${run}`;
      const view = await roomView(db, r, account, Date.now());
      if (view.result && r.guest)
        await paperNote(db, r, r.host === account ? r.guest : r.host, account, "paper_result");
      return view;
    });
    return "status" in result ? reply.code(result.status).send(result) : result;
  });

  app.post("/v1/paper/compare", rate, async (req, reply) => {
    const account = await identity(req);
    const input = z
      .object({ orbit: uuid, day: date, enabled: z.boolean().optional() })
      .strict()
      .safeParse(req.body);
    if (!account || !input.success) return reply.code(400).send(fail(400, "Invalid comparison."));
    const { orbit, day, enabled } = input.data;
    if (day > today() || day < offsetDate(today(), -90))
      return reply.code(400).send(fail(400, "Edition unavailable."));
    const results = await prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM orbits WHERE id=${orbit} FOR UPDATE`;
      const member = await membership(db, orbit, account);
      if (!member) return null;
      const peer = member.peer!;
      if (enabled === true)
        await db.$executeRaw`INSERT INTO paper_pair_consent(orbit_id,account_id,day) VALUES(${orbit},${account},${day}::date) ON CONFLICT DO NOTHING`;
      if (enabled === false)
        await db.$executeRaw`DELETE FROM paper_pair_consent WHERE orbit_id=${orbit} AND account_id=${account} AND day=${day}::date`;
      const consents = await db.$queryRaw<{ account_id: string }[]>`
        SELECT account_id FROM paper_pair_consent WHERE orbit_id=${orbit} AND day=${day}::date AND account_id IN (${account},${peer})`;
      const mine = consents.some((a) => a.account_id === account);
      if (consents.length < 2) return { mine, result: null };
      const runs = await db.$queryRaw<
        Run[]
      >`SELECT * FROM paper_runs WHERE day=${day}::date AND kind='perception' AND account_id IN (${account},${peer}) AND score IS NOT NULL`;
      const a = runs.find((r) => r.account_id === account),
        b = runs.find((r) => r.account_id === peer);
      if (!a || !b) return { mine, result: null };
      const items = await dailyEdition(db, "perception", day);
      return {
        mine,
        result: { yours: a.score, theirs: b.score, sync: paperSync(items, a.answers, b.answers) },
      };
    });
    return results ?? reply.code(404).send(fail(404, "Orbit unavailable."));
  });
};
