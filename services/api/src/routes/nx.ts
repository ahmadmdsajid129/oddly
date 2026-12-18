/**
 * @file nx.ts
 * @package @oddly/api
 *
 * Phase NX Endpoints:
 * - GET /v1/globe/answer-map (NX-16b, k >= 20 yesterday picks)
 * - GET /v1/globe/pulse (NX-17b, k >= 20 yesterday aggregate pulse)
 * - GET /v1/orbits/:id/chat & POST /v1/orbits/:id/chat (NX-15b sticker-only chat)
 * - GET /v1/me/passport (NX-10 k >= 20 regions & NX-11 personal quests)
 */

import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { todayDropDate, getSafeRedisClient } from "@oddly/shared";
import { prisma } from "../db/client.js";
import { resolveAuthenticatedPlayer } from "../auth/player-auth.js";

const K_ANON_FLOOR = 20;

export const APPROVED_STICKER_KEYS = new Set([
  "wave",
  "sparkles",
  "purple_heart",
  "raised_hands",
  "coffee",
  "thinking",
]);

const REGION_COORDS: Record<string, [number, number]> = {
  "South Asia": [20.59, 78.96],
  "North America": [39.82, -98.57],
  "Western Europe": [48.85, 2.35],
  "East Asia": [35.67, 139.65],
  "Southeast Asia": [1.35, 103.82],
  "Middle East": [25.2, 55.27],
  Oceania: [-33.86, 151.2],
  "South America": [-23.55, -46.63],
  Africa: [-1.29, 36.82],
  Global: [25.0, 15.0],
};

function getYesterdayTwinDay(): string {
  const yesterday = new Date(Date.now() - 86400_000);
  return todayDropDate(yesterday);
}

export const nxRoutes: FastifyPluginAsyncZod = async (app) => {
  /**
   * GET /v1/globe/answer-map (NX-16b)
   * Returns aggregated winning answer per region for yesterday's Drop (k >= 20 only).
   */
  app.get<{ Querystring: { lane?: string } }>(
    "/v1/globe/answer-map",
    {
      schema: {
        tags: ["Globe", "NX"],
        querystring: z.object({ lane: z.string().optional() }),
      },
    },
    async (req, reply) => {
      const laneSlug = req.query.lane || "everyday";
      const dropDateStr = getYesterdayTwinDay();
      const dropDate = new Date(`${dropDateStr}T00:00:00.000Z`);

      const lane = await prisma.lane.findFirst({
        where: { slug: laneSlug },
        select: { id: true },
      });

      if (!lane) {
        return reply.send({ ok: true, drop_date: dropDateStr, lane: laneSlug, regions: [] });
      }

      const drop = await prisma.drop.findFirst({
        where: { lane_id: lane.id, drop_date: dropDate },
        select: { id: true },
      });

      if (!drop) {
        return reply.send({ ok: true, drop_date: dropDateStr, lane: laneSlug, regions: [] });
      }

      const q = await prisma.question.findFirst({
        where: { drop_id: drop.id, position: 1 },
        select: {
          id: true,
          payload: true,
          answerOptions: { select: { label: true, value: true } },
        },
      });
      if (!q) return reply.send({ ok: true, drop_date: dropDateStr, lane: laneSlug, regions: [] });
      const payload = q.payload as { prompt?: string; options?: unknown };
      const options = z
        .array(z.object({ value: z.union([z.string(), z.number()]), label: z.string() }))
        .safeParse(payload?.options);
      const labels = new Map(
        (q.answerOptions.length ? q.answerOptions : options.success ? options.data : []).map(
          (o) => [String(o.value), o.label]
        )
      );
      const votes = await prisma.$queryRaw<{ region: string; value: string; n: number }[]>`
        SELECT p.region,a->>'value' AS value,count(DISTINCT s.player_id)::int AS n
        FROM submissions s JOIN players p ON p.id=s.player_id
        CROSS JOIN LATERAL jsonb_array_elements(s.answers::jsonb) a
        WHERE s.drop_date=${dropDate} AND s.drop_id=${drop.id} AND s.lane_id=${lane.id}
          AND p.region IS NOT NULL AND p.region <> 'UNKNOWN' AND NOT s.is_bot_flagged AND s.is_synthetic IS NOT TRUE
          AND a->>'question_id'=${q.id}
        GROUP BY p.region,a->>'value' ORDER BY n DESC,value`;
      const byRegion = new Map<string, typeof votes>();
      for (const row of votes) {
        if (!labels.has(row.value)) continue;
        const group = byRegion.get(row.region) ?? [];
        group.push(row);
        byRegion.set(row.region, group);
      }
      const regions = Array.from(byRegion, ([region, rows]) => {
        const count = rows.reduce((sum, r) => sum + r.n, 0);
        const top = rows[0]!;
        const top_label = rows
          .filter((r) => r.n === top.n)
          .map((r) => labels.get(r.value))
          .join(" / ");
        return {
          region,
          coords: REGION_COORDS[region] ?? null,
          top_label,
          top_pct: Math.round((100 * top.n) / count),
          count,
        };
      }).filter((r) => r.count >= K_ANON_FLOOR);
      return reply.send({
        ok: true,
        prompt: typeof payload?.prompt === "string" ? payload.prompt : "",
        drop_date: dropDateStr,
        lane: laneSlug,
        regions,
      });
    }
  );

  /**
   * GET /v1/globe/pulse (NX-17b)
   * Aggregated yesterday pulse strip (k >= 20 floor enforced).
   */
  app.get<{ Querystring: { lane?: string } }>(
    "/v1/globe/pulse",
    {
      schema: {
        tags: ["Globe", "NX"],
        querystring: z.object({ lane: z.string().optional() }),
      },
    },
    async (req, reply) => {
      const laneSlug = req.query.lane || "everyday";
      const dropDateStr = getYesterdayTwinDay();
      const dropDate = new Date(`${dropDateStr}T00:00:00.000Z`);

      const lane = await prisma.lane.findFirst({
        where: { slug: laneSlug },
        select: { id: true },
      });

      if (!lane) {
        return reply.send({
          ok: true,
          drop_date: dropDateStr,
          lane: laneSlug,
          twins_formed: null,
          active_regions: 0,
          busiest_pair: null,
        });
      }

      const [totalMatches, qualifiedRegions, pairs] = await Promise.all([
        prisma.match.count({
          where: {
            drop_date: dropDate,
            lane_id: lane.id,
            is_provisional: false,
            is_mutual: true,
            NOT: { is_synthetic: true },
          },
        }),
        prisma.$queryRaw<
          { region: string }[]
        >`SELECT p.region FROM submissions s JOIN players p ON s.player_id=p.id
          WHERE s.drop_date=${dropDate} AND s.lane_id=${lane.id} AND p.region IS NOT NULL AND p.region <> 'UNKNOWN'
          AND NOT s.is_bot_flagged AND s.is_synthetic IS NOT TRUE GROUP BY p.region HAVING count(DISTINCT s.player_id)>=20`,
        prisma.$queryRaw<{ from_region: string; to_region: string; count: number }[]>`
          SELECT least(a.region,b.region) AS from_region,greatest(a.region,b.region) AS to_region,count(*)::int AS count
          FROM matches m JOIN players a ON m.player_a_id=a.id JOIN players b ON m.player_b_id=b.id
          WHERE m.drop_date=${dropDate} AND m.lane_id=${lane.id} AND NOT m.is_provisional AND m.is_mutual AND m.is_synthetic IS NOT TRUE
          AND a.region <> 'UNKNOWN' AND b.region <> 'UNKNOWN' AND a.region <> b.region
          GROUP BY 1,2 HAVING count(*)>=20 ORDER BY count DESC,1,2 LIMIT 1`,
      ]);
      const twinsFormed = totalMatches >= K_ANON_FLOOR ? totalMatches : null;
      const busiestPair = pairs[0] ?? null;
      return reply.send({
        ok: true,
        drop_date: dropDateStr,
        lane: laneSlug,
        twins_formed: twinsFormed,
        active_regions: qualifiedRegions.length,
        busiest_pair: busiestPair,
      });
    }
  );

  /**
   * GET /v1/orbits/:id/chat (NX-15b)
   * Returns sticker-only messages for a chat_ready Orbit.
   */
  app.get<{ Params: { id: string } }>(
    "/v1/orbits/:id/chat",
    {
      schema: {
        tags: ["Orbit", "NX"],
        params: z.object({ id: z.string().min(1) }),
      },
    },
    async (req, reply) => {
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({ ok: false, error: "UNAUTHORIZED" });
      }

      const orbit = await prisma.orbit.findUnique({
        where: { id: req.params.id },
        select: {
          id: true,
          player_a_id: true,
          player_b_id: true,
          status: true,
          chat_state: true,
        },
      });

      if (!orbit || (orbit.player_a_id !== player.id && orbit.player_b_id !== player.id)) {
        return reply.status(404).send({ ok: false, error: "ORBIT_NOT_FOUND" });
      }

      const partnerId = orbit.player_a_id === player.id ? orbit.player_b_id : orbit.player_a_id;
      const blocked = await prisma.block.findFirst({
        where: {
          OR: [
            { blocker_id: player.id, blocked_id: partnerId },
            { blocker_id: partnerId, blocked_id: player.id },
          ],
        },
        select: { id: true },
      });
      if (blocked) {
        return reply.status(403).send({ ok: false, error: "BLOCKED" });
      }

      if (orbit.status !== "active" || orbit.chat_state !== "chat_ready") {
        return reply.status(403).send({
          ok: false,
          error: "CHAT_NOT_READY",
          message: "Pass any one door, then both confirm to unlock sticker chat.",
        });
      }

      const expressions = await prisma.orbitSticker.findMany({
        where: { orbit_id: orbit.id },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        take: 100,
        select: {
          id: true,
          from_player_id: true,
          expression_key: true,
          created_at: true,
        },
      });

      return reply.send({
        ok: true,
        messages: expressions
          .reverse()
          .filter((e) => APPROVED_STICKER_KEYS.has(e.expression_key))
          .map((e) => ({
            id: e.id,
            from_me: e.from_player_id === player.id,
            expression_key: e.expression_key,
            created_at: e.created_at.toISOString(),
          })),
      });
    }
  );

  /**
   * POST /v1/orbits/:id/chat (NX-15b)
   * Sends a pre-approved sticker key in a chat_ready Orbit (zero free text).
   */
  app.post<{ Params: { id: string }; Body: { expression_key: string } }>(
    "/v1/orbits/:id/chat",
    {
      schema: {
        tags: ["Orbit", "NX"],
        params: z.object({ id: z.string().min(1) }),
        body: z.object({ expression_key: z.string().min(1) }),
      },
    },
    async (req, reply) => {
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({ ok: false, error: "UNAUTHORIZED" });
      }

      const key = req.body.expression_key;
      if (!APPROVED_STICKER_KEYS.has(key)) {
        return reply.status(400).send({
          ok: false,
          error: "INVALID_STICKER_KEY",
          message: "Only approved ExpressionTray stickers are allowed.",
        });
      }

      const orbit = await prisma.orbit.findUnique({
        where: { id: req.params.id },
        select: {
          id: true,
          player_a_id: true,
          player_b_id: true,
          status: true,
          chat_state: true,
        },
      });

      if (!orbit || (orbit.player_a_id !== player.id && orbit.player_b_id !== player.id)) {
        return reply.status(404).send({ ok: false, error: "ORBIT_NOT_FOUND" });
      }

      const partnerId = orbit.player_a_id === player.id ? orbit.player_b_id : orbit.player_a_id;
      const blocked = await prisma.block.findFirst({
        where: {
          OR: [
            { blocker_id: player.id, blocked_id: partnerId },
            { blocker_id: partnerId, blocked_id: player.id },
          ],
        },
        select: { id: true },
      });
      if (blocked) {
        return reply.status(403).send({ ok: false, error: "BLOCKED" });
      }

      if (orbit.status !== "active" || orbit.chat_state !== "chat_ready") {
        return reply.status(403).send({
          ok: false,
          error: "CHAT_NOT_READY",
          message: "Pass any one door, then both confirm to unlock sticker chat.",
        });
      }

      // Per-minute rate limit (max 10 stickers / 60s)
      try {
        const redis = getSafeRedisClient("counters");
        const rlKey = `nx15:chat:${orbit.id}:${player.id}`;
        const count = await redis.incr(rlKey);
        if (count === 1) await redis.expire(rlKey, 60);
        if (count > 10) {
          return reply.status(429).send({
            ok: false,
            error: "RATE_LIMITED",
            message: "Slow down! Max 10 stickers per minute.",
          });
        }
      } catch {
        // Fail open if counter Redis is temporarily unavailable
      }

      const created = await prisma.orbitSticker.create({
        data: {
          orbit_id: orbit.id,
          from_player_id: player.id,
          expression_key: key,
        },
      });

      return reply.status(201).send({
        ok: true,
        message: {
          id: created.id,
          from_me: true,
          expression_key: created.expression_key,
          created_at: created.created_at.toISOString(),
        },
      });
    }
  );

  /**
   * GET /v1/me/passport (NX-10 & NX-11)
   * Returns private-by-default Twin Passport regions (k >= 20 only) + personal quests.
   */
  app.get(
    "/v1/me/passport",
    {
      schema: {
        tags: ["Identity", "NX"],
      },
    },
    async (req, reply) => {
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.send({
          ok: true,
          regions: [],
          quests: [
            { id: "q_3_drops", title: "Play 3 Drops", progress: 0, target: 3, completed: false },
            {
              id: "q_3_regions",
              title: "Twin 3 k>=20 regions",
              progress: 0,
              target: 3,
              completed: false,
            },
            {
              id: "q_first_keep",
              title: "Send a Keep request",
              progress: 0,
              target: 1,
              completed: false,
            },
          ],
        });
      }

      const [matches, keepsSent, globalRegionCounts] = await Promise.all([
        prisma.match.findMany({
          where: {
            OR: [{ player_a_id: player.id }, { player_b_id: player.id }],
          },
          select: {
            player_a_id: true,
            player_b_id: true,
            player_a: { select: { region: true } },
            player_b: { select: { region: true } },
          },
          take: 100,
        }),
        prisma.twinKeep.count({ where: { from_player_id: player.id } }),
        prisma.player.groupBy({
          by: ["region"],
          _count: { id: true },
        }),
      ]);

      const eligibleRegions = new Set(
        globalRegionCounts
          .filter((r) => r._count.id >= K_ANON_FLOOR && r.region)
          .map((r) => r.region)
      );

      const regionMap = new Map<string, number>();
      for (const m of matches) {
        const partnerRegion = m.player_a_id === player.id ? m.player_b?.region : m.player_a?.region;
        if (partnerRegion && eligibleRegions.has(partnerRegion)) {
          regionMap.set(partnerRegion, (regionMap.get(partnerRegion) ?? 0) + 1);
        }
      }

      const regions = Array.from(regionMap.entries()).map(([region, count]) => ({
        region,
        count,
      }));

      const playsCount = await prisma.submission.count({
        where: { player_id: player.id },
      });

      return reply.send({
        ok: true,
        regions,
        quests: [
          {
            id: "q_3_drops",
            title: "Play 3 Drops",
            progress: Math.min(playsCount, 3),
            target: 3,
            completed: playsCount >= 3,
          },
          {
            id: "q_3_regions",
            title: "Twin 3 k>=20 regions",
            progress: Math.min(regions.length, 3),
            target: 3,
            completed: regions.length >= 3,
          },
          {
            id: "q_first_keep",
            title: "Send a Keep request",
            progress: Math.min(keepsSent, 1),
            target: 1,
            completed: keepsSent >= 1,
          },
        ],
      });
    }
  );
};
