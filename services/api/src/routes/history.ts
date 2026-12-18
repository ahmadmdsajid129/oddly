/**
 * @file history.ts
 * @package @oddly/api
 *
 * Historical drop gameplay archive endpoint (P8.03).
 * Returns past sealed twins, scores, oddness percentiles, and streak summary.
 */

import type { FastifyRequest } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { HistoryRepository } from "../db/history.repo.js";
import { StreaksRepository } from "../db/streaks.repo.js";
import { PlayersRepository } from "../db/players.repo.js";
import { getAuthAccount } from "../auth/tokens.js";
import { DegradationManager } from "../resilience/degradation.js";
import {
  journalOverview,
  scrapbookStamps,
  saveScrapbook,
  answerJournal,
} from "../db/journal.repo.js";
import { todayDropDate } from "@oddly/shared";
import { prisma } from "../db/client.js";
import { isReplicaConfigured } from "../db/client.js";

const dateSchema = z
  .string()
  .regex(/^(19|20)\d{2}-\d{2}-\d{2}$/)
  .refine((v) => {
    const d = new Date(v);
    return Number.isFinite(+d) && d.toISOString().slice(0, 10) === v;
  });
const monthSchema = z.string().regex(/^(19|20)\d{2}-(0[1-9]|1[0-2])$/);
async function journalIdentity(req: FastifyRequest) {
  const auth = await getAuthAccount(req);
  if (auth) {
    const active = await prisma.account.findFirst({
      where: { id: auth.accountId, deleted_at: null },
      select: { id: true },
    });
    if (!active) return { account: null, ids: [] as string[] };
    const players = await prisma.player.findMany({
      where: { account_id: active.id },
      select: { id: true },
    });
    return { account: active.id, ids: players.map((p) => p.id) };
  }
  let playerId: string | undefined;
  if (req.cookies.oddly_at) {
    const p = req.unsignCookie(req.cookies.oddly_at);
    if (p.valid && p.value) playerId = p.value;
  }
  if (!playerId && req.cookies.oddly_did) {
    const p = req.unsignCookie(req.cookies.oddly_did);
    if (p.valid && p.value) {
      playerId = (await PlayersRepository.findByDid(p.value))?.id;
    }
  }
  return { account: null, ids: playerId ? [playerId] : [] };
}
export const historyRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get<{ Querystring: { month?: string } }>(
    "/v1/history/journal",
    { schema: { querystring: z.object({ month: monthSchema.optional() }) } },
    async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      if (await DegradationManager.checkLowPriorityShedding(req, reply)) return;
      const who = await journalIdentity(req);
      return {
        ...(await journalOverview(
          who.ids,
          who.account,
          req.query.month ?? todayDropDate().slice(0, 7)
        )),
        signed: !!who.account,
      };
    }
  );
  app.get<{ Querystring: { month?: string } }>(
    "/v1/history/answers",
    { schema: { querystring: z.object({ month: monthSchema.optional() }) } },
    async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      if (await DegradationManager.checkLowPriorityShedding(req, reply)) return;
      const who = await journalIdentity(req);
      return answerJournal(who.ids, req.query.month ?? todayDropDate().slice(0, 7));
    }
  );
  app.put<{
    Body: { submission: string; date: string; stamp: (typeof scrapbookStamps)[number] | null };
  }>(
    "/v1/history/scrapbook",
    {
      schema: {
        body: z.object({
          submission: z.string().uuid(),
          date: dateSchema,
          stamp: z.enum(scrapbookStamps).nullable(),
        }),
      },
    },
    async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      const who = await journalIdentity(req);
      if (!who.account) return reply.code(401).send({ error: "SIGN_IN_REQUIRED" });
      const { submission, date, stamp } = req.body;
      if (!(await saveScrapbook(who.account, who.ids, submission, date, stamp)))
        return reply.code(404).send({ error: "TWIN_UNAVAILABLE" });
      return { ok: true };
    }
  );
  /**
   * GET /v1/history
   * Retrieve player's historical game drops, scores, and streak stats.
   */
  app.get<{
    Querystring: {
      limit?: string;
      offset?: string;
      lane?: string;
      date?: string;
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
          date: dateSchema.optional(),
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
        date: req.query.date,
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
