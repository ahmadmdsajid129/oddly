import { isDropRevealed } from "../lib/drop-reveal.js";
import { todayDropDate } from "@oddly/shared";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { resolveAuthenticatedPlayer } from "../auth/player-auth.js";
import { prisma } from "../db/client.js";
import { getCoordsForRegion } from "./globe.js";

const floor = 20;
type Vote = { region: string; question: string; value: string; n: number };
type Choice = { value: string; label: string };
type Pick = { question_id: string; value: unknown };
const options = z.array(
  z.object({ value: z.union([z.string(), z.number(), z.boolean()]), label: z.string() })
);
export function regionalResults(rows: Vote[], choices: Choice[], mine?: string) {
  const counts = new Map<string, number[]>();
  for (const row of rows) {
    const i = choices.findIndex((o) => o.value === row.value);
    if (i < 0) continue;
    const list = counts.get(row.region) ?? choices.map(() => 0);
    list[i] = list[i]! + row.n;
    counts.set(row.region, list);
  }
  return [...counts].flatMap(([code, values]) => {
    const total = values.reduce((a, b) => a + b, 0);
    if (total < floor) return [];
    const top = Math.max(...values);
    const winners = values.flatMap((n, i) => (n === top ? [i] : []));
    const shares = values.map((n) => Math.round((n * 100) / total));
    const idx = choices.findIndex((o) => o.value === mine);
    return [
      {
        code,
        coords: getCoordsForRegion(code),
        winners,
        shares,
        agreement: idx < 0 ? null : shares[idx],
      },
    ];
  });
}

export const atlasRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get<{ Querystring: { lane: string } }>(
    "/v1/globe/atlas",
    { schema: { querystring: z.object({ lane: z.string().max(50) }) } },
    async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      const lane = await prisma.lane.findUnique({
        where: { slug: req.query.lane },
        select: { id: true },
      });
      if (!lane) return reply.code(404).send();
      const who = await resolveAuthenticatedPlayer(req);
      const me = who?.isGoogleAuthenticated ? who : null;
      const now = new Date(),
        today = todayDropDate(now),
        yesterday = todayDropDate(new Date(+now - 86400000));
      const submissions = me
        ? await prisma.submission.findMany({
            where: {
              player_id: me.id,
              lane_id: lane.id,
              drop_date: { in: [new Date(today), new Date(yesterday)] },
            },
            orderBy: { drop_date: "desc" },
            select: { drop_date: true, answers: true },
          })
        : [];
      const date = submissions[0]?.drop_date.toISOString().slice(0, 10) ?? yesterday;
      const day = new Date(date);
      const pick = (submissions[0]?.answers ?? []) as unknown as Pick[];
      const drop = await prisma.drop.findFirst({
        where: { lane_id: lane.id, drop_date: day },
        select: {
          id: true,
          closes_at: true,
          pairing_locked_at: true,
          questions: {
            orderBy: { position: "asc" },
            take: 5,
            select: {
              id: true,
              payload: true,
              position: true,
              answerOptions: {
                orderBy: { display_order: "asc" },
                select: { value: true, label: true },
              },
            },
          },
        },
      });
      const votes = drop && isDropRevealed(drop)
        ? await prisma.$queryRaw<Vote[]>`
 SELECT p.region,a->>'question_id' AS question,a->>'value' AS value,count(DISTINCT s.player_id)::int AS n
 FROM submissions s JOIN players p ON p.id=s.player_id CROSS JOIN LATERAL jsonb_array_elements(s.answers::jsonb) a
 WHERE s.drop_date=${day} AND s.drop_id=${drop.id} AND s.lane_id=${lane.id}
 AND p.region <> 'UNKNOWN' AND p.region <> '' AND NOT s.is_bot_flagged AND s.is_synthetic IS NOT TRUE
 GROUP BY 1,2,3`
        : [];
      const questions = (drop?.questions ?? []).map((q) => {
        const payload = q.payload as { prompt?: unknown; options?: unknown };
        const parsed = options.safeParse(payload?.options);
        const choices = q.answerOptions.length
          ? q.answerOptions
          : parsed.success
            ? parsed.data.map((c) => ({ ...c, value: String(c.value) }))
            : [];
        const answer = pick.find((a) => a.question_id === q.id);
        const mine = answer ? String(answer.value) : undefined;
        return {
          position: q.position,
          prompt: typeof payload?.prompt === "string" ? payload.prompt : "Question " + q.position,
          labels: choices.map((o) => o.label),
          mine: choices.findIndex((o) => o.value === mine),
          regions: regionalResults(
            votes.filter((v) => v.question === q.id),
            choices,
            mine
          ),
        };
      });
      // Only return confirmed, unblocked destinations with a qualifying population in that Drop.
      const trail = me
        ? await prisma.$queryRaw<{ date: string; code: string }[]>`
 WITH trips AS (
 SELECT m.drop_date,p.region AS code FROM matches m
 JOIN players p ON p.id=CASE WHEN m.player_a_id=${me.id} THEN m.player_b_id ELSE m.player_a_id END
 WHERE (m.player_a_id=${me.id} OR m.player_b_id=${me.id}) AND m.lane_id=${lane.id}
 AND m.is_mutual AND NOT m.is_provisional AND m.is_synthetic IS NOT TRUE AND p.region <> 'UNKNOWN'
 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE (b.blocker_id=${me.id} AND b.blocked_id=p.id) OR (b.blocked_id=${me.id} AND b.blocker_id=p.id))
 )
 SELECT to_char(t.drop_date,'YYYY-MM-DD') AS date,t.code FROM trips t
 WHERE EXISTS(SELECT 1 FROM submissions s JOIN players r ON r.id=s.player_id
 WHERE s.drop_date=t.drop_date AND s.lane_id=${lane.id} AND r.region=t.code AND NOT s.is_bot_flagged AND s.is_synthetic IS NOT TRUE
 GROUP BY s.drop_date HAVING count(DISTINCT s.player_id)>=${floor})
 ORDER BY t.drop_date ASC`
        : [];
      return {
        date,
        today,
        signed: !!me,
        home: me ? getCoordsForRegion(me.region) : null,
        questions,
        trail: trail.map((row) => ({ ...row, coords: getCoordsForRegion(row.code) })),
      };
    }
  );
};
