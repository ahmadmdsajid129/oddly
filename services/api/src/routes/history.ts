/**
 * @file history.ts
 * @package @oddly/api
 *
 * Historical drop gameplay archive endpoint (P8.03).
 * Returns past sealed twins, scores, oddness percentiles, and streak summary.
 */

import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { HistoryRepository } from "../db/history.repo.js";
import { StreaksRepository } from "../db/streaks.repo.js";
import { PlayersRepository } from "../db/players.repo.js";
import { getAuthAccount } from "../auth/tokens.js";
import { DegradationManager } from "../resilience/degradation.js";
import { isReplicaConfigured } from "../db/client.js";

export const historyRoutes: FastifyPluginAsyncZod = async (app) => {
  /**
   * GET /v1/history
   * Retrieve player's historical game drops, scores, and streak stats.
   */
  app.get<{
    Querystring: {
      limit?: string;
      offset?: string;
      lane?: string;
    };
  }>(
    "/v1/history",
    {
      schema: {
        tags: ["History"],
        summary: "Fetch player's past drop history and sealed twins",
        querystring: z.object({
          limit: z.string().optional(),
          offset: z.string().optional(),
          lane: z.string().optional(),
        }),
        response: {
          200: z.object({
            ok: z.boolean(),
            items: z.array(
              z.object({
                submissionId: z.string(),
                dropId: z.string(),
                dropDate: z.string(),
                completedAt: z.string(),
                sharerScore: z.number(),
                sharerTier: z.string(),
                sharerPercentile: z.number(),
                twinCity: z.string(),
                shareCardUrl: z.string().nullable(),
                answersCount: z.number(),
                matchStatus: z.enum(["locked", "closest", "waiting", "unmatched"]).optional(),
                similarity: z.number().nullable().optional(),
                oddnessAvailable: z.boolean().optional(),
                laneSlug: z.string().optional(),
              })
            ),
            total: z.number(),
            streak: z.object({
              current: z.number(),
              longest: z.number(),
              total_played: z.number(),
              next_milestone: z.number(),
            }),
          }),
        },
      },
    },
    async (req, reply) => {
      // Degradation Level L2+: shed low-priority history archive reads (Architecture Sec 8.1 & Table of Endpoints)
      if (await DegradationManager.checkLowPriorityShedding(req, reply)) {
        return;
      }

      reply.header("Cache-Control", "private, no-cache, no-store, must-revalidate");
      reply.header("x-oddly-routed-to", isReplicaConfigured() ? "replica" : "primary");

      // 1. Resolve player ID from signed session or auth cookies
      let playerId: string | undefined;
      const auth = await getAuthAccount(req);
      if (auth?.accountId) {
        const linked = await PlayersRepository.findByAccountId(auth.accountId);
        if (linked) playerId = linked.id;
      }
      if (!playerId && !auth && req.cookies.oddly_at) {
        const unsignedAt = req.unsignCookie(req.cookies.oddly_at);
        if (unsignedAt.valid && unsignedAt.value) {
          playerId = unsignedAt.value;
        }
      }

      if (!playerId && req.cookies.oddly_did) {
        const unsignedDid = req.unsignCookie(req.cookies.oddly_did);
        if (unsignedDid.valid && unsignedDid.value) {
          const guest = await PlayersRepository.findByDid(unsignedDid.value);
          if (guest) playerId = guest.id;
        }
      }

      const limit = Math.max(1, Math.min(Math.trunc(Number(req.query.limit) || 30), 100));
      const offset = Math.max(0, Math.min(Math.trunc(Number(req.query.offset) || 0), 2147483647));

      if (!playerId) {
        return reply.send({
          ok: true,
          items: [],
          total: 0,
          streak: {
            current: 0,
            longest: 0,
            total_played: 0,
            next_milestone: 7,
          },
        });
      }

      // 2. Fetch history and streak stats
      const { items, total, streak } = await HistoryRepository.getPlayerHistory(playerId, {
        limit,
        offset,
        lane: req.query.lane,
      });

      const streakSummary = streak ? null : await StreaksRepository.getStreakSummary(playerId);

      return reply.send({
        ok: true,
        items,
        total,
        streak: streak ?? {
          current: streakSummary!.currentStreak,
          longest: streakSummary!.longestStreak,
          total_played: total,
          next_milestone: streakSummary!.nextMilestone,
        },
      });
    }
  );
};
