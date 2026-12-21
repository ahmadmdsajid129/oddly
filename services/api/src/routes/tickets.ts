import { recordContentSignal } from "../services/content-engagement.js";
import {publicGame} from "@oddly/shared";
import { schedule } from "./studio.js";
import { ticketDay, gameOf, deckPair, type Game, performancePoints } from "@oddly/shared";
import { createHmac } from "node:crypto";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { solve, puzzle, type TicketPage, type TicketState } from "@oddly/shared";
import { prisma } from "../db/client.js";
import { getAuthAccount } from "../auth/tokens.js";

export const ticketInput = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("open"),
      deck: z
        .number()
        .int()
        .refine((v) => [5, 6, 8].includes(v))
        .optional(),
      pair: z.array(z.number().int().min(0).max(7)).length(2).optional(),
      misses: z.number().int().min(0).max(999).optional(),
      day: z.number().int().optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal("move"),
      day: z.number().int(),
      proof: z.array(z.number().int().min(0).max(100)).min(1).max(257),
      hinted: z.boolean().optional(),
      tries: z.number().int().min(1).max(999).optional(),
    })
    .strict(),
  z.object({ action: z.literal("seek"), day: z.number().int(), enabled: z.boolean() }).strict(),
  z
    .object({
      action: z.literal("half"),
      day: z.number().int(),
      orbit: z.string().uuid(),
      answer: z.number().int().min(0).max(4).optional(),
    })
    .strict(),
]);
export function secretPair(me: string, day: number, count: number) {
  const key =
    process.env.TICKET_SECRET ||
    process.env.COOKIE_SECRET ||
    process.env.JWT_ACCESS_SECRET ||
    "local-ticket";
  return deckPair(
    createHmac("sha256", key)
      .update(JSON.stringify(["cutout", me, day, count]))
      .digest(),
    count
  );
}
export const ticketRoutes: FastifyPluginAsyncZod = async (app) => {
  let cached: { day: number; games: Promise<Game[]> } | undefined;
  app.get("/v1/tickets/desk", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    const me = (await getAuthAccount(req))?.accountId,
      day = ticketDay(Date.now());
    if (cached?.day !== day)
      cached = {
        day,
        games: schedule(prisma, day).catch((err) => {
          cached = undefined;
          throw err;
        }),
      };
    const games = await cached.games;
    if (me) await recordContentSignal(req, { surface: "hidden", content: `${day}:${games[gameOf(day)]?.kind ?? "default"}`, mode: "daily", stage: "exposed" });
    return { day, games:games.map(g=>publicGame(g)), pairs: me ? [5, 6, 8].map((n) => secretPair(me, day, n)) : null };
  });
  app.get("/v1/tickets/today", async (_req, reply) => {
    reply.header("Cache-Control", "no-store");
    const [row] = await prisma.$queryRaw<
      { found: number; solved: number }[]
    >`SELECT found,solved FROM ticket_totals WHERE day=floor((extract(epoch FROM clock_timestamp())-5400)/86400)::int`;
    return row ?? { found: 0, solved: 0 };
  });
  app.post(
    "/v1/tickets",
    { config: { rateLimit: { max: 50, timeWindow: "1 minute" } } },
    async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      if (process.env.NODE_ENV === "production" && !process.env.JWT_ACCESS_SECRET)
        return reply.code(503).send();
      const auth = await getAuthAccount(req);
      if (!auth) return reply.code(401).send();
      const parsed = ticketInput.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send();
      const data = parsed.data,
        me = auth.accountId;
      const key =
        process.env.TICKET_SECRET || process.env.COOKIE_SECRET || process.env.JWT_ACCESS_SECRET;
      if (!key && process.env.NODE_ENV === "production") return reply.code(503).send();
      const result = await prisma.$transaction(
        async (tx) => {
          const player = await tx.account.findFirst({
            where: { id: me, deleted_at: null },
            select: { id: true },
          });
          if (!player) return 401;
          const [clock] = await tx.$queryRaw<
            { day: number }[]
          >`SELECT floor((extract(epoch FROM clock_timestamp())-5400)/86400)::int AS day`;
          const day = clock!.day;
          if (data.day != null && data.day !== day) return 409;
          const seed = (scope: string) =>
            createHmac("sha256", key || "local-ticket")
              .update(JSON.stringify(["ticket-v1", day, me, scope]))
              .digest();
          const [saved] = await tx.$queryRaw<
            { game: Game }[]
          >`SELECT game FROM ot_runs WHERE account=${me} AND day=${day}`;
          const game = saved?.game ?? (await schedule(tx, day))[gameOf(day)]!;
          const board = { ...puzzle(day, seed("solo:" + game.seed)), game };
          if (!saved) {
            if (data.action !== "open") return 409;
            if (
              !data.deck ||
              !data.pair ||
              data.day !== day ||
              secretPair(me, day, data.deck).sort().join() != data.pair.slice().sort().join()
            )
              return 403;
            await tx.$executeRaw`INSERT INTO ot_runs(account,day,game,misses,start_at) VALUES(${me},${day},${JSON.stringify(game)}::jsonb,${data.misses ?? 0},clock_timestamp()) ON CONFLICT DO NOTHING`;
          }
          if (data.action === "open") {
            const fresh =
              await tx.$executeRaw`INSERT INTO hidden_tickets(account,day,edition,started_at) VALUES (${me},${day},2,clock_timestamp()) ON CONFLICT DO NOTHING`;
            if (fresh)
              await tx.$executeRaw`INSERT INTO ticket_totals(day,found) VALUES(${day},1) ON CONFLICT(day) DO UPDATE SET found=ticket_totals.found+1`;
          }
          if (data.action === "open")
            await tx.$executeRaw`UPDATE hidden_tickets SET edition=2, started_at=clock_timestamp(), moves=0 WHERE account=${me} AND day=${day} AND edition=1 AND route IS NULL`;
          // Serialize opt-ins before locking either row, including simultaneous first requests.
          if (data.action === "seek")
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(272727,${day}::int)`;
          const [row] = await tx.$queryRaw<
            {
              route: number | null;
              waiting: boolean;
              partner: string | null;
              edition: number;
              seeking: boolean;
            }[]
          >`SELECT route,partner,edition,seeking,last_try>clock_timestamp()-interval '450 milliseconds' AS waiting FROM hidden_tickets WHERE day=${day} AND account=${me} FOR UPDATE`;
          if (!row) return 409;
          let cooldown = false;
          if (data.action === "move" && row.route === null) {
            const route = solve(board, data.proof);
            if (row.waiting && route === null) cooldown = true;
            else {
              const updated =
                await tx.$executeRaw`UPDATE hidden_tickets SET elapsed=CASE WHEN ${route}::int IS NULL THEN NULL ELSE GREATEST(1,round(extract(epoch FROM clock_timestamp()-started_at))::int) END,moves=moves+1,last_try=clock_timestamp(),route=${route}::smallint WHERE account=${me} AND day=${day} AND edition=2 AND route IS NULL AND clock_timestamp()<to_timestamp(${(day + 1) * 86400 + 5400})`;
              if (!updated) return 409;
              await tx.$executeRaw`UPDATE ot_runs SET attempts=greatest(attempts+1,${data.tries ?? 1}::int), hinted=hinted OR ${data.hinted ?? false},point=${game.kind === 8 && route !== null ? data.proof : null}::int[] WHERE day=${day} AND account=${me}`;
              if (route !== null)
                await tx.$executeRaw`UPDATE ticket_totals SET solved=solved+1,sketch_solves=sketch_solves+1,sketch_counts[${route + 1}::int]=sketch_counts[${route + 1}::int]+1 WHERE day=${day}`;
            }
          }
          const eligible = { age_confirmed_at: { not: null }, is_synthetic: false };
          const mine = await tx.player.findMany({
            where: { account_id: me, ...eligible },
            select: { id: true },
          });
          const ids = mine.map((p) => p.id);
          const blocks = await tx.block.findMany({
            where: { OR: [{ blocker: { account_id: me } }, { blocked: { account_id: me } }] },
            select: {
              blocker: { select: { account_id: true } },
              blocked: { select: { account_id: true } },
            },
          });
          const excluded = [
            me,
            ...blocks
              .flatMap((b) => [b.blocker.account_id, b.blocked.account_id])
              .filter((x): x is string => !!x),
          ];
          const safe = {
            ...eligible,
            account_id: { notIn: excluded },
            account: { deleted_at: null },
          };
          if (data.action === "seek") {
            if (!ids.length || row.route === null) return 403;
            if (!row.partner) {
              await tx.$executeRaw`UPDATE hidden_tickets SET seeking=${data.enabled} WHERE account=${me} AND day=${day}`;
              row.seeking = data.enabled;
              if (data.enabled) {
                const [other] = await tx.$queryRaw<
                  { account: string }[]
                >`SELECT h.account FROM hidden_tickets h JOIN accounts a ON a.id=h.account LEFT JOIN ot_runs r ON r.account=h.account AND r.day=h.day LEFT JOIN ot_runs mine ON mine.account=${me} AND mine.day=h.day
 WHERE h.day=${day} AND (h.route=${row.route} OR (mine.point IS NOT NULL AND r.point IS NOT NULL)) AND h.edition=${row.edition} AND h.seeking AND h.partner IS NULL AND a.deleted_at IS NULL
 AND NOT(h.account=ANY(${excluded}::text[])) AND EXISTS(SELECT 1 FROM players p WHERE p.account_id=h.account AND p.age_confirmed_at IS NOT NULL AND p.is_synthetic=false)
 ORDER BY (r.point[1]-mine.point[1])^2+(r.point[2]-mine.point[2])^2,h.last_try,h.account LIMIT 1 FOR UPDATE OF h`;
                if (other)
                  await tx.$executeRaw`UPDATE hidden_tickets SET partner=CASE WHEN account=${me} THEN ${other.account} ELSE ${me} END,seeking=false WHERE day=${day} AND account IN (${me},${other.account})`;
              }
            }
          }
          const pages = await tx.$queryRaw<
            TicketPage[]
          >`SELECT (SELECT r.game FROM ot_runs r WHERE r.day=h.day AND r.account=h.account) AS game,h.day,h.moves,h.route,h.edition,h.elapsed,t.found,CASE WHEN h.edition=2 THEN t.sketch_solves ELSE t.solved-t.sketch_solves END AS solved,CASE WHEN h.edition=2 THEN t.sketch_counts ELSE t.counts END AS counts,
 EXISTS(SELECT 1 FROM hidden_tickets peer JOIN accounts a ON a.id=peer.account WHERE peer.day=h.day AND peer.account=h.partner AND peer.partner=h.account AND a.deleted_at IS NULL AND NOT(peer.account=ANY(${excluded}::text[])) AND EXISTS(SELECT 1 FROM players p WHERE p.account_id=peer.account AND p.age_confirmed_at IS NOT NULL AND p.is_synthetic=false)) AS paired,
 false AS coincidence,false AS together FROM hidden_tickets h JOIN ticket_totals t USING(day)
 WHERE h.account=${me} AND (h.day=${day} OR h.route IS NOT NULL) ORDER BY h.day DESC`;
          const today = pages[0]!;
          if (!ids.length) for (const page of pages) page.paired = false;
          const coop: TicketState["coop"] = [];
          if (ids.length) {
            const twins = await tx.$queryRaw<
              { day: number }[]
            >`SELECT DISTINCT h.day FROM hidden_tickets h JOIN matches m ON m.drop_date=date '1970-01-01'+h.day JOIN players a ON a.id=m.player_a_id JOIN players b ON b.id=m.player_b_id
 WHERE h.account=${me} AND h.partner IS NOT NULL AND m.is_mutual AND NOT m.is_provisional AND NOT m.is_synthetic AND ((a.account_id=h.account AND b.account_id=h.partner) OR (a.account_id=h.partner AND b.account_id=h.account))`;
            const days = new Set(twins.map((x) => x.day));
            for (const p of pages) p.coincidence = p.paired && days.has(p.day);
            const orbits = await tx.orbit.findMany({
              where: {
                status: "active",
                OR: [
                  { player_a_id: { in: ids }, player_b: safe },
                  { player_b_id: { in: ids }, player_a: safe },
                ],
              },
              select: {
                id: true,
                player_a: { select: { account_id: true } },
                player_b: { select: { account_id: true } },
              },
              orderBy: { created_at: "desc" },
            });
            if (data.action === "half") {
              if (today.route === null || !orbits.some((o) => o.id === data.orbit)) return 403;
              const id = data.orbit;
              const o = orbits.find((x) => x.id === id)!;
              const peer =
                o.player_a.account_id === me ? o.player_b.account_id : o.player_a.account_id;
              if (data.answer === undefined)
                await tx.$executeRaw`INSERT INTO ticket_halves(orbit,day,account,sent) VALUES(${id},${day},${me},${seed(id)[0]! % 5}::smallint) ON CONFLICT DO NOTHING`;
              else
                await tx.$executeRaw`UPDATE ticket_halves SET answered=true WHERE orbit=${id} AND day=${day} AND account=${me} AND EXISTS(SELECT 1 FROM ticket_halves WHERE orbit=${id} AND account=${peer} AND day=${day} AND sent=${data.answer})`;
            }
            if (orbits.length) {
              const halves = await tx.$queryRaw<
                { orbit: string; account: string; sent: number; answered: boolean; day: number }[]
              >`SELECT * FROM ticket_halves WHERE orbit=ANY(${orbits.map((o) => o.id)}::text[])`;
              const complete = new Set<number>();
              for (const o of orbits) {
                const peer =
                  o.player_a.account_id === me ? o.player_b.account_id : o.player_a.account_id;
                const own = halves.filter((h) => h.orbit === o.id && h.account === me);
                const theirs = halves.filter((h) => h.orbit === o.id && h.account === peer);
                for (const h of own)
                  if (h.answered && theirs.some((t) => t.day === h.day && t.answered))
                    complete.add(h.day);
                const a = own.find((h) => h.day === day),
                  b = theirs.find((h) => h.day === day);
                if (today.route !== null)
                  coop.push({
                    id: o.id,
                    clue: seed(o.id)[0]! % 5,
                    sent: !!a,
                    received: a && b ? b.sent : null,
                    answered: !!a?.answered,
                    complete: !!(a?.answered && b?.answered),
                  });
              }
              for (const p of pages) p.together = complete.has(p.day);
            }
          }
          // Never disclose other routes or a rare route's raw count.
          for (const page of pages)
            page.counts = page.counts.map((n, i) =>
              page.route === i && page.solved >= 100 ? n : 0
            );
          let timeRank: number | null = null;
          if (today.elapsed != null && today.solved >= 100) {
            timeRank = await ticketSpeedRank(tx, day, today.elapsed);
          }
          let insights: TicketState["insights"];
          if (today.route != null && today.edition === 2) {
            const [result] = await tx.$queryRaw<
              {
                tries: number;
                misses: number;
                hinted: boolean;
                distance: number | null;
                density: number | null;
              }[]
            >`SELECT r.attempts AS tries,r.misses,r.hinted,CASE WHEN ${today.paired} THEN round(sqrt((r.point[1]-peer.point[1])^2+(r.point[2]-peer.point[2])^2)::numeric,1)::float8 END AS distance,
 CASE WHEN r.point IS NOT NULL AND ${today.solved}>=100 THEN (SELECT round(100*avg(CASE WHEN (o.point[1]-r.point[1])^2+(o.point[2]-r.point[2])^2<=100 THEN 1 ELSE 0 END),1)::float8 FROM ot_runs o WHERE o.day=r.day AND o.point IS NOT NULL) END AS density
 FROM ot_runs r JOIN hidden_tickets h USING(account,day) LEFT JOIN ot_runs peer ON peer.day=r.day AND peer.account=h.partner WHERE r.account=${me} AND r.day=${day}`;
            if (result) {
              const score =
                timeRank == null
                  ? null
                  : performancePoints(result.tries, result.misses, result.hinted, timeRank);
              insights = { ...result, score, rank: timeRank, percentile: null };
              if (score !== null) {
                insights.percentile = await performanceRank(tx, day, score);
              }
            }
          }
          return {
            insights,
            efficiency: null,
            timeRank,
            puzzle: {...board,game:publicGame(game)},
            pages: pages.map(p=>p.game?{...p,game:publicGame(p.game)}:p),
            coop,
            cooldown,
            seeking: row.seeking && !today.paired,
            canPair: ids.length > 0 && !row.partner,
          } satisfies TicketState;
        },
        { timeout: 10000 }
      );
      if (typeof result === "number") return reply.code(result).send();
      const today = result.pages.find(p => p.day === result.puzzle.day);
      if (today && (data.action === "open" || data.action === "move" && today.route !== null)) {
        await recordContentSignal(req, { surface: "hidden", content: `${today.day}:${result.puzzle.game?.kind ?? "default"}`, mode: "daily", stage: data.action === "open" ? "started" : "completed", durationMs: data.action === "move" && today.elapsed != null ? today.elapsed * 1000 : undefined });
      }
      return result;
    }
  );
};

export async function ticketSpeedRank(
  tx: Pick<typeof prisma, "$queryRaw">,
  day: number,
  elapsed: number
) {
  const [rank] = await tx.$queryRaw<
    { score: number | null }[]
  >`SELECT round(100*avg(CASE WHEN elapsed<${elapsed} THEN 1 WHEN elapsed=${elapsed} THEN 0.5 ELSE 0 END),1)::float8 AS score FROM hidden_tickets WHERE day=${day} AND edition=2 AND elapsed IS NOT NULL HAVING count(*)>=100`;
  return rank?.score ?? null;
}

export async function performanceRank(
  tx: Pick<typeof prisma, "$queryRaw">,
  day: number,
  score: number
) {
  const [percent] = await tx.$queryRaw<
    { pct: number }[]
  >`WITH sample AS (SELECT r.attempts,r.misses,r.hinted,100*(rank() OVER (ORDER BY elapsed)-1+count(*) OVER(PARTITION BY elapsed)*0.5)/count(*) OVER() speed FROM ot_runs r JOIN hidden_tickets h USING(day,account) WHERE day=${day} AND h.edition=2 AND elapsed IS NOT NULL), scores AS (SELECT round(35.0/greatest(attempts,1)+0.3*(100-round(speed,1))+20.0/(1+misses)+CASE WHEN hinted THEN 0 ELSE 15 END) AS n FROM sample)
 SELECT round(avg(CASE WHEN n>${score} THEN 100 WHEN n=${score} THEN 50 ELSE 0 END),2)::float8 pct FROM scores HAVING count(*)>=100`;
  return percent?.pct ?? null;
}
