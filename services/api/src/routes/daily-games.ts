import { recordContentSignal } from "../services/content-engagement.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { ticketDay, type Prisma } from "@oddly/shared";
import {
  GAME_VERSION,
  perceptionBoard,
  perceptionScores,
  perceptionGrade,
  replayGhost,
  validPerception,
  type GhostCommand,
  type PerceptionAnswer,
} from "@oddly/shared/daily-games";
import { prisma } from "../db/client.js";
import { getAuthAccount } from "../auth/tokens.js";
import { membership } from "./conversation.js";
import { dailySeed, friday, publishedLevel, lockLevel } from "./daily-levels.js";
import { publishChatEvents } from "../realtime/chat-live.js";

const gameSchema = z.enum(["ghost", "perception"]);
type Game = z.infer<typeof gameSchema>;
type Db = Prisma.TransactionClient;
type RecordRow = {
  day: number;
  first_score: number;
  best_score: number;
  best_input: GhostCommand[] | PerceptionAnswer[];
};
type Attempt = {
  id: string;
  account_id: string;
  game: Game;
  day: number;
  version: number;
  level_id: bigint | null;
  started_at: Date;
  score: number | null;
};
const daySchema = z.coerce.number().int();
const commands = z
  .array(z.tuple([z.number().int().min(0).max(1799), z.number().int().min(0).max(1000)]))
  .min(1)
  .max(1800);
const answers = z
  .array(
    z.object({
      values: z.array(z.number().int()).min(1).max(7),
      ms: z.number().int().min(0).max(600000),
    })
  )
  .length(5);
const action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("share"), enabled: z.boolean() }),
  z.object({ action: z.literal("ghost"), id: z.string().uuid(), trace: commands }),
  z.object({ action: z.literal("perception"), id: z.string().uuid(), answers }),
]);
async function isAdult(db: Db, account: string) {
  return !!(await db.player.findFirst({
    where: { account_id: account, age_confirmed_at: { not: null }, account: { deleted_at: null } },
    select: { id: true },
  }));
}
async function record(db: Db, account: string, game: Game, day: number) {
  const [row] = await db.$queryRaw<
    RecordRow[]
  >`SELECT day,first_score,best_score,best_input FROM daily_game_records WHERE account_id=${account} AND game=${game} AND day=${day} AND version=${GAME_VERSION}`;
  return row ?? null;
}
async function consent(db: Db, orbit: string, game: Game, account: string, peer: string) {
  const rows = await db.$queryRaw<
    { account_id: string; enabled: boolean }[]
  >`SELECT account_id,enabled FROM daily_game_sharing WHERE orbit_id=${orbit} AND game=${game} AND account_id IN (${account},${peer})`;
  return {
    mine: rows.some((r) => r.account_id === account && r.enabled),
    theirs: rows.some((r) => r.account_id === peer && r.enabled),
  };
}
async function rarity(db: Db, game: Game, day: number, score: number) {
  const [cached] = await db.$queryRaw<
    { population: number; histogram: Record<string, number> }[]
  >`SELECT population,histogram FROM daily_game_aggregates WHERE game=${game} AND day=${day} AND version=${GAME_VERSION}`;
  let aggregate = cached;
  if (!aggregate) {
    const counts = await db.$queryRaw<
      { score: number; n: number }[]
    >`SELECT first_score AS score,count(*)::int AS n FROM daily_game_records WHERE game=${game} AND day=${day} AND version=${GAME_VERSION} GROUP BY first_score`;
    aggregate = {
      population: counts.reduce((n, r) => n + r.n, 0),
      histogram: Object.fromEntries(counts.map((r) => [r.score, r.n])),
    };
    await db.$executeRaw`INSERT INTO daily_game_aggregates(game,day,version,population,histogram) VALUES(${game},${day},${GAME_VERSION},${aggregate.population},${JSON.stringify(aggregate.histogram)}::jsonb) ON CONFLICT DO NOTHING`;
  }
  if (aggregate.population < 100) return null;
  const below = Object.entries(aggregate.histogram).reduce(
    (n, [s, c]) => (Number(s) < score ? n + c : n),
    0
  );
  return Math.round(
    (100 * (below + 0.5 * (aggregate.histogram[score] ?? 0))) / aggregate.population
  );
}
async function view(account: string | null, game: Game, day: number, orbit?: string) {
  const today = ticketDay(Date.now()),
    seed = dailySeed(game, day),
    edition = await publishedLevel(prisma, game, day),
    level = edition?.level,
    hard = level?.game === "perception" ? level.hard : friday(day);
  const base = {
    game,
    day,
    today,
    seed,
    hard,
    version: GAME_VERSION,
    level,
    levelId: edition?.id ?? null,
  };
  if (!account) return { ...base, signed: false };
  if (!(await isAdult(prisma, account))) return { ...base, signed: false, ageRequired: true };
  const [mine, history] = await Promise.all([
    record(prisma, account, game, day),
    prisma.$queryRaw<
      { day: number; first_score: number; best_score: number }[]
    >`SELECT day,first_score,best_score FROM daily_game_records WHERE account_id=${account} AND game=${game} AND version=${GAME_VERSION} ORDER BY day DESC LIMIT 90`,
  ]);
  let streak = 0,
    cursor = history[0]?.day === today ? today : today - 1;
  for (const row of history) {
    if (row.day !== cursor) break;
    streak++;
    cursor--;
  }
  let sharing = null,
    partner = null,
    sync = null;
  if (orbit) {
    const member = await membership(prisma, orbit, account);
    if (!member) return null;
    sharing = await consent(prisma, orbit, game, account, member.peer!);
    if (sharing.mine && sharing.theirs) {
      const peer = await record(prisma, member.peer!, game, day);
      if (peer && game === "ghost") partner = peer;
      if (peer && mine && game === "perception") {
        const theirs = (peer.best_input as PerceptionAnswer[]).map((a) => a.values),
          ours = (mine.best_input as PerceptionAnswer[]).map((a) => a.values);
        const scores = perceptionScores(
          perceptionBoard(seed, hard, level?.game === "perception" ? level : undefined),
          ours,
          theirs
        );
        sync = {
          ...scores,
          grade: perceptionGrade(scores.score),
          theirs: peer.best_score,
          yours: mine.best_score,
          answers: theirs,
        };
      }
    }
  }
  return {
    ...base,
    signed: true,
    mine,
    history,
    streak,
    sharing,
    partner,
    sync,
    rarity: mine && day < today ? await rarity(prisma, game, day, mine.first_score) : null,
  };
}
async function notify(db: Db, account: string, game: Game, day: number) {
  const rows = await db.$queryRaw<
    { orbit_id: string; peer: string }[]
  >`SELECT a.orbit_id,b.account_id AS peer FROM daily_game_sharing a JOIN daily_game_sharing b ON a.orbit_id=b.orbit_id AND a.game=b.game AND a.account_id<>b.account_id JOIN orbits o ON o.id=a.orbit_id WHERE a.account_id=${account} AND a.game=${game} AND a.enabled AND b.enabled AND o.status='active'`;
  const deliveries: { account: string; event: { kind: "game"; orbitId: string } }[] = [];
  for (const row of rows) {
    const member = await membership(db, row.orbit_id, account);
    if (!member || member.peer !== row.peer) continue;
    if (game === "perception" && !(await record(db, row.peer, game, day))) continue;
    await db.$executeRaw`INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(${row.peer},${account},'daily_game_ready',${`${row.orbit_id}:${game}:${day}`}) ON CONFLICT DO NOTHING`;
    deliveries.push({ account: row.peer, event: { kind: "game", orbitId: row.orbit_id } });
  }
  return deliveries;
}
export const dailyGameRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook("onRequest", async (_req, reply) => {
    reply.header("Cache-Control", "private, no-store");
  });
  app.get("/v1/games/:game", async (req, reply) => {
    const game = gameSchema.safeParse((req.params as { game: string }).game);
    if (!game.success) return reply.code(404).send();
    const today = ticketDay(Date.now()),
      query = z
        .object({ day: daySchema.optional(), orbit: z.string().uuid().optional() })
        .safeParse(req.query);
    if (!query.success) return reply.code(400).send();
    const day = query.data.day ?? today;
    if (day > today || day < today - 90) return reply.code(400).send();
    const account = (await getAuthAccount(req))?.accountId ?? null;
    const data = await view(account, game.data, day, query.data.orbit);
    if (data?.signed && day === today) await recordContentSignal(req, { surface: game.data, content: `${GAME_VERSION}:${day}:${data.levelId ?? "default"}`, mode: query.data.orbit ? "orbit" : "daily", stage: "exposed" });
    return data ?? reply.code(404).send({ error: "ORBIT_UNAVAILABLE" });
  });
  app.post(
    "/v1/games/:game",
    { config: { rateLimit: { max: 90, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const game = gameSchema.safeParse((req.params as { game: string }).game),
        parsed = action.safeParse(req.body),
        query = z.object({ orbit: z.string().uuid().optional() }).safeParse(req.query);
      if (!game.success || !parsed.success || !query.success)
        return reply.code(400).send({ error: "INVALID_GAME_INPUT" });
      const account = (await getAuthAccount(req))?.accountId;
      if (!account) return reply.code(401).send({ error: "SIGN_IN_REQUIRED" });
      if (!(await isAdult(prisma, account))) return reply.code(403).send({ error: "AGE_REQUIRED" });
      const kind = game.data,
        cmd = parsed.data,
        today = ticketDay(Date.now()),
        orbit = query.data.orbit;
      let signal: Parameters<typeof recordContentSignal>[1] | undefined;
      const deliveries: { account: string; event: { kind: "game"; orbitId: string } }[] = [];
      const result = await prisma.$transaction(async (db) => {
        await db.$queryRaw`SELECT id FROM accounts WHERE id=${account} FOR UPDATE`;
        if (orbit && !(await membership(db, orbit, account))) return { error: "ORBIT_UNAVAILABLE" };
        if (cmd.action === "share") {
          if (!orbit) return { error: "ORBIT_REQUIRED" };
          await db.$executeRaw`INSERT INTO daily_game_sharing(orbit_id,account_id,game,enabled) VALUES(${orbit},${account},${kind},${cmd.enabled}) ON CONFLICT(orbit_id,account_id,game) DO UPDATE SET enabled=excluded.enabled`;
          if (!cmd.enabled)
            await db.$executeRaw`DELETE FROM ot_news WHERE kind='daily_game_ready' AND split_part(ref,':',1)=${orbit} AND split_part(ref,':',2)=${kind}`;
          else if (await record(db, account, kind, today))
            deliveries.push(...(await notify(db, account, kind, today)));
          const member = await membership(db, orbit, account);
          if (member?.peer)
            deliveries.push({ account: member.peer, event: { kind: "game", orbitId: orbit } });
          return { ok: true };
        }
        if (cmd.action === "start") {
          await lockLevel(db, kind, today, true);
          if (today !== ticketDay(Date.now())) return { error: "ATTEMPT_EXPIRED" };
          const edition = await publishedLevel(db, kind, today);
          if (kind === "perception" && (await record(db, account, kind, today)))
            return { error: "ALREADY_SEALED" };
          const [count] = await db.$queryRaw<
            { n: number }[]
          >`SELECT count(*)::int AS n FROM daily_game_attempts WHERE account_id=${account} AND started_at>now()-interval '1 hour'`;
          if ((count?.n ?? 0) >= 80) return { error: "PRACTICE_BREAK" };
          await db.$executeRaw`DELETE FROM daily_game_attempts WHERE account_id=${account} AND started_at<now()-interval '7 days'`;
          const id = randomUUID();
          await db.$executeRaw`INSERT INTO daily_game_attempts(id,account_id,game,day,version,level_id) VALUES(${id},${account},${kind},${today},${GAME_VERSION},${edition ? BigInt(edition.id) : null})`;
          signal = { surface: kind, content: `${GAME_VERSION}:${today}:${edition?.id ?? "default"}`, mode: orbit ? "orbit" : "daily", stage: "started" };
          return {
            id,
            day: today,
            seed: dailySeed(kind, today),
            level: edition?.level,
            levelId: edition?.id ?? null,
            hard: edition?.level.game === "perception" ? edition.level.hard : friday(today),
          };
        }
        if (cmd.action !== kind) return { error: "INVALID_GAME_INPUT" };
        const [attempt] = await db.$queryRaw<
          Attempt[]
        >`SELECT * FROM daily_game_attempts WHERE id=${cmd.id} AND account_id=${account} AND game=${kind} FOR UPDATE`;
        if (!attempt || attempt.day !== today || attempt.version !== GAME_VERSION)
          return { error: "ATTEMPT_EXPIRED" };
        if (attempt.score !== null) return { score: attempt.score };
        const elapsed = Date.now() - attempt.started_at.getTime();
        if (elapsed > 15 * 60_000) return { error: "ATTEMPT_EXPIRED" };
        await lockLevel(db, kind, today, true);
        if (today !== ticketDay(Date.now())) return { error: "ATTEMPT_EXPIRED" };
        const edition = await publishedLevel(db, kind, today);
        if ((edition?.id ?? null) !== (attempt.level_id?.toString() ?? null))
          return { error: "ATTEMPT_EXPIRED" };
        const level = edition?.level;
        const seed = dailySeed(kind, today);
        let score: number, input: GhostCommand[] | PerceptionAnswer[];
        if (cmd.action === "ghost") {
          const ticks = replayGhost(seed, cmd.trace, level?.game === "ghost" ? level : undefined);
          if (ticks === null || elapsed + 350 < (ticks * 1000) / 60)
            return { error: "INVALID_REPLAY" };
          score = ticks;
          input = cmd.trace;
        } else {
          const board = perceptionBoard(
            seed,
            friday(today),
            level?.game === "perception" ? level : undefined
          );
          if (
            !validPerception(board, cmd.answers) ||
            elapsed + 350 <
              (level?.game === "perception"
                ? board.echo.length * board.echoMs + board.shadowMs
                : 3500) ||
            cmd.answers.reduce((n, a) => n + a.ms, 0) > elapsed + 1000
          )
            return { error: "INVALID_ANSWERS" };
          if (await record(db, account, kind, today)) return { error: "ALREADY_SEALED" };
          score = perceptionScores(
            board,
            cmd.answers.map((a) => a.values)
          ).score;
          input = cmd.answers;
        }
        const old = await record(db, account, kind, today);
        await db.$executeRaw`INSERT INTO daily_game_records(account_id,game,day,version,first_score,best_score,best_input,level_id) VALUES(${account},${kind},${today},${GAME_VERSION},${score},${score},${JSON.stringify(input)}::jsonb,${attempt.level_id}) ON CONFLICT(account_id,game,day,version) DO UPDATE SET best_score=excluded.best_score,best_input=excluded.best_input,updated_at=now() WHERE daily_game_records.best_score<excluded.best_score AND excluded.game='ghost'`;
        await db.$executeRaw`UPDATE daily_game_attempts SET score=${score},finished_at=now() WHERE id=${cmd.id}`;
        if (!old || score > old.best_score)
          deliveries.push(...(await notify(db, account, kind, today)));
        signal = { surface: kind, content: `${GAME_VERSION}:${today}:${edition?.id ?? "default"}`, mode: orbit ? "orbit" : "daily", stage: old ? "replayed" : "completed", durationMs: elapsed, accuracy: kind === "perception" ? score : undefined };
        return { score };
      });
      if ("error" in result) return reply.code(409).send(result);
      if (signal) await recordContentSignal(req, signal);
      if (deliveries.length) publishChatEvents(deliveries);
      return result;
    }
  );
};
