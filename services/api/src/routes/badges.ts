/**
 * @file badges.ts
 * @package @oddly/api
 *
 * Creator Recognition Badges API (Stage M5 & M6 / Phase 10I / P10I.04, P10I.07).
 * - GET /v1/badges/mine: Authenticated player's earned creator recognition badges.
 *
 * Invariants:
 * - Zero public leaderboards, zero competitive ranking walls.
 * - Only private, earned individual milestone badges returned.
 */

import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { prisma } from "../db/client.js";
import { resolveAuthenticatedPlayer } from "../auth/player-auth.js";
import { STANDARD_COLLECTOR_BADGES, evaluateSuperTwin, getTwinDay } from "@oddly/shared";

export const badgesRoutes: FastifyPluginAsyncZod = async (app) => {
  /**
   * GET /v1/badges/mine
   * Returns list of earned recognition badges for the authenticated player.
   */
  app.get(
    "/v1/badges/mine",
    {
      schema: {
        tags: ["Recognition", "Badges"],
        summary: "Get earned creator recognition badges for player",
        response: {
          200: z.object({
            ok: z.literal(true),
            badges: z.array(
              z.object({
                id: z.string(),
                awarded_at: z.string(),
                meme_id: z.string().nullable(),
                badge: z.object({
                  id: z.string(),
                  key: z.string(),
                  name_i18n: z.record(z.string()),
                  description_i18n: z.record(z.string()),
                  icon_key: z.string(),
                  status: z.string(),
                }),
              })
            ),
          }),
          401: z.object({
            ok: z.boolean(),
            error: z.string(),
            message: z.string(),
          }),
          404: z.object({
            ok: z.boolean(),
            error: z.string(),
            message: z.string(),
          }),
        },
      },
    },
    async (req, reply) => {
      const flag = await prisma.appConfig.findUnique({ where: { key: "feature.creator_badges" } });
      if (!flag || (flag.value !== "true" && flag.value !== "1")) {
        return reply.status(404).send({
          ok: false,
          error: "FEATURE_DISABLED",
          message: "Creator badges are not available in this release.",
        });
      }

      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({
          ok: false,
          error: "UNAUTHORIZED",
          message: "Authentication required to view your earned badges.",
        });
      }

      const creatorBadges = await prisma.creatorBadge.findMany({
        where: {
          player_id: player.id,
        },
        include: {
          badge: true,
        },
        orderBy: { awarded_at: "desc" },
      });

      return reply.send({
        ok: true,
        badges: creatorBadges.map((cb) => ({
          id: cb.id,
          awarded_at: cb.awarded_at.toISOString(),
          meme_id: cb.meme_id,
          badge: {
            id: cb.badge.id,
            key: cb.badge.key,
            name_i18n: cb.badge.name_i18n as Record<string, string>,
            description_i18n: cb.badge.description_i18n as Record<string, string>,
            icon_key: cb.badge.icon_key,
            status: cb.badge.status,
          },
        })),
      });
    }
  );

  /**
   * GET /v1/me/collector-badges
   * Returns authenticated player's milestone collector badges (P10U.03, product §0.6).
   * Badges are private by default, unranked, and never shown on public leaderboards.
   */
  app.get(
    "/v1/me/collector-badges",
    {
      schema: {
        tags: ["Badges"],
        summary: "Get player collector badges",
        response: {
          200: z.object({
            ok: z.literal(true),
            badges: z.array(
              z.object({
                id: z.string(),
                name: z.string(),
                description: z.string(),
                icon_key: z.string(),
                earned: z.boolean(),
                earned_at: z.string().nullable(),
                is_shared: z.boolean(),
              })
            ),
          }),
          401: z.object({ ok: z.boolean(), error: z.string(), message: z.string() }),
        },
      },
    },
    async (req, reply) => {
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({
          ok: false,
          error: "UNAUTHORIZED",
          message: "Authentication required to view your collector badges.",
        });
      }

      // Query database for stored badges
      const storedBadges = await prisma.collectorBadge.findMany({
        where: { player_id: player.id, revoked_at: null },
      });
      const storedMap = new Map(storedBadges.map((b) => [b.definition_id, b]));

      // Dynamically evaluate conditions if not yet persisted
      const subs = await prisma.submission.findMany({
        where: { player_id: player.id },
        include: { drop: true },
      });

      // Group by drop_date
      const datesToLanes = new Map<string, Set<string>>();
      for (const s of subs) {
        if (s.drop?.drop_date && s.lane_id) {
          const dStr = s.drop.drop_date.toISOString().slice(0, 10);
          const current = datesToLanes.get(dStr) || new Set<string>();
          current.add(s.lane_id);
          datesToLanes.set(dStr, current);
        }
      }

      let dualLaneEarned = false;
      let allLanesEarned = false;
      for (const [, lanesSet] of datesToLanes) {
        if (lanesSet.size >= 2) dualLaneEarned = true;
        if (lanesSet.size >= 3) allLanesEarned = true;
      }

      // Check super twin match: mean similarity >= 0.80 across >= 2 lanes
      const matches = await prisma.match.findMany({
        where: {
          OR: [{ player_a_id: player.id }, { player_b_id: player.id }],
        },
      });

      const partnerDateLanes = new Map<string, Array<{ lane_id: string; score: number }>>();
      for (const m of matches) {
        const partnerId = m.player_a_id === player.id ? m.player_b_id : m.player_a_id;
        const dStr = m.drop_date.toISOString().slice(0, 10);
        const key = `${partnerId}_${dStr}`;
        const existing = partnerDateLanes.get(key) || [];
        existing.push({ lane_id: m.lane_id || "default", score: m.similarity_score });
        partnerDateLanes.set(key, existing);
      }

      let superTwinEarned = false;
      for (const [, laneEntries] of partnerDateLanes) {
        if (laneEntries.length >= 2) {
          const meanSim =
            laneEntries.reduce((acc, curr) => acc + curr.score, 0) / laneEntries.length;
          if (meanSim >= 0.80) {
            superTwinEarned = true;
            break;
          }
        }
      }

      const badges = STANDARD_COLLECTOR_BADGES.map((b) => {
        const stored = storedMap.get(b.id);
        let earned = false;
        let earnedAt: string | null = null;
        let isShared = false;

        if (stored) {
          earned = true;
          earnedAt = stored.awarded_at.toISOString();
          isShared = stored.is_shared;
        } else {
          if (b.id === "collector_tier1" && dualLaneEarned) earned = true;
          if (b.id === "all_lanes" && allLanesEarned) earned = true;
          if (b.id === "super_twin_achieved" && superTwinEarned) earned = true;
          if (earned) earnedAt = new Date().toISOString();
        }

        return {
          id: b.id,
          name: b.name,
          description: b.description,
          icon_key: b.iconKey,
          earned,
          earned_at: earnedAt,
          is_shared: isShared,
        };
      });

      return reply.send({
        ok: true,
        badges,
      });
    }
  );

  /**
   * POST /v1/me/collector-badges/:id/share
   * Opt-in badge sharing: marks badge shared and returns share link (product §0.6).
   */
  app.post<{
    Params: { id: string };
  }>(
    "/v1/me/collector-badges/:id/share",
    {
      schema: {
        tags: ["Badges"],
        summary: "Opt-in share for collector badge",
        params: z.object({ id: z.string() }),
        response: {
          200: z.object({
            ok: z.literal(true),
            badge_id: z.string(),
            is_shared: z.boolean(),
            share_url: z.string(),
          }),
          401: z.object({ ok: z.boolean(), error: z.string(), message: z.string() }),
        },
      },
    },
    async (req, reply) => {
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({
          ok: false,
          error: "UNAUTHORIZED",
          message: "Authentication required to share badge.",
        });
      }

      const { id } = req.params;
      const shareId = `badge_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      // Ensure definition exists
      await prisma.collectorBadgeDefinition.upsert({
        where: { id },
        update: {},
        create: {
          id,
          name: id,
          description: "Milestone collector badge",
          icon_key: "badge-default",
        },
      });

      // Upsert badge record
      await prisma.collectorBadge.upsert({
        where: {
          player_id_definition_id: {
            player_id: player.id,
            definition_id: id,
          },
        },
        update: {
          is_shared: true,
          share_id: shareId,
        },
        create: {
          player_id: player.id,
          definition_id: id,
          is_shared: true,
          share_id: shareId,
        },
      });

      return reply.send({
        ok: true,
        badge_id: id,
        is_shared: true,
        share_url: `/badges/c/${shareId}`,
      });
    }
  );

  /**
   * GET /v1/me/super-twin
   * Evaluates same-day cross-lane Super Twin alignment (Stage L7 / P10V.18).
   */
  app.get<{
    Querystring: { date?: string };
  }>(
    "/v1/me/super-twin",
    {
      schema: {
        tags: ["Badges"],
        summary: "Check Super Twin cross-lane alignment for a date",
        querystring: z.object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        }),
        response: {
          200: z.object({
            ok: z.literal(true),
            date: z.string(),
            is_super_twin: z.boolean(),
            shared_lanes: z.array(z.string()),
            mean_similarity: z.number(),
            partner_alias: z.string().nullable(),
          }),
          401: z.object({ ok: z.boolean(), error: z.string(), message: z.string() }),
        },
      },
    },
    async (req, reply) => {
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({
          ok: false,
          error: "UNAUTHORIZED",
          message: "Authentication required to check Super Twin.",
        });
      }

      const targetDateStr = req.query.date ?? getTwinDay(new Date());
      const targetDate = new Date(`${targetDateStr}T00:00:00.000Z`);

      const [matches, lanes] = await Promise.all([
        prisma.match.findMany({
          where: {
            drop_date: targetDate,
            OR: [{ player_a_id: player.id }, { player_b_id: player.id }],
          },
        }),
        prisma.lane.findMany({ select: { id: true, slug: true } }),
      ]);
      const laneSlugById = new Map(lanes.map((l) => [l.id, l.slug]));

      const byPartner = new Map<string, Array<{ laneId: string; laneSlug: string; similarity: number }>>();
      for (const m of matches) {
        const partnerId = m.player_a_id === player.id ? m.player_b_id : m.player_a_id;
        const arr = byPartner.get(partnerId) ?? [];
        arr.push({
          laneId: m.lane_id ?? "default",
          laneSlug: (m.lane_id ? laneSlugById.get(m.lane_id) : undefined) ?? "everyday",
          similarity: m.similarity_score,
        });
        byPartner.set(partnerId, arr);
      }

      for (const [partnerId, laneScores] of byPartner.entries()) {
        const res = evaluateSuperTwin({
          playerId: player.id,
          candidateId: partnerId,
          dropDate: targetDateStr,
          sharedLaneScores: laneScores,
        });
        if (res.isSuperTwin) {
          return reply.send({
            ok: true,
            date: targetDateStr,
            is_super_twin: true,
            shared_lanes: res.sharedLanes,
            mean_similarity: Number(res.meanSimilarity.toFixed(4)),
            partner_alias: `Super Twin #${partnerId.slice(0, 4).toUpperCase()}`,
          });
        }
      }

      return reply.send({
        ok: true,
        date: targetDateStr,
        is_super_twin: false,
        shared_lanes: [],
        mean_similarity: 0,
        partner_alias: null,
      });
    }
  );

  /**
   * GET /v1/badges/c/:shareId
   * Public shared collector badge endpoint (D1.09 / D8).
   * Shows real rarity percentage when total earned >= 500, otherwise "Early badge".
   */
  app.get<{ Params: { shareId: string } }>(
    "/v1/badges/c/:shareId",
    {
      schema: {
        tags: ["Badges"],
        summary: "Retrieve a publicly shared collector badge by shareId",
        params: z.object({ shareId: z.string() }),
        response: {
          200: z.object({
            ok: z.literal(true),
            share_id: z.string(),
            badge: z.object({
              id: z.string(),
              name: z.string(),
              description: z.string(),
              icon_key: z.string(),
              awarded_at: z.string(),
              rarity_label: z.string(),
              rarity_pct: z.number().nullable(),
            }),
          }),
          404: z.object({ ok: z.literal(false), error: z.string() }),
        },
      },
    },
    async (req, reply) => {
      const { shareId } = req.params;
      const badge = await prisma.collectorBadge.findFirst({
        where: { share_id: shareId, is_shared: true, revoked_at: null },
        include: { definition: true },
      });

      if (!badge) {
        return reply.status(404).send({ ok: false, error: "BADGE_NOT_FOUND" });
      }

      const [earnedCount, totalPlayers] = await Promise.all([
        prisma.collectorBadge.count({
          where: { definition_id: badge.definition_id, revoked_at: null },
        }),
        prisma.player.count(),
      ]);

      const minPop = 500;
      const rarityPct =
        totalPlayers >= minPop && earnedCount >= minPop
          ? Math.max(1, Math.round((earnedCount / totalPlayers) * 100))
          : null;
      const rarityLabel = rarityPct !== null ? `${rarityPct}% of players` : "Early badge";

      return reply.send({
        ok: true,
        share_id: shareId,
        badge: {
          id: badge.definition_id,
          name: badge.definition.name,
          description: badge.definition.description,
          icon_key: badge.definition.icon_key,
          awarded_at: badge.awarded_at.toISOString(),
          rarity_label: rarityLabel,
          rarity_pct: rarityPct,
        },
      });
    }
  );
};

