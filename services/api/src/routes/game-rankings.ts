import { createHash, randomUUID } from "node:crypto";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { getTwinDay, offsetDate } from "@oddly/shared";
import { z } from "zod";
import { getAuthAccount } from "../auth/tokens.js";
import { prisma } from "../db/client.js";
import { competitionWindows, dayNo } from "../services/game-seasons.js";

const selection = z.object({
  game: z.enum(["sprint", "perception", "duo"]).default("perception"),
  period: z.enum(["daily", "weekly", "season", "previous"]).default("weekly"),
});
type Ranked = {
  account_id: string;
  partner: string | null;
  seed: string;
  place: number;
  points: number;
  attempts: number;
  population: number;
};

async function eligibleAccount(req: Parameters<typeof getAuthAccount>[0]) {
  const id = (await getAuthAccount(req))?.accountId;
  if (!id) return null;
  const [allowed] = await prisma.$queryRaw<{ adult: boolean }[]>`
    SELECT EXISTS(SELECT 1 FROM accounts a JOIN players p ON p.account_id=a.id
      WHERE a.id=${id} AND a.deleted_at IS NULL AND p.age_confirmed_at IS NOT NULL
        AND p.is_synthetic IS NOT TRUE) adult`;
  return allowed?.adult ? id : null;
}

async function config() {
  const settings = await prisma.appConfig.findMany({
    where: {
      key: { in: ["rankings.enabled", "rankings.min_pool", "privacy.k_anonymity_min_size"] },
    },
    select: { key: true, value: true },
  });
  const value = (key: string) => settings.find((row) => row.key === key)?.value;
  const floor = Math.max(
    20,
    Number(value("privacy.k_anonymity_min_size")) || 20,
    Number(value("rankings.min_pool")) || 20
  );
  return { enabled: value("rankings.enabled") === true, floor };
}

export const gameRankingsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook("onRequest", async (_, reply) => {
    reply.header("Cache-Control", "private,no-store");
  });
  app.post(
    "/v1/game-rankings",
    { config: { rateLimit: { max: 12, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const account = await eligibleAccount(req);
      if (!account)
        return reply.code(401).send({ message: "Sign in and confirm your age to use rankings." });
      const input = z.object({ enabled: z.boolean() }).strict().safeParse(req.body);
      if (!input.success)
        return reply.code(400).send({ message: "Choose a valid ranking preference." });
      if (input.data.enabled) {
        if (!(await config()).enabled)
          return reply.code(409).send({ message: "Rankings are currently paused." });
        await prisma.$executeRaw`
        INSERT INTO game_ranking_opt_ins(account_id,alias_seed,enabled_at)
        VALUES(${account},${randomUUID()},clock_timestamp()) ON CONFLICT(account_id) DO NOTHING`;
      } else {
        await prisma.$executeRaw`DELETE FROM game_ranking_opt_ins WHERE account_id=${account}`;
      }
      return { optedIn: input.data.enabled };
    }
  );

  app.get(
    "/v1/game-rankings",
    { config: { rateLimit: { max: 45, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const account = await eligibleAccount(req);
      if (!account)
        return reply.code(401).send({ message: "Sign in and confirm your age to use rankings." });
      const parsed = selection.safeParse(req.query);
      if (!parsed.success)
        return reply.code(400).send({ message: "Choose a valid game and ranking period." });
      const { game, period } = parsed.data;
      const today = getTwinDay(new Date());
      const windows = competitionWindows(today);
      const window =
        period === "previous"
          ? { from: offsetDate(windows.season.from, -28), until: windows.season.from }
          : windows[period];
      const { enabled, floor } = await config();
      const [[opt], stamps, rows] = await Promise.all([
        prisma.$queryRaw<{ enabled: boolean }[]>`
        SELECT EXISTS(SELECT 1 FROM game_ranking_opt_ins WHERE account_id=${account}) enabled`,
        prisma.$queryRaw<{ season: string; stamp: string }[]>`
        SELECT season_start::text season,stamp FROM game_season_stamps
        WHERE account_id=${account} ORDER BY season_start DESC,stamp LIMIT 36`,
        enabled
          ? prisma.$queryRaw<Ranked[]>`
        WITH blocked AS (
          SELECT CASE WHEN p.account_id=${account} THEN q.account_id ELSE p.account_id END id
          FROM blocks b JOIN players p ON p.id=b.blocker_id JOIN players q ON q.id=b.blocked_id
          WHERE p.account_id=${account} OR q.account_id=${account}
        ), opted AS (
          SELECT i.* FROM game_ranking_opt_ins i
          JOIN accounts a ON a.id=i.account_id AND a.deleted_at IS NULL
          WHERE NOT EXISTS(SELECT 1 FROM blocked b WHERE b.id=i.account_id)
            AND EXISTS (
              SELECT 1 FROM players p WHERE p.account_id=i.account_id AND p.age_confirmed_at IS NOT NULL
                AND p.is_synthetic IS NOT TRUE)
        ), scores AS (
          SELECT r.account_id,NULL::text partner,i.alias_seed seed,
            sum(CASE WHEN r.kind='sprint' THEN r.score*20 ELSE r.score END)::int points,count(*)::int attempts
          FROM paper_runs r JOIN opted i ON i.account_id=r.account_id AND i.enabled_at<=r.finished_at
          WHERE r.kind=${game} AND r.day>=${window.from}::date AND r.day<${window.until}::date
            AND r.room_id IS NULL AND r.items IS NULL AND r.score IS NOT NULL
            AND r.score BETWEEN 0 AND CASE WHEN r.kind='sprint' THEN 5 ELSE 100 END
          GROUP BY r.account_id,i.alias_seed
          UNION ALL
          SELECT d.account_a,d.account_b,ia.alias_seed||ib.alias_seed||d.orbit_id,
            max((d.result->>'score')::int),count(DISTINCT d.day)::int
          FROM duo_challenges d JOIN opted ia ON ia.account_id=d.account_a AND ia.enabled_at<=d.completed_at
          JOIN opted ib ON ib.account_id=d.account_b AND ib.enabled_at<=d.completed_at
          JOIN orbits o ON o.id=d.orbit_id AND o.status='active'
          WHERE ${game}='duo' AND d.day>=${dayNo(window.from)} AND d.day<${dayNo(window.until)}
            AND d.round=0 AND d.on_time AND d.result IS NOT NULL
            AND NOT EXISTS (
              SELECT 1 FROM blocks b JOIN players p ON p.id=b.blocker_id JOIN players q ON q.id=b.blocked_id
              WHERE (p.account_id=d.account_a AND q.account_id=d.account_b) OR
                    (q.account_id=d.account_a AND p.account_id=d.account_b))
          GROUP BY d.orbit_id,d.account_a,d.account_b,ia.alias_seed,ib.alias_seed
        ), ranked AS (
          SELECT *,rank() OVER(ORDER BY points DESC)::int place,count(*) OVER()::int population,
            row_number() OVER(ORDER BY points DESC,seed) line FROM scores
        )
        SELECT account_id,partner,seed,place,points,attempts,population FROM ranked
        WHERE (population>=${floor} AND line<=50) OR account_id=${account} OR partner=${account}
        ORDER BY points DESC,line`
          : [],
      ]);
      const available = (rows[0]?.population ?? 0) >= floor;
      const own = rows.find((row) => row.account_id === account || row.partner === account);
      const aliasPeriod = period === "previous" ? "season" : period;
      const entries = available
        ? rows.slice(0, 50).map((row) => ({
            alias: `${game === "duo" ? "Duo" : "Player"} ${createHash("sha256")
              .update(`${aliasPeriod}:${window.from}:${game}:${row.seed}`)
              .digest("hex")
              .slice(0, 8)
              .toUpperCase()}`,
            place: row.place,
            points: row.points,
            mine: row.account_id === account || row.partner === account,
          }))
        : [];
      return {
        enabled,
        optedIn: opt?.enabled ?? false,
        available,
        population: available ? rows[0]!.population : null,
        own: own
          ? { place: available ? own.place : null, points: own.points, attempts: own.attempts }
          : null,
        entries,
        stamps,
        from: window.from,
        until: window.until,
        season: windows.season,
      };
    }
  );
};
