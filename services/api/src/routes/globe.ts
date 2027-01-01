import {centres} from "@oddly/shared/atlas";
/**
 * @file globe.ts
 * @package @oddly/api
 *
 * Twin Globe API (F18, ADR-037, P10B.06, P10B.07).
 * Serves aggregated anonymous regional arcs (k >= 20), active user orbit lines,
 * and live/replay mode state for the Twin Globe SVG visualization.
 */

import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { todayDropDate } from "@oddly/shared";
import { z } from "zod";
import { prisma } from "../db/client.js";
import { redis } from "../lib/redis.js";
import { resolveAuthenticatedPlayer } from "../auth/player-auth.js";

// Regional coordinate centroid mapping for coarse macro-regions
export const REGION_COORDINATES: Record<string, [number, number]> = {
  "Western Europe": [48.8566, 2.3522],
  "Northern Europe": [59.3293, 18.0686],
  "Southern Europe": [41.9028, 12.4964],
  "Eastern Europe": [52.2297, 21.0122],
  "North America": [39.8283, -98.5795],
  "Eastern North America": [40.7128, -74.006],
  "Western North America": [37.7749, -122.4194],
  "South Asia": [20.5937, 78.9629],
  "Northern India": [28.6139, 77.209],
  "Southern India": [12.9716, 77.5946],
  "Western India": [19.076, 72.8777],
  "Eastern India": [22.5726, 88.3639],
  "East Asia": [35.6762, 139.6503],
  "Southeast Asia": [1.3521, 103.8198],
  Oceania: [-33.8688, 151.2093],
  "Middle East": [25.2048, 55.2708],
  "Latin America": [-14.235, -51.9253],
  Africa: [0.0236, 37.9062],
  Global: [20.0, 0.0],
};

export const getCoordsForRegion = (regionName: string): [number, number] => {
  const exact=centres.get(regionName);if(exact)return exact;
  if (REGION_COORDINATES[regionName]) {
    return REGION_COORDINATES[regionName];
  }
  // Try partial prefix match
  for (const [key, coords] of Object.entries(REGION_COORDINATES)) {
    if (regionName.toLowerCase().includes(key.toLowerCase())) {
      return coords;
    }
  }
  const groups: Record<string, string> = {
    "South Asia": "IN PK NP BD LK BT MV AF",
    "East Asia": "CN HK MO KR KP TW JP MN",
    "Southeast Asia": "PH VN ID SG MM KH TH MY BN LA TL",
    "North America": "CA US",
    "Latin America": "MX BR CO AR CL PE BO UY PY VE EC CR DO GT HN PA CU SV NI",
    "Northern Europe": "GB IE DK NO SE FI IS EE LV LT",
    "Western Europe": "FR DE BE NL AT CH LU LI MC",
    "Southern Europe": "ES IT PT GR AL HR SI RS MT BA ME MK SM",
    "Eastern Europe": "PL RO UA CZ SK HU BG BY MD RU",
    "Middle East": "IL SA QA KW SY IQ IR TR AE BH LB JO PS OM YE",
    Oceania: "AU NZ FJ PG WS TO",
    Africa: "ZA NG KE EG MA GH ET TZ UG ZW TN DZ CM SN SD RW AO ZM CI",
  };
  const group = Object.keys(groups).find((k) =>
    groups[k]!.split(" ").includes(regionName.toUpperCase())
  );
  return REGION_COORDINATES[group ?? "Global"]!;
};

const GlobeArcSchema = z.object({
  id: z.string(),
  from_region: z.string(),
  from_coords: z.tuple([z.number(), z.number()]),
  to_region: z.string(),
  to_coords: z.tuple([z.number(), z.number()]),
  count: z.number(),
  kind: z.enum(["twin", "super_twin", "anti_twin"]).optional(),
});

const GlobeResponseSchema = z.object({
  ok: z.literal(true),
  mode: z.enum(["live", "replay"]),
  status_text: z.string(),
  arcs: z.array(GlobeArcSchema),
  user_orbits: z.array(
    z.object({
      orbit_id: z.string(),
      partner_region: z.string(),
      partner_coords: z.tuple([z.number(), z.number()]),
      user_coords: z.tuple([z.number(), z.number()]),
      is_keep: z.boolean().optional(),
    })
  ),
  live_count: z.number(),
  twins_formed_count: z.number().nullable().optional(),
  twins_formed_window: z.enum(["today", "yesterday"]).optional(),
  region_heat: z
    .array(
      z.object({
        region: z.string(),
        coords: z.tuple([z.number(), z.number()]),
        count: z.number(),
      })
    )
    .optional(),
  super_twin_arcs: z.array(GlobeArcSchema).optional(),
  anti_twin_arc: GlobeArcSchema.nullable().optional(),
  twin_reveal: z
    .object({
      alias: z.string(),
      similarity: z.number(),
      twin_region: z.string().nullable(),
      twin_coords: z.tuple([z.number(), z.number()]).nullable(),
      me_coords: z.tuple([z.number(), z.number()]).nullable(),
    })
    .nullable()
    .optional(),
});

export const globeRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    "/v1/globe",
    {
      schema: {
        tags: ["Globe"],
        summary: "Retrieve aggregated macro-region arcs and caller Orbit lines for Twin Globe",
        querystring: z.object({
          lane: z.string().optional(),
        }),
        response: {
          200: GlobeResponseSchema,
        },
      },
    },
    async (request, reply) => {
      // 1. Resolve current user if authenticated
      const player = await resolveAuthenticatedPlayer(request);
      const laneSlug = (
        (request.query as { lane?: string } | undefined)?.lane || "everyday"
      ).toLowerCase();
      const laneRecord = await prisma.lane.findFirst({
        where: { OR: [{ slug: laneSlug }, { id: laneSlug }] },
        select: { id: true, slug: true },
      });

      if (!laneRecord) return reply.code(404).send();
      // 2. Determine today's drop date in UTC/IST
      const now = new Date();
      const dropDateStr = todayDropDate(now);

      // 3. Count submissions today in this lane to determine live vs replay
      const liveCount = await prisma.submission.count({
        where: {
          drop_date: new Date(dropDateStr),
          ...(laneRecord ? { lane_id: laneRecord.id } : {}),
        },
      });

      const sealedToday = await prisma.drop.findFirst({
        where: {
          lane_id: laneRecord.id, drop_date: new Date(dropDateStr),
          closes_at: { lte: now }, pairing_locked_at: { not: null },
        },
        select: { id: true },
      });
      const isLive = !!sealedToday && liveCount >= 50;
      const mode = isLive ? "live" : "replay";
      const statusText = isLive
        ? "Live matches"
        : liveCount > 0
          ? "Today’s picks are sealed. Replaying yesterday’s Twins."
          : "Replay of yesterday's twins";

      // Old worker keys mixed lanes and days. Cache only this lane and Drop.
      const windowDay = isLive ? dropDateStr : todayDropDate(new Date(+now - 86400000));
      const targetWindowDate = new Date(windowDay);
      const cacheKey = "oddly:globe:routes:v3:" + laneRecord.id + ":" + windowDay;
      let cachedArcs: Array<{ from_region: string; to_region: string; count: number }> | null =
        null;
      try {
        if (redis.status === "ready") {
          const raw = await redis.get(cacheKey);
          if (raw) cachedArcs = JSON.parse(raw);
        }
      } catch {}

      const pairCounts = new Map<string, { from: string; to: string; count: number }>();
      if (!cachedArcs) {
        cachedArcs = await prisma.$queryRaw<
          Array<{ from_region: string; to_region: string; count: number }>
        >`
          SELECT least(a.region,b.region) AS from_region,greatest(a.region,b.region) AS to_region,count(*)::int AS count
          FROM matches m JOIN players a ON m.player_a_id=a.id JOIN players b ON m.player_b_id=b.id
          WHERE m.drop_date=${targetWindowDate} AND m.lane_id=${laneRecord.id}
          AND NOT m.is_provisional AND m.is_mutual
          AND EXISTS (SELECT 1 FROM drops d WHERE d.id=m.drop_id AND d.closes_at<=now() AND d.pairing_locked_at IS NOT NULL)
          AND m.is_synthetic IS NOT TRUE AND a.region <> 'UNKNOWN' AND b.region <> 'UNKNOWN'
          GROUP BY 1,2 ORDER BY count DESC,1,2`;
        if (redis.status === "ready")
          await redis.set(cacheKey, JSON.stringify(cachedArcs), "EX", 60).catch(() => {});
      }
      for (const item of cachedArcs) {
        pairCounts.set(item.from_region + ":::" + item.to_region, {
          from: item.from_region,
          to: item.to_region,
          count: item.count,
        });
      }
      // Enforce k >= 20 k-anonymity on all globe arcs (P10B.06, P10B.07, P10V.17)
      // If no arc meets k >= 20, return honest empty arcs array (Rule 36)
      const kAnonymousPairs = Array.from(pairCounts.entries()).filter(([, val]) => val.count >= 20);
      const arcs =
        kAnonymousPairs.length > 0
          ? kAnonymousPairs.map(([key, val], idx) => ({
              id: `arc-${idx}-${key}`,
              from_region: val.from,
              from_coords: getCoordsForRegion(val.from),
              to_region: val.to,
              to_coords: getCoordsForRegion(val.to),
              count: val.count,
              kind: "twin" as const,
            }))
          : [];

      // GL-11 & GL-12: Aggregated twins formed counter & region heat glow (strictly k >= 20)
      const windowMatchCount = cachedArcs.reduce((n, row) => n + row.count, 0);
      const twinsFormedCount = windowMatchCount >= 20 ? windowMatchCount : null;
      const twinsFormedWindow = isLive ? ("today" as const) : ("yesterday" as const);

      const regionCounts = new Map<string, number>();
      for (const [, val] of pairCounts.entries()) {
        regionCounts.set(val.from, (regionCounts.get(val.from) ?? 0) + val.count);
        regionCounts.set(val.to, (regionCounts.get(val.to) ?? 0) + val.count);
      }
      const regionHeat = Array.from(regionCounts.entries())
        .filter(([, count]) => count >= 20)
        .map(([region, count]) => ({
          region,
          coords: getCoordsForRegion(region),
          count,
        }))
        .sort((a, b) => b.count - a.count);

      // 5. Query user's active orbits, Keep lines (GL-13), Super Twin (GL-09), Anti-Twin (GL-10), & Twin Reveal (GL-07)
      const userOrbits: Array<{
        orbit_id: string;
        partner_region: string;
        partner_coords: [number, number];
        user_coords: [number, number];
        is_keep?: boolean;
      }> = [];
      const superTwinArcs: Array<{
        id: string;
        from_region: string;
        from_coords: [number, number];
        to_region: string;
        to_coords: [number, number];
        count: number;
        kind: "super_twin";
      }> = [];
      let antiTwinArc: {
        id: string;
        from_region: string;
        from_coords: [number, number];
        to_region: string;
        to_coords: [number, number];
        count: number;
        kind: "anti_twin";
      } | null = null;
      let twinReveal: {
        alias: string;
        similarity: number;
        twin_region: string | null;
        twin_coords: [number, number] | null;
        me_coords: [number, number] | null;
      } | null = null;

      if (player) {
        const blocks=await prisma.block.findMany({where:{OR:[{blocker_id:player.id},{blocked_id:player.id}]}});
        const hidden=new Set(blocks.map(b=>b.blocker_id===player.id?b.blocked_id:b.blocker_id));
        const activeOrbits = await prisma.orbit.findMany({
          where: {
            status: "active",
            OR: [{ player_a_id: player.id }, { player_b_id: player.id }],
          },
          include: {
            player_a: { select: { id: true, region: true } },
            player_b: { select: { id: true, region: true } },
          },
          take: 3,
        });

        for (const orb of activeOrbits) {
          if(hidden.has(orb.player_a_id)||hidden.has(orb.player_b_id))continue;
          const isA = orb.player_a_id === player.id;
          const userReg = (isA ? orb.player_a.region : orb.player_b.region) || "Global";
          const partnerReg = (isA ? orb.player_b.region : orb.player_a.region) || "Global";

          userOrbits.push({
            orbit_id: orb.id,
            partner_region: partnerReg,
            partner_coords: getCoordsForRegion(partnerReg),
            user_coords: getCoordsForRegion(userReg),
            is_keep: true,
          });
        }

        // GL-09: Super Twin gold arcs (only when both regions satisfy k >= 20)
        const superTwins = await prisma.superTwinResult.findMany({
          where: {
            drop_date: targetWindowDate,
            OR: [{ player_a_id: player.id }, { player_b_id: player.id }],
          },
          take: 3,
        });
        for (const st of superTwins) {
          const partnerId = st.player_a_id === player.id ? st.player_b_id : st.player_a_id;
          if(hidden.has(partnerId))continue;
          const partner = await prisma.player.findUnique({
            where: { id: partnerId },
            select: { region: true },
          });
          const myReg = player.region;
          const partnerReg = partner?.region;
          if (
            myReg &&
            partnerReg &&
            (regionCounts.get(myReg) ?? 0) >= 20 &&
            (regionCounts.get(partnerReg) ?? 0) >= 20
          ) {
            superTwinArcs.push({
              id: `super-${st.id}`,
              from_region: myReg,
              from_coords: getCoordsForRegion(myReg),
              to_region: partnerReg,
              to_coords: getCoordsForRegion(partnerReg),
              count: st.lane_count,
              kind: "super_twin",
            });
          }
        }

        // GL-10: Anti-Twin dotted far-side arc (strictly hidden below 200 players in lane & k < 20)
        if (liveCount >= 200 && laneRecord) {
          const antiTwin = await prisma.antiTwinResult.findFirst({
            where: {
              player_id: player.id,
              lane_id: laneRecord.id,
              drop_date: targetWindowDate,
            },
          });
          if (antiTwin) {
            const oppSub = await prisma.submission.findFirst({
              where: { id: antiTwin.opposite_submission_ref, drop_date: targetWindowDate },
              select: { player_id: true },
            });
            const oppPlayer = oppSub&&!hidden.has(oppSub.player_id)
              ? await prisma.player.findUnique({
                  where: { id: oppSub.player_id },
                  select: { region: true },
                })
              : null;
            const myReg = player.region;
            const oppReg = oppPlayer?.region;
            if (
              myReg &&
              oppReg &&
              (regionCounts.get(myReg) ?? 0) >= 20 &&
              (regionCounts.get(oppReg) ?? 0) >= 20
            ) {
              antiTwinArc = {
                id: `anti-${antiTwin.player_id}-${antiTwin.drop_date.toISOString().slice(0, 10)}`,
                from_region: myReg,
                from_coords: getCoordsForRegion(myReg),
                to_region: oppReg,
                to_coords: getCoordsForRegion(oppReg),
                count: 1,
                kind: "anti_twin",
              };
            }
          }
        }

        // GL-07: Twin Reveal for caller's locked final match (k >= 20 gated)
        const latestMatch = await prisma.match.findFirst({
          where: {
            drop_date: targetWindowDate,
            is_provisional: false,
            is_mutual: true,
            drop: { closes_at: { lte: now }, pairing_locked_at: { not: null } },
            ...(laneRecord ? { lane_id: laneRecord.id } : {}),
            OR: [{ player_a_id: player.id }, { player_b_id: player.id }],
          },
          include: {
            player_a: { select: { id: true, region: true } },
            player_b: { select: { id: true, region: true } },
          },
        });
        if (latestMatch&&!hidden.has(latestMatch.player_a_id)&&!hidden.has(latestMatch.player_b_id)) {
          const isA = latestMatch.player_a_id === player.id;
          const myReg = isA ? latestMatch.player_a.region : latestMatch.player_b.region;
          const twinReg = isA ? latestMatch.player_b.region : latestMatch.player_a.region;
          const twinKAnon = Boolean(twinReg && (regionCounts.get(twinReg) ?? 0) >= 20);
          twinReveal = {
            alias: `Twin-${latestMatch.id.slice(0, 6)}`,
            similarity: latestMatch.similarity_score,
            twin_region: twinKAnon ? twinReg : null,
            twin_coords: twinKAnon && twinReg ? getCoordsForRegion(twinReg) : null,
            me_coords: myReg ? getCoordsForRegion(myReg) : null,
          };
        }
      }

      // Only anonymous globe responses may be shared across viewers.
      reply.header("Vary", "Cookie, Authorization");
      reply.header(
        "Cache-Control",
        player ? "private, no-store" : "public, max-age=30, s-maxage=60, stale-while-revalidate=120"
      );

      return reply.status(200).send({
        ok: true,
        mode,
        status_text: statusText,
        arcs,
        user_orbits: userOrbits,
        live_count: liveCount,
        twins_formed_count: twinsFormedCount,
        twins_formed_window: twinsFormedWindow,
        region_heat: regionHeat,
        super_twin_arcs: superTwinArcs,
        anti_twin_arc: antiTwinArc,
        twin_reveal: twinReveal,
      });
    }
  );
};
