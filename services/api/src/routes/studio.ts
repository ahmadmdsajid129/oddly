import {
  automatic,
  recipe,
  week,
  gameOf,
  monday,
  ticketDay,
  type Game,
  solve,
  puzzle,
  FLOW,
  SCENE,
  sceneSchema,
  proofsSchema,
  sceneError,
  graphSchema,
  graphError,
} from "@oddly/shared";
import { z } from "zod";
import { prisma } from "../db/client.js";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { ticketProof } from "../ticket-fixture.js";
import { randomBytes } from "node:crypto";

type DB = Pick<typeof prisma, "$queryRaw">;
type Version = { id: string; games: Game[]; action: string; actor: string; created: Date };
const game = z
  .object({
    kind: z
      .number()
      .int()
      .min(0)
      .max(SCENE)
      .refine((k) => k !== 7),
    graph: graphSchema.optional(),
    scene: sceneSchema.optional(),
    proofs: proofsSchema.optional(),
    title: z.string().trim().min(2).max(45),
    hint: z.string().trim().max(120),
    goal: z.number().int().min(15).max(45),
    seed: z.number().int().min(0).max(65535),
    art: z.number().int().min(0).max(4),
    level: z.number().int().min(1).max(3),
  })
  .strict()
  .refine((g) =>
    g.kind === SCENE
      ? !g.graph && !sceneError(g)
      : !g.scene && !g.proofs && (g.kind === FLOW ? !!g.graph && !graphError(g.graph) : !g.graph)
  );
export const pack = z
  .array(game)
  .length(7)
  .refine(
    (rows) => new Set(rows.map((g) => (g.kind >= FLOW ? g.title.toLowerCase() : g.kind))).size === 7
  );
const input = z.object({
  monday: z.number().int(),
  action: z.enum(["draft", "approve", "publish", "simulate", "rollback"]),
  base: z.string(),
  games: pack,
});
export async function schedule(db: DB, day: number) {
  const start = monday(day);
  const [row] = await db.$queryRaw<
    { games: Game[] }[]
  >`SELECT games FROM ot_weeks WHERE monday=${start} AND action IN ('publish','rollback') ORDER BY id DESC LIMIT 1`;
  if (row) return row.games;
  const games = automatic(start);
  // Never change the interpretation of tickets already played on deployment day.
  if (start === monday(ticketDay(Date.now()))) {
    const [cutover] = await db.$queryRaw<
      { d: number }[]
    >`SELECT floor((extract(epoch FROM applied_at)-5400)/86400)::int AS d FROM oddly_schema_updates WHERE revision='029'`;
    if (cutover && monday(cutover.d) === start) {
      const fresh = week(start, 0, [0, 1, 2, 3, 4, 5, 6]);
      for (let i = 0; i < 7; i++) games[i] = i <= gameOf(cutover.d) ? recipe(i) : fresh[i]!;
    }
  }
  return games;
}
export function simulate(games: Game[], start: number) {
  return games.map((game, i) => {
    let count = 0;
    for (let j = 0; j < 20; j++) {
      const board = { ...puzzle(start + i, randomBytes(24)), game };
      for (let n = 0; n < 5; n++) {
        const v = ticketProof(board, n);
        if (solve(board, v) !== n) throw Error("Unreachable route");
        count++;
      }
    }
    return count;
  });
}
export const studioRoutes: FastifyPluginAsyncZod = async (app) => {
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
  app.get("/v1/admin/studio", async (req, reply) => {
    const today = ticketDay(Date.now()),
      start = Number((req.query as { week?: string }).week ?? monday(today));
    if (!Number.isInteger(start) || Math.abs(start - today) > 370 || gameOf(start) !== 0)
      return reply.code(400).send();
    const history = await prisma.$queryRaw<
      Version[]
    >`SELECT id::text,games,actor,created,action FROM ot_weeks WHERE monday=${start} ORDER BY ot_weeks.id DESC LIMIT 50`;
    const stats =
      await prisma.$queryRaw`SELECT r.day,count(*)::int AS starts,count(h.elapsed)::int AS solved,round(avg(h.elapsed))::int AS seconds,count(*) FILTER (WHERE h.partner IS NOT NULL)::int AS paired,count(*) FILTER(WHERE r.hinted)::int AS hints FROM ot_runs r JOIN hidden_tickets h USING(account,day) WHERE r.day BETWEEN ${start} AND ${start + 6} GROUP BY r.day ORDER BY r.day`;
    return {
      history,
      stats,
      today,
      start,
      live: await schedule(prisma, start),
      previous: (await schedule(prisma, start - 7)).map((g) => g.kind),
    };
  });
  app.post(
    "/v1/admin/studio",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const result = input.safeParse(req.body);
      if (!result.success)
        return reply
          .code(400)
          .send({ message: "Use seven distinct games with valid titles, hints and settings." });
      const { monday: start, games, base, action } = result.data;
      if (gameOf(start) !== 0 || Math.abs(start - ticketDay(Date.now())) > 370)
        return reply.code(400).send();
      const tests = simulate(games, start);
      if (action === "simulate") return { tests };
      const ok = await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(6721,${start}::int)`;
        if (start <= ticketDay(Date.now())) return false;
        const [latest] = await tx.$queryRaw<
          Version[]
        >`SELECT id::text,games,action FROM ot_weeks WHERE monday=${start} ORDER BY ot_weeks.id DESC LIMIT 1`;
        if ((latest?.id ?? "") !== base) return false;
        const same = latest && JSON.stringify(pack.parse(latest.games)) === JSON.stringify(games);
        if (action === "approve" && (!same || latest?.action !== "draft")) return false;
        if (action === "publish" && (!same || latest?.action !== "approve")) return false;
        const json = JSON.stringify(games);
        if (
          action === "rollback" &&
          !(
            await tx.$queryRaw<
              unknown[]
            >`SELECT 1 FROM ot_weeks WHERE monday=${start} AND action='publish' AND games=${json}::jsonb LIMIT 1`
          ).length
        )
          return false;
        await tx.$executeRaw`INSERT INTO ot_weeks(monday,games,actor,action) VALUES(${start},${json}::jsonb,${String(req.headers["x-admin-id"])},${action})`;
        return true;
      });
      if (!ok)
        return reply.code(409).send({
          message:
            "Reload the week. Only future weeks can change. Save a draft, approve it unchanged, then publish.",
        });
      return { tests };
    }
  );
};
