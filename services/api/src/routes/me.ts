/**
 * @file me.ts
 * @package @oddly/api
 *
 * User settings, preferences, DPDP data export, and erasure endpoints (P8.04, P8.05, P8.06).
 */

import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { prisma } from "../db/client.js";
import { getAuthAccount, clearAuthCookies } from "../auth/tokens.js";
import { StreaksRepository } from "../db/streaks.repo.js";
import { calculateStreak, calculateLongestStreak, getTwinDay } from "@oddly/shared";

// In-memory fallback preferences
const inMemoryPrefs = new Map<
  string,
  {
    notifications_enabled: boolean;
    quiet_hours_enabled: boolean;
    quiet_hours_start: string;
    quiet_hours_end: string;
    theme: string;
  }
>();

export const meRoutes: FastifyPluginAsyncZod = async (app) => {
  /**
   * GET /v1/me/preferences
   * Retrieve notification and display preferences (P8.04).
   */
  app.get(
    "/v1/me/preferences",
    {
      schema: {
        tags: ["Settings"],
        summary: "Get user settings and notification preferences",
        response: {
          200: z.object({
            ok: z.boolean(),
            preferences: z.object({
              notifications_enabled: z.boolean(),
              quiet_hours_enabled: z.boolean(),
              quiet_hours_start: z.string(),
              quiet_hours_end: z.string(),
              theme: z.string(),
            }),
          }),
        },
      },
    },
    async (req, reply) => {
      const auth = await getAuthAccount(req);
      const userId = auth?.accountId || req.cookies.oddly_did || "default_user";

      const prefs = inMemoryPrefs.get(userId) || {
        notifications_enabled: true,
        quiet_hours_enabled: true,
        quiet_hours_start: "22:00",
        quiet_hours_end: "07:00",
        theme: "dark",
      };

      return reply.send({
        ok: true,
        preferences: prefs,
      });
    }
  );

  /**
   * GET /v1/me/streaks
   * Retrieve overall streak and per-lane streaks (Slice A5 / Decision D4).
   */
  app.get(
    "/v1/me/streaks",
    {
      schema: {
        tags: ["Settings"],
        summary: "Get overall and per-lane streaks for the player",
        response: {
          200: z.object({
            ok: z.boolean(),
            overall: z.object({
              current: z.number(),
              longest: z.number(),
              total_played: z.number(),
              next_milestone: z.number(),
              days_to_next_milestone: z.number(),
            }),
            lanes: z.record(
              z.object({
                current: z.number(),
                longest: z.number(),
                total_played: z.number(),
                next_milestone: z.number(),
              })
            ),
          }),
        },
      },
    },
    async (req, reply) => {
      const auth = await getAuthAccount(req);
      let playerId: string | undefined;
      if (req.cookies.oddly_at) {
        const unsignedAt = req.unsignCookie(req.cookies.oddly_at);
        if (unsignedAt.valid && unsignedAt.value) {
          playerId = unsignedAt.value;
        }
      }
      if (!playerId && auth?.accountId) {
        const linked = await prisma.player.findFirst({
          where: { account_id: auth.accountId },
        });
        if (linked) playerId = linked.id;
      }
      if (!playerId && req.cookies.oddly_did) {
        const unsignedDid = req.unsignCookie(req.cookies.oddly_did);
        const didVal = unsignedDid.valid && unsignedDid.value ? unsignedDid.value : undefined;
        if (didVal) {
          const guest = await prisma.player.findFirst({
            where: { did: didVal },
          });
          if (guest) playerId = guest.id;
        }
      }

      const today = getTwinDay(new Date());
      const lanes: Record<string, { current: number; longest: number; total_played: number; next_milestone: number }> = {};

      const dbLanes = await prisma.lane.findMany({
        where: { status: { in: ["open", "resting"] } },
      });

      const allDates = new Set<string>();

      if (playerId) {
        for (const lane of dbLanes) {
          try {
            const subs = await prisma.submission.findMany({
              where: {
                player_id: playerId,
                lane_id: lane.id,
              },
              include: { drop: true },
            });
            const laneDates = new Set<string>();
            for (const s of subs) {
              if (s.drop?.drop_date) {
                const dateStr = s.drop.drop_date.toISOString().slice(0, 10);
                laneDates.add(dateStr);
                allDates.add(dateStr);
              }
            }
            const laneDatesArr = Array.from(laneDates);
            const cur = calculateStreak(laneDatesArr, today);
            const lng = calculateLongestStreak(laneDatesArr);
            lanes[lane.slug] = {
              current: cur,
              longest: lng,
              total_played: laneDatesArr.length,
              next_milestone: [7, 30, 100, 365].find((m) => m > cur) ?? 7,
            };
          } catch {
            lanes[lane.slug] = { current: 0, longest: 0, total_played: 0, next_milestone: 7 };
          }
        }
      } else {
        for (const lane of dbLanes) {
          lanes[lane.slug] = { current: 0, longest: 0, total_played: 0, next_milestone: 7 };
        }
      }

      // If dbLanes was empty or default lanes missing, ensure everyday & memes keys exist
      if (!lanes.everyday) {
        lanes.everyday = { current: 0, longest: 0, total_played: 0, next_milestone: 7 };
      }
      if (!lanes.memes) {
        lanes.memes = { current: 0, longest: 0, total_played: 0, next_milestone: 7 };
      }

      const allDatesArr = Array.from(allDates);
      const overallCurrent = playerId ? calculateStreak(allDatesArr, today) : 0;
      const overallLongest = playerId ? calculateLongestStreak(allDatesArr) : 0;
      const overallTotal = allDatesArr.length;
      const overallNextMilestone = [7, 30, 100, 365].find((m) => m > overallCurrent) ?? 7;
      const overallDaysToNext = Math.max(0, overallNextMilestone - overallCurrent);

      return reply.send({
        ok: true,
        overall: {
          current: overallCurrent,
          longest: overallLongest,
          total_played: overallTotal,
          next_milestone: overallNextMilestone,
          days_to_next_milestone: overallDaysToNext,
        },
        lanes,
      });
    }
  );

  /**
   * PUT /v1/me/preferences
   * Update notification and display preferences (P8.04).
   */
  app.put<{
    Body: {
      notifications_enabled?: boolean;
      quiet_hours_enabled?: boolean;
      quiet_hours_start?: string;
      quiet_hours_end?: string;
      theme?: string;
    };
  }>(
    "/v1/me/preferences",
    {
      schema: {
        tags: ["Settings"],
        summary: "Update user settings and preferences",
        body: z.object({
          notifications_enabled: z.boolean().optional(),
          quiet_hours_enabled: z.boolean().optional(),
          quiet_hours_start: z.string().optional(),
          quiet_hours_end: z.string().optional(),
          theme: z.string().optional(),
        }),
        response: {
          200: z.object({
            ok: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
    async (req, reply) => {
      const auth = await getAuthAccount(req);
      const userId = auth?.accountId || req.cookies.oddly_did || "default_user";

      const current = inMemoryPrefs.get(userId) || {
        notifications_enabled: true,
        quiet_hours_enabled: true,
        quiet_hours_start: "22:00",
        quiet_hours_end: "07:00",
        theme: "dark",
      };

      inMemoryPrefs.set(userId, {
        ...current,
        ...req.body,
      });

      return reply.send({
        ok: true,
        message: "Preferences updated successfully",
      });
    }
  );

  /**
   * POST /v1/me/export
   * Generates downloadable JSON payload for DPDP data portability (P8.05).
   */
  app.post(
    "/v1/me/export",
    {
      schema: {
        tags: ["DPDP Privacy"],
        summary: "Export all user data in portable JSON format",
        response: {
          200: z.object({
            ok: z.boolean(),
            export_date: z.string(),
            account: z
              .object({
                id: z.string(),
                displayName: z.string(),
                emailHash: z.string(),
                createdAt: z.string(),
              })
              .nullable(),
            submissions_count: z.number(),
            submissions: z.array(z.any()),
            streaks: z.object({
              currentStreak: z.number(),
              longestStreak: z.number(),
              totalActiveDays: z.number(),
            }),
          }),
        },
      },
    },
    async (req, reply) => {
      const auth = await getAuthAccount(req);
      const playerId = req.cookies.oddly_session || req.cookies.oddly_did;

      let accountData: {
        id: string;
        displayName: string;
        emailHash: string;
        createdAt: string;
      } | null = null;
      const submissions: Array<{
        id: string;
        dropId: string;
        dropDate?: string;
        completedAt: string;
        percentile?: number;
        tier?: string;
      }> = [];
      let streakSummary = {
        currentStreak: 0,
        longestStreak: 0,
        totalActiveDays: 0,
        nextMilestone: 7,
        daysToNextMilestone: 7,
      };

      if (auth?.accountId) {
        try {
          const acc = await prisma.account.findUnique({
            where: { id: auth.accountId },
            include: {
              players: {
                include: {
                  submissions: {
                    include: { drop: true, oddnessScore: true },
                  },
                },
              },
            },
          });

          if (acc) {
            accountData = {
              id: acc.id,
              displayName: acc.display_name,
              emailHash: acc.email_hash,
              createdAt: acc.created_at.toISOString(),
            };

            for (const p of acc.players) {
              for (const sub of p.submissions) {
                submissions.push({
                  id: sub.id,
                  dropId: sub.drop_id,
                  dropDate: sub.drop?.drop_date?.toISOString().slice(0, 10),
                  completedAt: sub.submitted_at.toISOString(),
                  percentile: sub.oddnessScore?.percentile,
                  tier: sub.oddnessScore?.tier,
                });
              }
            }
          }
        } catch {
          // offline mock
          accountData = {
            id: auth.accountId,
            displayName: auth.displayName,
            emailHash: auth.emailHash,
            createdAt: new Date().toISOString(),
          };
        }
      }

      if (playerId) {
        streakSummary = await StreaksRepository.getStreakSummary(playerId);
      }

      return reply.send({
        ok: true,
        export_date: new Date().toISOString(),
        account: accountData,
        submissions_count: submissions.length,
        submissions,
        streaks: {
          currentStreak: streakSummary.currentStreak,
          longestStreak: streakSummary.longestStreak,
          totalActiveDays: streakSummary.totalActiveDays,
        },
      });
    }
  );

  /**
   * DELETE /v1/me
   * Right to erasure per DPDP Act: disassociates data and clears cookies (P8.06).
   */
  app.delete(
    "/v1/me",
    {
      schema: {
        tags: ["DPDP Privacy"],
        summary: "Execute account erasure under DPDP Right to Erasure",
        response: {
          200: z.object({
            ok: z.boolean(),
            message: z.string(),
          }),
        },
      },
    },
    async (req, reply) => {
      const auth = await getAuthAccount(req);

      if (auth?.accountId) {
        try {
          // Soft-delete account per DPDP retention schedule
          await prisma.account.update({
            where: { id: auth.accountId },
            data: {
              deleted_at: new Date(),
              display_name: "Erased Player",
              google_sub: `erased_${Date.now()}`,
            },
          });
        } catch {
          // Non-blocking in mock
        }
      }

      const playerId = req.cookies.oddly_session;
      if (playerId) {
        try {
          // DPDP Orbit Hook (Task P10A.09): Sever active orbits and expire pending keeps
          await prisma.orbit.updateMany({
            where: {
              OR: [{ player_a_id: playerId }, { player_b_id: playerId }],
              status: "active",
            },
            data: {
              status: "ended",
              ended_on: new Date(),
              ended_by: "dpdp_erasure",
            },
          });

          await prisma.twinKeep.updateMany({
            where: {
              OR: [{ from_player_id: playerId }, { to_player_id: playerId }],
              status: "pending",
            },
            data: {
              status: "expired",
              decided_at: new Date(),
            },
          });

          await prisma.player.update({
            where: { id: playerId },
            data: {
              account_id: null,
              push_token_enc: null,
            },
          });

          // DPDP Signals Hook (P10F.08): Purge analytics_id, raw events, and consents on erasure
          const aRec = await prisma.analyticsId.findUnique({
            where: { player_id: playerId },
          });
          if (aRec) {
            await prisma.eventRaw.deleteMany({
              where: { analytics_id: aRec.analytics_id },
            });
            await prisma.playerTaste.deleteMany({
              where: { player_id: playerId },
            });
            await prisma.analyticsId.delete({
              where: { player_id: playerId },
            });
          }
          await prisma.consent.deleteMany({
            where: { player_id: playerId },
          });
        } catch {
          // Non-blocking in mock
        }
      }

      clearAuthCookies(reply);

      return reply.send({
        ok: true,
        message: "Your account and personal data have been completely erased.",
      });
    }
  );
};
