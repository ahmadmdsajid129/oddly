import { z } from "zod";
import { ticketDay, type Prisma } from "@oddly/shared";
import {
  dailyLevelSchema,
  defaultLevel,
  validateDailyLevel,
  perceptionBoard,
  perceptionScores,
  type DailyLevel,
} from "@oddly/shared/daily-games";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { prisma } from "../db/client.js";
import { createHash } from "node:crypto";
type Db = Pick<Prisma.TransactionClient, "$queryRaw">;
type Revision = { id: string; level: DailyLevel; action: string; actor: string; created_at: Date };
const game = z.enum(["ghost", "perception"]);
const input = z
  .object({
    game,
    day: z.number().int(),
    base: z.string().max(30),
    action: z.enum(["draft", "approve", "publish", "rollback", "validate"]),
    level: dailyLevelSchema,
  })
  .strict();
export function dailySeed(game: DailyLevel["game"], day: number) {
  return createHash("sha256").update(`ometwin:1:${game}:${day}`).digest().readUInt32LE(0);
}
export function friday(day: number) {
  return new Date(day * 86400000 + 19800000).getUTCDay() === 5;
}
export async function publishedLevel(db: Db, game: DailyLevel["game"], day: number) {
  const [row] = await db.$queryRaw<
    { id: string; level: DailyLevel }[]
  >`SELECT id::text,level FROM daily_game_levels WHERE game=${game} AND day=${day} AND engine_version=1 AND action IN ('publish','rollback') ORDER BY daily_game_levels.id DESC LIMIT 1`;
  return row ?? null;
}
export async function lockLevel(
  db: Prisma.TransactionClient,
  game: DailyLevel["game"],
  day: number,
  shared = false
) {
  if (shared) {
    await db.$executeRaw`SELECT pg_advisory_xact_lock_shared(${game === "ghost" ? 7361 : 7362}::int,${day}::int)`;
    return;
  }
  await db.$executeRaw`SELECT pg_advisory_xact_lock(${game === "ghost" ? 7361 : 7362}::int,${day}::int)`;
}
function checks(level: DailyLevel) {
  const errors = validateDailyLevel(level);
  if (errors.length) return { errors, checks: 0 };
  if (level.game === "ghost") return { errors, checks: 1800 };
  const board = perceptionBoard(0, level.hard, level);
  return {
    errors,
    checks: 5,
    targets: board.targets,
    accuracy: perceptionScores(board, board.targets).score,
  };
}
export const dailyLevelRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook("onRequest", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    if (
      !process.env.ADMIN_OPS_SECRET ||
      req.headers["x-admin-secret"] !== process.env.ADMIN_OPS_SECRET ||
      !["owner", "admin"].includes(String(req.headers["x-admin-role"])) ||
      !req.headers["x-admin-id"]
    )
      return reply.code(403).send({ message: "Owner or admin required." });
  });
  app.get("/v1/admin/studio/daily", async (req, reply) => {
    const today = ticketDay(Date.now()),
      args = z
        .object({ game: game.default("ghost"), day: z.coerce.number().int().optional() })
        .safeParse(req.query);
    if (!args.success) return reply.code(400).send();
    const day = args.data.day ?? today + 1;
    if (Math.abs(day - today) > 370) return reply.code(400).send();
    const history = await prisma.$queryRaw<
      Revision[]
    >`SELECT id::text,level,action,actor,created_at FROM daily_game_levels WHERE game=${args.data.game} AND day=${day} ORDER BY daily_game_levels.id DESC LIMIT 50`;
    const published = await publishedLevel(prisma, args.data.game, day);
    const stats = await prisma.$queryRaw<
      { day: number; game: string; players: number; average: number }[]
    >`SELECT day,game,count(*)::int AS players,round(avg(first_score))::int AS average FROM daily_game_records WHERE day BETWEEN ${day - 3} AND ${day + 3} AND version=1 GROUP BY day,game HAVING count(*)>=20 ORDER BY day,game`;
    const calendar = await prisma.$queryRaw<
      { day: number; game: string; action: string }[]
    >`SELECT DISTINCT ON (day,game) day,game,action FROM daily_game_levels WHERE day BETWEEN ${day - 3} AND ${day + 3} ORDER BY day,game,id DESC`;
    return {
      today,
      day,
      game: args.data.game,
      history,
      published,
      calendar,
      stats,
      level:
        history[0]?.level ??
        defaultLevel(args.data.game, dailySeed(args.data.game, day), friday(day)),
    };
  });
  app.post(
    "/v1/admin/studio/daily",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const parsed = input.safeParse(req.body);
      if (!parsed.success)
        return reply.code(400).send({
          message: "Invalid level settings.",
          errors: parsed.error.issues.map((i) => `${i.path.join(" ")}: ${i.message}`),
        });
      const { game, level, day, action, base } = parsed.data;
      if (level.game !== game || Math.abs(day - ticketDay(Date.now())) > 370)
        return reply.code(400).send({ message: "Invalid game or date." });
      const report = checks(level);
      if (action === "validate") return report;
      if (report.errors.length && action !== "draft")
        return reply
          .code(400)
          .send({
            message: "Fix validation errors before approval or publishing.",
            errors: report.errors,
          });
      const saved = await prisma.$transaction(async (db) => {
        await lockLevel(db, game, day);
        if (day <= ticketDay(Date.now())) return false;
        const [latest] = await db.$queryRaw<
          Revision[]
        >`SELECT id::text,level,action FROM daily_game_levels WHERE game=${game} AND day=${day} ORDER BY daily_game_levels.id DESC LIMIT 1`;
        if ((latest?.id ?? "") !== base) return false;
        const same =
          latest && JSON.stringify(dailyLevelSchema.parse(latest.level)) === JSON.stringify(level);
        if (action === "approve" && (!same || latest?.action !== "draft")) return false;
        if (action === "publish" && (!same || latest?.action !== "approve")) return false;
        if (
          action === "rollback" &&
          !(
            await db.$queryRaw<
              unknown[]
            >`SELECT 1 FROM daily_game_levels WHERE game=${game} AND day=${day} AND action='publish' AND level=${JSON.stringify(level)}::jsonb LIMIT 1`
          ).length
        )
          return false;
        await db.$executeRaw`INSERT INTO daily_game_levels(game,day,action,level,actor) VALUES(${game},${day},${action},${JSON.stringify(level)}::jsonb,${String(req.headers["x-admin-id"])})`;
        return true;
      });
      if (!saved)
        return reply.code(409).send({
          message:
            "Reload the level. Only future dates can change; save a draft, approve unchanged, and publish.",
        });
      return report;
    }
  );
};
