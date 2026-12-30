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
import { resolvePrivatePlayerIds } from "../auth/player-auth.js";
import { StreaksRepository } from "../db/streaks.repo.js";
import { calculateStreak, calculateLongestStreak, todayDropDate } from "@oddly/shared";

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
  app.route({
    method:["GET","POST"],url:"/v1/me/coincidence-language",
    handler:async(req,reply)=>{
      reply.header("Cache-Control","private, no-store");
      const account=(await getAuthAccount(req))?.accountId;
      if(!account)return reply.code(401).send({error:"SIGN_IN_REQUIRED"});
      if(req.method==="POST"){
        const input=z.object({language:z.enum(["en","hi","hinglish"])}).strict().safeParse(req.body);
        if(!input.success)return reply.code(400).send({error:"INVALID_LANGUAGE"});
        const changed=await prisma.$executeRaw`UPDATE accounts SET coincidence_language=${input.data.language} WHERE id=${account} AND deleted_at IS NULL`;
        if(!changed)return reply.code(404).send({error:"ACCOUNT_UNAVAILABLE"});
      }
      const [row]=await prisma.$queryRaw<{coincidence_language:string}[]>`SELECT coincidence_language FROM accounts WHERE id=${account} AND deleted_at IS NULL`;
      return row?{language:row.coincidence_language}:reply.code(404).send({error:"ACCOUNT_UNAVAILABLE"});
    }
  });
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
      reply.header("Cache-Control", "private, no-store");
      const { ids } = await resolvePrivatePlayerIds(req);
      const today = todayDropDate();
      const lanes: Record<string, { current: number; longest: number; total_played: number; next_milestone: number }> = {};
      const [dbLanes, submissions] = await Promise.all([
        prisma.lane.findMany({ where: { status: { in: ["open", "resting"] } }, select: { id: true, slug: true } }),
        ids.length ? prisma.submission.findMany({
          where: { player_id: { in: ids }, is_bot_flagged: false, OR: [{ is_synthetic: false }, { is_synthetic: null }] },
          select: { lane_id: true, drop_date: true },
        }) : [],
      ]);
      const allDates = new Set<string>();
      const datesByLane = new Map<string, Set<string>>();
      for (const sub of submissions) {
        const date = sub.drop_date.toISOString().slice(0, 10);
        allDates.add(date);
        if (!sub.lane_id) continue;
        const dates = datesByLane.get(sub.lane_id) ?? new Set<string>();
        dates.add(date);
        datesByLane.set(sub.lane_id, dates);
      }
      for (const lane of dbLanes) {
        const dates = Array.from(datesByLane.get(lane.id) ?? []);
        const current = calculateStreak(dates, today);
        lanes[lane.slug] = { current, longest: calculateLongestStreak(dates), total_played: dates.length, next_milestone: [7, 30, 100, 365].find((m) => m > current) ?? 7 };
      }

      // If dbLanes was empty or default lanes missing, ensure everyday & memes keys exist
      if (!lanes.everyday) {
        lanes.everyday = { current: 0, longest: 0, total_played: 0, next_milestone: 7 };
      }
      if (!lanes.memes) {
        lanes.memes = { current: 0, longest: 0, total_played: 0, next_milestone: 7 };
      }

      const allDatesArr = Array.from(allDates);
      const overallCurrent = calculateStreak(allDatesArr, today);
      const overallLongest = calculateLongestStreak(allDatesArr);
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
            tickets:z.array(z.any()),
            scrapbook:z.array(z.any()),
            personal_workshop:z.array(z.any()),
            orbit_conversation:z.array(z.any()),
            orbit_chat_preferences:z.array(z.any()),
            coincidence_exposures:z.array(z.any()),
            content_engagement:z.array(z.any()),
            studio_game_attempts:z.array(z.any()),
            paper_game_attempts:z.array(z.any()),
            private_parties:z.array(z.any()),
            duo_feedback:z.array(z.any()),
            game_rankings:z.array(z.any()),
            game_season_stamps:z.array(z.any()),
            coincidence_language:z.string().nullable(),
            chat_sanctions:z.array(z.any()),
            chat_violations:z.array(z.any()),
            friend_comparisons:z.array(z.any()),
            daily_games:z.array(z.any()),
            duo_challenges:z.array(z.any()),
            discovery:z.array(z.any()),
            rhythm:z.array(z.any()),
            streaks: z.object({
              currentStreak: z.number(),
              longestStreak: z.number(),
              totalActiveDays: z.number(),
            }),
            orbit_trials: z.array(z.any()),
            orbit_trial_answers: z.array(z.any()),
            bonus_answers: z.array(z.any()),
            bonus_results: z.array(z.any()),
            collector_badges: z.array(z.any()),
            blocks: z.array(z.any()),
            lane_history_signatures: z.array(z.any()),
            reports: z.array(z.any()),
          }),
          401: z.object({ ok: z.literal(false), error: z.string() }),
        },
      },
    },
    async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      const { account: accountId, ids } = await resolvePrivatePlayerIds(req);
      if (!accountId && !ids.length) {
        return reply.status(401).send({ ok: false, error: "UNAUTHORIZED" });
      }

      const playerIdSet = new Set(ids);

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

      if (accountId) {
        const acc = await prisma.account.findUnique({
          where: { id: accountId },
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
            playerIdSet.add(p.id);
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
      } else if (ids.length) {
        const subs = await prisma.submission.findMany({
          where: { player_id: { in: ids } },
          include: { drop: true, oddnessScore: true },
        });
        for (const sub of subs) {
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

      const playerIds = Array.from(playerIdSet);
      if (playerIds.length > 0) {
        streakSummary = await StreaksRepository.getStreakSummary(playerIds[0]!);
      }

      const [
        orbitTrials,
        orbitTrialAnswers,
        bonusAnswers,
        bonusResults,
        collectorBadges,
        blocks,
        laneHistorySignatures,
        reports,
      ] =
        playerIds.length > 0
          ? await Promise.all([
              prisma.orbitTrial.findMany({ where: { started_by: { in: playerIds } } }),
              prisma.orbitTrialAnswer.findMany({ where: { player_id: { in: playerIds } } }),
              prisma.bonusAnswer.findMany({ where: { player_id: { in: playerIds } } }),
              prisma.bonusResult.findMany({ where: { player_id: { in: playerIds } } }),
              prisma.collectorBadge.findMany({ where: { player_id: { in: playerIds } } }),
              prisma.block.findMany({
                where: {
                  OR: [{ blocker_id: { in: playerIds } }, { blocked_id: { in: playerIds } }],
                },
              }),
              prisma.laneHistorySignature.findMany({
                where: { player_id: { in: playerIds } },
                select: { lane_id: true, days_active: true, updated_at: true },
              }),
              prisma.report.findMany({ where: { reporter_id: { in: playerIds } } }),
            ])
          : [[], [], [], [], [], [], [], []];

      return reply.send({
        ok: true,
        export_date: new Date().toISOString(),
        account: accountData,
        orbit_conversation: accountId ? await prisma.$queryRaw<unknown[]>`SELECT s.id,s.orbit_id,s.message_kind,s.expression_key,s.body,s.created_at,s.read_at FROM orbit_stickers s JOIN players p ON p.id=s.from_player_id WHERE p.account_id=${accountId} ORDER BY s.created_at`:[],
        orbit_chat_preferences: accountId ? await prisma.$queryRaw<unknown[]>`SELECT orbit_id,text_consent,nudge_day,strikes,muted_until,banned FROM orbit_chat_preferences WHERE account_id=${accountId}`:[],
        studio_game_attempts:accountId ? await prisma.$queryRaw<unknown[]>`SELECT project_id,revision_id,role,day::text,result,inputs,started_at,finished_at FROM engine_attempts WHERE account_id=${accountId}`:[],
        paper_game_attempts:accountId ? await prisma.$queryRaw<unknown[]>`SELECT kind,day::text,answers,score,elapsed,finished_at FROM paper_runs WHERE account_id=${accountId}`:[],
        private_parties:accountId ? await prisma.$queryRaw<unknown[]>`SELECT m.room_id,r.kind,m.seat,m.status,m.sharing,r.expires_at FROM party_members m JOIN party_rooms r ON r.id=m.room_id WHERE m.account_id=${accountId} AND r.expires_at>now()`:[],
        duo_feedback:accountId ? await prisma.$queryRaw<unknown[]>`SELECT orbit_id,day,rating FROM duo_feedback WHERE account_id=${accountId}`:[],
        game_rankings:accountId ? await prisma.$queryRaw<unknown[]>`SELECT enabled_at FROM game_ranking_opt_ins WHERE account_id=${accountId}`:[],
        game_season_stamps:accountId ? await prisma.$queryRaw<unknown[]>`SELECT season_start,stamp,earned_at FROM game_season_stamps WHERE account_id=${accountId}`:[],
        content_engagement: await prisma.$queryRaw<unknown[]>`SELECT day::text,surface,content_key,mode,exposed_at,started_at,completed_at,shared_at,replayed_at,duration_band,accuracy_band,feedback FROM content_engagement e JOIN analytics_ids a USING(analytics_id) WHERE a.player_id=ANY(${playerIds}::text[]) ORDER BY day DESC`,
        coincidence_exposures: accountId ? await prisma.$queryRaw<unknown[]>`SELECT q.prompt,q.option_a,q.option_b,e.reserved_at,e.seen_at FROM coincidence_exposures e JOIN coincidence_questions q ON q.id=e.question_id WHERE e.account_id=${accountId}`:[],
        coincidence_language: accountId ? (await prisma.$queryRaw<{coincidence_language:string}[]>`SELECT coincidence_language FROM accounts WHERE id=${accountId}`)[0]?.coincidence_language??null:null,
        chat_sanctions: accountId ? await prisma.$queryRaw<unknown[]>`SELECT strikes,muted_until,banned FROM account_chat_sanctions WHERE account_id=${accountId}`:[],
        chat_violations: accountId ? await prisma.$queryRaw<unknown[]>`SELECT category,created_at FROM account_chat_violations WHERE account_id=${accountId}`:[],
        duo_challenges: accountId ? await prisma.$queryRaw<unknown[]>`SELECT orbit_id,day,round,version,kind,created_at,completed_at,on_time,CASE WHEN account_a=${accountId} THEN input_a ELSE input_b END AS own_input, (result->>'score')::int AS score FROM duo_challenges WHERE account_a=${accountId} OR account_b=${accountId}`:[],
        daily_games: accountId ? await prisma.$queryRaw<unknown[]>`SELECT game,day,version,level_id::text,first_score,best_score,best_input FROM daily_game_records WHERE account_id=${accountId}`:[],
        friend_comparisons: accountId ? await prisma.$queryRaw<unknown[]>`SELECT id,drop_id,drop_date,created_at,expires_at,accepted_at,completed_at,revoked_at,CASE WHEN guest_account=${accountId} THEN guest_answers END AS own_private_picks FROM friend_comparisons WHERE owner_account=${accountId} OR guest_account=${accountId}`:[],
        tickets:accountId ? await prisma.$queryRaw<unknown[]>`SELECT day,route,moves,seeking FROM hidden_tickets WHERE account=${accountId}` : [],
        scrapbook:accountId ? await prisma.$queryRaw<unknown[]>`SELECT submission_id,drop_date::text,stamp,saved_at::text FROM twin_scrapbook WHERE account_id=${accountId}` : [],
        personal_workshop:accountId ? await prisma.$queryRaw<unknown[]>`SELECT kind,scope,data,created_at FROM personal_workshop WHERE account_id=${accountId}` : [],
        discovery:await prisma.discoveryPlay.findMany({where:{player_id:{in:playerIds}}}),
        rhythm:await prisma.submission.findMany({where:{player_id:{in:playerIds}},select:{drop_id:true,rhythm:true}}),
        submissions_count: submissions.length,
        submissions,
        streaks: {
          currentStreak: streakSummary.currentStreak,
          longestStreak: streakSummary.longestStreak,
          totalActiveDays: streakSummary.totalActiveDays,
        },
        orbit_trials: orbitTrials,
        orbit_trial_answers: orbitTrialAnswers,
        bonus_answers: bonusAnswers,
        bonus_results: bonusResults,
        collector_badges: collectorBadges,
        blocks,
        lane_history_signatures: laneHistorySignatures,
        reports,
      });
    }
  );

  /**
   * DELETE /v1/me
   * Right to erasure per DPDP Act: deletes/anonymizes all player-scoped data and clears cookies (P8.06, D1.03).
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
          401: z.object({ ok: z.literal(false), error: z.string() }),
        },
      },
    },
    async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      const { account: accountId, ids } = await resolvePrivatePlayerIds(req);
      if (!accountId && !ids.length) {
        return reply.status(401).send({ ok: false, error: "UNAUTHORIZED" });
      }

      const playerIds = ids;

      if (playerIds.length > 0) {
        // 1. Orbits, Trials, Expressions, Telepathy, Keeps
        const userOrbits = await prisma.orbit.findMany({
          where: { OR: [{ player_a_id: { in: playerIds } }, { player_b_id: { in: playerIds } }] },
          select: { id: true },
        });
        const orbitIds = userOrbits.map((o) => o.id);

        await prisma.orbitTrialAnswer.deleteMany({
          where: { player_id: { in: playerIds } },
        });
        if (orbitIds.length > 0) {
          await prisma.orbitTrial.deleteMany({
            where: { OR: [{ started_by: { in: playerIds } }, { orbit_id: { in: orbitIds } }] },
          });
          await prisma.orbitExpression.deleteMany({
            where: { OR: [{ from_player_id: { in: playerIds } }, { orbit_id: { in: orbitIds } }] },
          });
          await prisma.telepathyGuess.deleteMany({
            where: { OR: [{ guesser_player_id: { in: playerIds } }, { orbit_id: { in: orbitIds } }] },
          });
          await prisma.orbitSubjectSync.deleteMany({
            where: { orbit_id: { in: orbitIds } },
          });
        } else {
          await prisma.orbitTrial.deleteMany({ where: { started_by: { in: playerIds } } });
          await prisma.orbitExpression.deleteMany({ where: { from_player_id: { in: playerIds } } });
          await prisma.telepathyGuess.deleteMany({ where: { guesser_player_id: { in: playerIds } } });
        }

        await prisma.orbit.updateMany({
          where: {
            OR: [{ player_a_id: { in: playerIds } }, { player_b_id: { in: playerIds } }],
            status: "active",
          },
          data: {
            status: "ended",
            ended_on: new Date(),
            ended_by: "dpdp_erasure",
          },
        });
        await prisma.discoveryPlay.deleteMany({where:{player_id:{in:playerIds}}});
        await prisma.twinKeep.deleteMany({
          where: { OR: [{ from_player_id: { in: playerIds } }, { to_player_id: { in: playerIds } }] },
        });

        // 2. Bonus, Badges, Blocks, History Signatures, Reports, Say It
        await prisma.bonusAnswer.deleteMany({ where: { player_id: { in: playerIds } } });
        await prisma.bonusResult.deleteMany({ where: { player_id: { in: playerIds } } });
        await prisma.bonusParticipant.deleteMany({ where: { player_id: { in: playerIds } } });
        await prisma.collectorBadge.deleteMany({ where: { player_id: { in: playerIds } } });
        await prisma.block.deleteMany({
          where: { OR: [{ blocker_id: { in: playerIds } }, { blocked_id: { in: playerIds } }] },
        });
        await prisma.laneHistorySignature.deleteMany({ where: { player_id: { in: playerIds } } });
        await prisma.report.deleteMany({ where: { reporter_id: { in: playerIds } } });
        await prisma.answerText.deleteMany({ where: { player_id: { in: playerIds } } });
        await prisma.textModerationStrike.deleteMany({ where: { player_id: { in: playerIds } } });

        // 3. Core gameplay & analytics
        await prisma.antiTwinResult.deleteMany({ where: { player_id: { in: playerIds } } });
        await prisma.match.deleteMany({
          where: { OR: [{ player_a_id: { in: playerIds } }, { player_b_id: { in: playerIds } }] },
        });
        await prisma.oddnessScore.deleteMany({
          where: { submission: { player_id: { in: playerIds } } },
        });
        await prisma.submission.deleteMany({ where: { player_id: { in: playerIds } } });
        await prisma.superTwinResult.deleteMany({
          where: { OR: [{ player_a_id: { in: playerIds } }, { player_b_id: { in: playerIds } }] },
        });
        await prisma.consent.deleteMany({ where: { player_id: { in: playerIds } } });

        const analyticsRows = await prisma.analyticsId.findMany({
          where: { player_id: { in: playerIds } },
          select: { analytics_id: true },
        });
        const analyticsIds = analyticsRows.map((a) => a.analytics_id);
        if (analyticsIds.length > 0) {
          await prisma.eventRaw.deleteMany({ where: { analytics_id: { in: analyticsIds } } });
        }
        await prisma.playerTaste.deleteMany({ where: { player_id: { in: playerIds } } });
        await prisma.analyticsId.deleteMany({ where: { player_id: { in: playerIds } } });

        await prisma.player.updateMany({
          where: { id: { in: playerIds } },
          data: {
            account_id: null,
            push_token_enc: null,
          },
        });
      }

      if (accountId) {
        await prisma.$executeRaw`DELETE FROM twin_scrapbook WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM hidden_tickets WHERE account=${accountId}`;
        await prisma.account.updateMany({
          where: { id: accountId },
          data: {
            deleted_at: new Date(),
            display_name: "Erased Player",
            google_sub: `erased_${Date.now()}_${accountId.slice(0, 8)}`,
          },
        });
        await prisma.$executeRaw`DELETE FROM personal_workshop WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM orbit_chat_reports WHERE reporter=${accountId} OR subject=${accountId}`;
        await prisma.$executeRaw`DELETE FROM orbit_chat_preferences WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM coincidence_exposures WHERE account_id=${accountId}`;
        await prisma.$executeRaw`UPDATE accounts SET coincidence_language='en' WHERE id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM account_chat_violations WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM account_chat_sanctions WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM orbit_stickers WHERE from_player_id IN (SELECT id FROM players WHERE account_id=${accountId})`;
        await prisma.$executeRaw`DELETE FROM duo_challenges WHERE account_a=${accountId} OR account_b=${accountId}`;
        await prisma.$executeRaw`DELETE FROM daily_game_records WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM daily_game_attempts WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM engine_rooms WHERE account_a=${accountId} OR account_b=${accountId}`;
        await prisma.$executeRaw`DELETE FROM engine_attempts WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM paper_rooms WHERE host=${accountId} OR guest=${accountId}`;
        await prisma.$executeRaw`DELETE FROM paper_runs WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM paper_pair_consent WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM party_rooms WHERE creator=${accountId}`;
        await prisma.$executeRaw`DELETE FROM party_members WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM party_reminders WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM duo_feedback WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM game_ranking_opt_ins WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM game_season_stamps WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM ot_news WHERE recipient=${accountId} AND kind='party_hour'`;
        await prisma.$executeRaw`DELETE FROM daily_game_sharing WHERE account_id=${accountId}`;
        await prisma.$executeRaw`DELETE FROM friend_comparisons WHERE owner_account=${accountId} OR guest_account=${accountId}`;
        await prisma.$executeRaw`DELETE FROM ot_news WHERE (recipient=${accountId} OR peer=${accountId}) AND kind IN ('chat_message','chat_nudge','coincidence_waiting','chat_unlocked','friend_compare_ready','daily_game_ready','duo_half','duo_complete','duo_rematch','duo_rematch_ready')`;
      }

      clearAuthCookies(reply);
      reply.clearCookie("oddly_did", { path: "/" });
      reply.clearCookie("oddly_session", { path: "/" });

      return reply.send({
        ok: true,
        message: "Your account and personal data have been completely erased.",
      });
    }
  );

  /**
   * GET /v1/me/privacy-receipt
   * EF-08: Server-backed list of exactly what is stored about the player.
   */
  app.get(
    "/v1/me/privacy-receipt",
    {
      schema: {
        tags: ["DPDP Privacy"],
        summary: "Server-backed summary of stored player records (EF-08)",
        response: {
          200: z.object({
            ok: z.literal(true),
            items: z.array(
              z.object({
                category: z.string(),
                count: z.number().int(),
                note: z.string(),
              })
            ),
            generated_at: z.string(),
          }),
          401: z.object({ ok: z.literal(false), error: z.string() }),
        },
      },
    },
    async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      const { account: accountId, ids } = await resolvePrivatePlayerIds(req);
      if (!accountId && !ids.length) {
        return reply.status(401).send({ ok: false, error: "UNAUTHORIZED" });
      }

      const playerIds = ids;

      const [submissions, matches, orbits, blocks, reports] = await Promise.all([
        prisma.submission.count({ where: { player_id: { in: playerIds } } }),
        prisma.match.count({
          where: { OR: [{ player_a_id: { in: playerIds } }, { player_b_id: { in: playerIds } }] },
        }),
        prisma.orbit.count({
          where: { OR: [{ player_a_id: { in: playerIds } }, { player_b_id: { in: playerIds } }] },
        }),
        prisma.block.count({ where: { blocker_id: { in: playerIds } } }),
        prisma.report.count({ where: { reporter_id: { in: playerIds } } }),
      ]);
      const [engagement] = await prisma.$queryRaw<{count:number}[]>`SELECT count(*)::int AS count FROM content_engagement e JOIN analytics_ids a USING(analytics_id) WHERE a.player_id=ANY(${playerIds}::text[])`;
      const engineAttempts=accountId?await prisma.$queryRaw<{count:number}[]>`SELECT count(*)::int AS count FROM engine_attempts WHERE account_id=${accountId}`:[];
      const workshop = accountId ? await prisma.$queryRaw<{ count: number }[]>`SELECT count(*)::int AS count FROM personal_workshop WHERE account_id=${accountId}` : [];

      return {
        ok: true as const,
        items: [
          { category: "Account profile", count: accountId ? 1 : 0, note: "Alias & hashed Google ID only" },
          { category: "Daily submissions", count: submissions, note: "Structured picks (no raw PII)" },
          { category: "Twin pairings", count: matches, note: "Pseudonymous twin matches" },
          { category: "Active & past Orbits", count: orbits, note: "Mutual keep connections" },
          { category: "Blocks & reports", count: blocks + reports, note: "Safety preferences" },
          { category: "Optional content analytics", count: engagement?.count ?? 0, note: "Coarse consented game usage, retained for 30 days" },
          { category: "Studio game attempts", count: engineAttempts[0]?.count ?? 0, note: "Private verified game replays" },
          { category: "Personal workshop", count: workshop[0]?.count ?? 0, note: "Private avatar, memories, quests and capsules" },
        ],
        generated_at: new Date().toISOString(),
      };
    }
  );
};
