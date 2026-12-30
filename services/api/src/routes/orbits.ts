/**
 * @file orbits.ts
 * @package @oddly/api
 *
 * Orbit API Endpoints (Stage F1 / Phase 10A / Tasks P10A.05, P10A.08).
 * - GET /v1/orbits: List active Orbits for the player
 * - GET /v1/orbits/:id: Detail of a specific Orbit and today's expressions
 * - POST /v1/orbits/:id/express: Send a daily tactile expression (The Wave)
 * - POST /v1/orbits/:id/end: Instant unprovoked dissolution
 * - POST /v1/admin/orbits/:id/sever: Admin severance tool with audit reason
 */

import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { OrbitsRepository, APPROVED_EXPRESSIONS } from "../db/orbits.repo.js";
import { resolveAuthenticatedPlayer } from "../auth/player-auth.js";
import { DegradationManager } from "../resilience/degradation.js";
import { sendOrbitNotification } from "../notifications/orbit-push.js";
import { getOrbitConfig } from "../config/orbit.config.js";
import { prisma } from "../db/client.js";
import { accountRestriction } from "../db/chat-safety.js";
import { membership } from "./conversation.js";
import {
  todayDropDate,
  DEFAULT_TRIAL_PROMPTS,
  scoreDuoTrial,
  transitionChatConfirm,
  calculateSyncScore,
} from "@oddly/shared";

export async function getUnlockThresholds() {
  const keys = [
    "unlock.door1_pass_mark",
    "unlock.door1_floor",
    "unlock.door1_cooldown_minutes",
    "unlock.door2_days",
    "unlock.door3_sync_min",
    "unlock.door3_rounds",
  ];
  const rows = await prisma.appConfig.findMany({ where: { key: { in: keys } } });
  const map = new Map(rows.map((r) => [r.key, Number(r.value)]));
  const num = (k: string, fallback: number) => {
    const v = map.get(k);
    return v !== undefined && Number.isFinite(v) ? v : fallback;
  };
  return {
    door1PassMark: num("unlock.door1_pass_mark", 5),
    door1Floor: num("unlock.door1_floor", 3),
    door1CooldownMinutes: num("unlock.door1_cooldown_minutes", 10),
    door2Days: num("unlock.door2_days", 3),
    door3SyncMin: num("unlock.door3_sync_min", 0.6),
    door3Rounds: num("unlock.door3_rounds", 5),
  };
}

export const orbitsRoutes: FastifyPluginAsyncZod = async (app) => {
  /**
   * GET /v1/orbits
   * List all active Orbits for the authenticated player.
   */
  app.get(
    "/v1/orbits",
    {
      schema: {
        tags: ["Orbit"],
        summary: "List active Orbits for the player",
        response: {
          200: z.object({
            ok: z.literal(true),
            max_active:z.number(),
            orbits: z.array(
              z.object({
                orbit_id: z.string(),
                status: z.enum(["active", "ended"]),
                started_on: z.string(),
                co_streak_current: z.number(),
                co_streak_best: z.number(),
                last_co_date: z.string().nullable(),
                lane_slug: z.string().optional(),
                chat_state:z.enum(["closed","pending_confirm","chat_ready"]).optional(),
                partner: z.object({
                  region: z.string(),
                  age_band: z.string(),
                }),
              })
            ),
          }),
          401: z.object({
            ok: z.boolean(),
            error: z.string(),
            message: z.string(),
          }),
        },
      },
    },
    async (req, reply) => {
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({
          ok: false,
          error: "UNAUTHORIZED",
          message: "Authentication required to view Orbits.",
        });
      }

      reply.header("Cache-Control","private, no-store");
      const [orbits,config]=await Promise.all([OrbitsRepository.listActiveOrbitsForPlayer(player.id),getOrbitConfig()]);
      return reply.send({
        ok: true,
        orbits,max_active:config.maxActivePerPlayer,
      });
    }
  );

  /**
   * GET /v1/orbits/:id
   * Get single Orbit detail and today's expressions.
   */
  app.get<{
    Params: { id: string };
  }>(
    "/v1/orbits/:id",
    {
      schema: {
        tags: ["Orbit"],
        summary: "Get Orbit detail and expression status",
        params: z.object({
          id: z.string(),
        }),
        response: {
          200: z.object({
            ok: z.literal(true),
            orbit: z.object({
              id: z.string(),
              status: z.enum(["active", "ended"]),
              started_on: z.string(),
              co_streak_current: z.number(),
              co_streak_best: z.number(),
              partner: z.object({
                region: z.string(),
                age_band: z.string(),
                nickname: z.string(),
              }),
              today_expressions: z.array(
                z.object({
                  id: z.string(),
                  is_from_me: z.boolean(),
                  expression_key: z.string(),
                  created_at: z.string(),
                })
              ),
              can_express_today: z.boolean(),
              chat_state:z.enum(["closed","pending_confirm","chat_ready"]).optional(),
            }),
          }),
          401: z.object({
            ok: z.boolean(),
            error: z.string(),
            message: z.string(),
          }),
          403: z.object({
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
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({
          ok: false,
          error: "UNAUTHORIZED",
          message: "Authentication required to view Orbit.",
        });
      }

      const { id } = req.params;
      const orbit = await OrbitsRepository.getOrbitForPlayer(id, player.id);
      if (!orbit) {
        return reply.status(404).send({
          ok: false,
          error: "ORBIT_NOT_FOUND",
          message: "Orbit not found or access denied.",
        });
      }

      const partner = orbit.player_a_id === player.id ? orbit.player_b : orbit.player_a;
      const todayDate = new Date(todayDropDate());

      const expressions = await OrbitsRepository.getTodayExpressions(orbit.id, todayDate);
      const mySentToday = expressions.some((e) => e.from_player_id === player.id);

      return reply.send({
        ok: true,
        orbit: {
          id: orbit.id,
          status: orbit.status as "active" | "ended",
          started_on: orbit.started_on.toISOString().split("T")[0]!,
          co_streak_current: orbit.co_streak_current,
          co_streak_best: orbit.co_streak_best,
          partner: {
            region: partner?.region || "Unknown",
            age_band: partner?.age_band || "Unknown",
            nickname: `Twin #${partner.id.slice(0, 4).toUpperCase()}`,
          },
          today_expressions: expressions.map((e) => ({
            id: e.id,
            is_from_me: e.from_player_id === player.id,
            expression_key: e.expression_key,
            created_at: e.created_at.toISOString(),
          })),
          chat_state:orbit.chat_state==="chat_ready"?"chat_ready":orbit.chat_state==="pending_confirm"?"pending_confirm":"closed",
          can_express_today: !mySentToday && orbit.status === "active",
        },
      });
    }
  );

  /**
   * GET /v1/orbits/:id/subject-sync
   * Aggregate taste and subject agreement rates per tag (Rule 19).
   * Min 5 shared questions threshold to unlock.
   * Zero raw pick vector exposure.
   */
  app.get<{
    Params: { id: string };
  }>(
    "/v1/orbits/:id/subject-sync",
    {
      schema: {
        tags: ["Orbit"],
        summary: "Get aggregate subject agreement sync rates",
        params: z.object({
          id: z.string(),
        }),
        response: {
          200: z.object({
            ok: z.literal(true),
            orbit_id: z.string(),
            min_shared_threshold: z.number(),
            sync_items: z.array(
              z.object({
                tag_id: z.string(),
                tag_key: z.string(),
                label_i18n: z.record(z.string()),
                category: z.string(),
                status: z.enum(["unlocked", "locked"]),
                shared_questions: z.number(),
                agreement_count: z.number().nullable(),
                agreement_percentage: z.number().nullable(),
                lock_reason: z.string().nullable(),
              })
            ),
          }),
          401: z.object({
            ok: z.boolean(),
            error: z.string(),
            message: z.string(),
          }),
          403: z.object({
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
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({
          ok: false,
          error: "UNAUTHORIZED",
          message: "Authentication required to view Orbit sync.",
        });
      }

      const { id } = req.params;
      const member = player.accountId ? await membership(prisma,id,player.accountId) : null;
      if (!member) {
        return reply.status(404).send({
          ok: false,
          error: "ORBIT_NOT_FOUND",
          message: "Orbit not found or access denied.",
        });
      }

      const orbitConfig = await getOrbitConfig();
      const syncItems = orbitConfig.tasteSyncEnabled ? await OrbitsRepository.getSubjectSyncForOrbit(
        member.orbit.id,
        member.mine.id,
        orbitConfig.tasteSyncMinShared
      ) : [];

      return reply.send({
        ok: true,
        orbit_id: member.orbit.id,
        min_shared_threshold: orbitConfig.tasteSyncMinShared,
        sync_items: syncItems,
      });
    }
  );

  /**
   * POST /v1/orbits/:id/express
   * Send a daily tactile expression (The Wave) in this Orbit.
   */
  app.post<{
    Params: { id: string };
    Body: { expression_key: string };
  }>(
    "/v1/orbits/:id/express",
    {
      schema: {
        tags: ["Orbit"],
        summary: "Send a daily expression (The Wave)",
        params: z.object({
          id: z.string(),
        }),
        body: z.object({
          expression_key: z.enum(APPROVED_EXPRESSIONS),
        }),
        response: {
          201: z.object({
            ok: z.literal(true),
            expression_key: z.string(),
            created_at: z.string(),
            message: z.string(),
          }),
        },
      },
    },
    async (req, reply) => {
      // Degradation check
      if (await DegradationManager.checkLowPriorityShedding(req, reply)) {
        return reply;
      }

      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({
          ok: false,
          error: "UNAUTHORIZED",
          message: "Authentication required to send expressions.",
        });
      }

      const { id } = req.params;
      const { expression_key } = req.body;
      if(player.accountId){
        const restriction=await accountRestriction(prisma,player.accountId);
        if(restriction?.banned||(restriction?.muted_until&&restriction.muted_until>new Date()))return reply.code(403).send({ok:false,error:"CHAT_RESTRICTED",message:"Your account is restricted from sending expressions."});
      }

      const orbit = await OrbitsRepository.getOrbitForPlayer(id, player.id);
      if (!orbit) {
        return reply.status(404).send({
          ok: false,
          error: "ORBIT_NOT_FOUND",
          message: "Orbit not found or access denied.",
        });
      }

      if (orbit.status !== "active") {
        return reply.status(400).send({
          ok: false,
          error: "ORBIT_ENDED",
          message: "Cannot send expressions in an ended Orbit.",
        });
      }

      const todayDate = new Date(todayDropDate());

      try {
        const expression = await OrbitsRepository.addExpression(
          orbit.id,
          player.id,
          todayDate,
          expression_key
        );

        const partnerId = orbit.player_a_id === player.id ? orbit.player_b_id : orbit.player_a_id;
        void sendOrbitNotification({
          playerId: partnerId,
          type: "expression_received",
          orbitId: orbit.id,
        });

        return reply.status(201).send({
          ok: true,
          expression_key: expression.expression_key,
          created_at: expression.created_at.toISOString(),
          message: "Expression sent.",
        });
      } catch (err: unknown) {
        // Unique constraint violation: already expressed today
        const msg = String(err);
        if (msg.includes("Unique constraint") || msg.includes("duplicate key")) {
          return reply.status(409).send({
            ok: false,
            error: "ALREADY_EXPRESSED_TODAY",
            message: "You have already sent an expression in this Orbit today.",
          });
        }
        throw err;
      }
    }
  );

  /**
   * POST /v1/orbits/:id/end
   * Instant unprovoked dissolution.
   * Safety invariant: zero blame attribution, neutral message.
   */
  app.post<{
    Params: { id: string };
  }>(
    "/v1/orbits/:id/end",
    {
      schema: {
        tags: ["Orbit"],
        summary: "End an Orbit instantly (unprovoked dissolution)",
        params: z.object({
          id: z.string(),
        }),
        response: {
          200: z.object({
            ok: z.literal(true),
            status: z.literal("ended"),
            message: z.string(),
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
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({
          ok: false,
          error: "UNAUTHORIZED",
          message: "Authentication required to end Orbit.",
        });
      }

      const { id } = req.params;
      const orbit = await OrbitsRepository.getOrbitForPlayer(id, player.id);
      if (!orbit) {
        return reply.status(404).send({
          ok: false,
          error: "ORBIT_NOT_FOUND",
          message: "Orbit not found or access denied.",
        });
      }

      await OrbitsRepository.endOrbit(orbit.id, player.id);

      return reply.send({
        ok: true,
        status: "ended",
        message: "This orbit has ended.",
      });
    }
  );

  /**
   * POST /v1/admin/orbits/:id/sever
   * Administrative severance tool with mandatory audit reason (Task P10A.08 / Spec Sec 7).
   */
  app.post<{
    Params: { id: string };
    Body: { reason: string };
  }>(
    "/v1/admin/orbits/:id/sever",
    {
      schema: {
        tags: ["Admin", "Orbit"],
        summary: "Administrative severance of an Orbit",
        params: z.object({
          id: z.string(),
        }),
        body: z.object({
          reason: z.string().min(5, "Must provide a clear administrative reason"),
        }),
        response: {
          200: z.object({
            ok: z.literal(true),
            status: z.literal("ended"),
            audit_id: z.string(),
            message: z.string(),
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
      // Check admin authorization
      const authHeader = req.headers.authorization;
      const metricsToken = process.env.METRICS_BEARER_TOKEN;
      const isAuthorized =
        (metricsToken && authHeader === `Bearer ${metricsToken}`) ||
        (process.env.NODE_ENV !== "production" && req.headers["x-admin-key"] === "admin_secret");

      if (!isAuthorized) {
        return reply.status(401).send({
          ok: false,
          error: "UNAUTHORIZED",
          message: "Admin authorization required.",
        });
      }

      const { id } = req.params;
      const { reason } = req.body;

      const orbit = await prisma.orbit.findUnique({ where: { id } });
      if (!orbit) {
        return reply.status(404).send({
          ok: false,
          error: "ORBIT_NOT_FOUND",
          message: "Specified orbit does not exist.",
        });
      }

      await OrbitsRepository.endOrbit(orbit.id, "admin");

      req.log.warn(
        { orbitId: id, adminReason: reason },
        "[Admin Audit] Orbit severed administratively"
      );

      return reply.send({
        ok: true,
        status: "ended",
        audit_id: `audit_sever_${Date.now()}`,
        message: "Orbit successfully severed by administrator.",
      });
    }
  );

  /**
   * GET /v1/orbits/:id/doors
   * Server evaluation of Three Doors and chat unlock state.
   */
  app.get<{
    Params: { id: string };
  }>(
    "/v1/orbits/:id/doors",
    {
      schema: {
        tags: ["Orbit"],
        summary: "Get Three Doors evaluation and chat unlock state",
        params: z.object({ id: z.string() }),
        response: {
          200: z.object({
            ok: z.literal(true),
            orbit_id: z.string(),
            doors: z.object({
              trial: z.object({
                status: z.enum(["idle", "in_progress", "passed", "failed", "cooldown"]),
                attempt_number: z.number(),
                pass_mark: z.number(),
                prompts: z.array(
                  z.object({
                    id: z.string(),
                    prompt_text: z.string(),
                    option_a: z.string(),
                    option_b: z.string(),
                    category: z.string(),
                  })
                ),
                my_answers_count: z.number(),
                partner_answered: z.boolean(),
                passed: z.boolean(),
                cooldown_until: z.string().nullable(),
              }),
              streak: z.object({
                passed: z.boolean(),
                current: z.number(),
                required: z.number(),
              }),
              sync: z.object({
                passed: z.boolean(),
                current: z.number(),
                rounds: z.number(),
                required_score: z.number(),
                required_rounds: z.number(),
              }),
            }),
            is_unlocked: z.boolean(),
            unlocked_by: z.string().nullable(),
            chat_state: z.string(),
            i_have_confirmed: z.boolean(),
            can_chat: z.boolean(),
          }),
          401: z.object({ ok: z.boolean(), error: z.string(), message: z.string() }),
          404: z.object({ ok: z.boolean(), error: z.string(), message: z.string() }),
        },
      },
    },
    async (req, reply) => {
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({
          ok: false,
          error: "UNAUTHORIZED",
          message: "Authentication required to view doors.",
        });
      }

      const { id } = req.params;
      const orbit = await OrbitsRepository.getOrbitForPlayer(id, player.id);
      if (!orbit) {
        return reply.status(404).send({
          ok: false,
          error: "ORBIT_NOT_FOUND",
          message: "Orbit not found or access denied.",
        });
      }

      const partnerId = orbit.player_a_id === player.id ? orbit.player_b_id : orbit.player_a_id;
      const thresholds = await getUnlockThresholds();

      // 1. Evaluate Door 2: Co-Streak (>= unlock.door2_days)
      const streakPassed = orbit.co_streak_current >= thresholds.door2Days;

      // 2. Evaluate Door 3: Sync Score (>= unlock.door3_sync_min over unlock.door3_rounds)
      const allGuesses = await prisma.telepathyGuess.findMany({
        where: { orbit_id: orbit.id, guesser_player_id: player.id },
        select: { hit: true, baseline_p: true },
      });
      const syncSummary = calculateSyncScore(
        allGuesses.map((g) => ({ hit: g.hit, baseline_p: g.baseline_p })),
        thresholds.door3Rounds
      );
      const syncScorePct = Math.round((syncSummary.sync_score ?? 0) * 100);
      const syncPassed =
        syncSummary.total_rounds >= thresholds.door3Rounds &&
        (syncSummary.sync_score ?? 0) >= thresholds.door3SyncMin;

      // 3. Evaluate Door 1: Duo Trial
      const trials = await prisma.orbitTrial.findMany({
        where: { orbit_id: orbit.id },
        orderBy: { attempt_number: "desc" },
        include: { answers: true },
      });

      const failedAttemptsCount = trials.filter((t) => t.status === "completed" && t.passed === false).length;
      const currentPassMark = Math.max(
        thresholds.door1Floor,
        thresholds.door1PassMark - failedAttemptsCount
      );

      const latestTrial = trials[0];
      let trialStatus: "idle" | "in_progress" | "passed" | "failed" | "cooldown" = "idle";
      let trialPassed = false;
      let myAnswersCount = 0;
      let partnerAnswered = false;
      let cooldownUntil: string | null = null;

      if (latestTrial) {
        if (latestTrial.passed === true) {
          trialStatus = "passed";
          trialPassed = true;
        } else if (latestTrial.status === "completed" && latestTrial.passed === false) {
          // Check cooldown from app_config
          const cooldownEnd = new Date(
            latestTrial.started_at.getTime() + thresholds.door1CooldownMinutes * 60 * 1000
          );
          if (new Date() < cooldownEnd) {
            trialStatus = "cooldown";
            cooldownUntil = cooldownEnd.toISOString();
          } else {
            trialStatus = "failed";
          }
        } else if (latestTrial.status === "pending") {
          // Check if 24h window expired
          if (new Date() > latestTrial.window_ends_at) {
            trialStatus = "failed";
          } else {
            trialStatus = "in_progress";
            const myAns = latestTrial.answers.filter((a) => a.player_id === player.id);
            const partnerAns = latestTrial.answers.filter((a) => a.player_id === partnerId);
            myAnswersCount = myAns.length;
            partnerAnswered = partnerAns.length === DEFAULT_TRIAL_PROMPTS.length;
          }
        }
      }

      // Check if unlocked by any door
      const isUnlocked = orbit.unlock_state === "unlocked" || trialPassed || streakPassed || syncPassed;
      let unlockedBy = orbit.unlocked_by;

      if (!unlockedBy && isUnlocked) {
        if (trialPassed) unlockedBy = "trial";
        else if (streakPassed) unlockedBy = "streak";
        else if (syncPassed) unlockedBy = "sync";

        // Update database if state changed
        await prisma.orbit.update({
          where: { id: orbit.id },
          data: {
            unlock_state: "unlocked",
            unlocked_by: unlockedBy,
            unlocked_at: orbit.unlocked_at ?? new Date(),
          },
        });
      }

      const iHaveConfirmed =
        orbit.chat_state === "chat_ready" ||
        (orbit.chat_state === "pending_confirm" && orbit.consent_player_id === player.id);

      return reply.send({
        ok: true,
        orbit_id: orbit.id,
        doors: {
          trial: {
            status: trialStatus,
            attempt_number: latestTrial ? latestTrial.attempt_number : 1,
            pass_mark: latestTrial ? latestTrial.pass_mark : currentPassMark,
            prompts: DEFAULT_TRIAL_PROMPTS as any,
            my_answers_count: myAnswersCount,
            partner_answered: partnerAnswered,
            passed: trialPassed,
            cooldown_until: cooldownUntil,
          },
          streak: {
            passed: streakPassed,
            current: orbit.co_streak_current,
            required: thresholds.door2Days,
          },
          sync: {
            passed: syncPassed,
            current: syncScorePct,
            rounds: syncSummary.total_rounds,
            required_score: Math.round(thresholds.door3SyncMin * 100),
            required_rounds: thresholds.door3Rounds,
          },
        },
        is_unlocked: isUnlocked,
        unlocked_by: unlockedBy,
        chat_state: orbit.chat_state,
        i_have_confirmed: iHaveConfirmed,
        can_chat: orbit.chat_state === "chat_ready",
      });
    }
  );

  /**
   * POST /v1/orbits/:id/doors/trial/start
   * Start a new Duo Trial attempt (Door 1).
   */
  app.post<{
    Params: { id: string };
  }>(
    "/v1/orbits/:id/doors/trial/start",
    {
      schema: {
        tags: ["Orbit"],
        summary: "Start a Duo Trial attempt",
        params: z.object({ id: z.string() }),
        response: {
          200: z.object({
            ok: z.literal(true),
            trial_id: z.string(),
            attempt_number: z.number(),
            pass_mark: z.number(),
            window_ends_at: z.string(),
            prompts: z.array(
              z.object({
                id: z.string(),
                prompt_text: z.string(),
                option_a: z.string(),
                option_b: z.string(),
                category: z.string(),
              })
            ),
          }),
          400: z.object({ ok: z.boolean(), error: z.string(), message: z.string() }),
          401: z.object({ ok: z.boolean(), error: z.string(), message: z.string() }),
          404: z.object({ ok: z.boolean(), error: z.string(), message: z.string() }),
        },
      },
    },
    async (req, reply) => {
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({
          ok: false,
          error: "UNAUTHORIZED",
          message: "Authentication required to start Duo Trial.",
        });
      }

      const { id } = req.params;
      const orbit = await OrbitsRepository.getOrbitForPlayer(id, player.id);
      if (!orbit || orbit.status !== "active") {
        return reply.status(404).send({
          ok: false,
          error: "ORBIT_NOT_FOUND",
          message: "Active orbit not found.",
        });
      }

      // Check existing trials
      const trials = await prisma.orbitTrial.findMany({
        where: { orbit_id: orbit.id },
        orderBy: { attempt_number: "desc" },
      });

      const thresholds = await getUnlockThresholds();
      const failedCount = trials.filter((t) => t.status === "completed" && t.passed === false).length;
      const passMark = Math.max(
        thresholds.door1Floor,
        thresholds.door1PassMark - failedCount
      );

      const latest = trials[0];
      if (latest) {
        if (latest.passed) {
          return reply.status(400).send({
            ok: false,
            error: "TRIAL_ALREADY_PASSED",
            message: "Duo Trial is already passed.",
          });
        }
        if (latest.status === "pending" && new Date() < latest.window_ends_at) {
          return reply.send({
            ok: true,
            trial_id: latest.id,
            attempt_number: latest.attempt_number,
            pass_mark: latest.pass_mark,
            window_ends_at: latest.window_ends_at.toISOString(),
            prompts: DEFAULT_TRIAL_PROMPTS as any,
          });
        }
        // If previous failed, check cooldown from app_config
        const cooldownEnd = new Date(
          latest.started_at.getTime() + thresholds.door1CooldownMinutes * 60 * 1000
        );
        if (new Date() < cooldownEnd) {
          return reply.status(400).send({
            ok: false,
            error: "COOLDOWN_ACTIVE",
            message: `Trial cooldown active until ${cooldownEnd.toISOString()}`,
          });
        }
      }

      const nextAttempt = latest ? latest.attempt_number + 1 : 1;
      const windowEndsAt = new Date(Date.now() + 24 * 3600 * 1000);

      const trial = await prisma.orbitTrial.create({
        data: {
          orbit_id: orbit.id,
          attempt_number: nextAttempt,
          started_by: player.id,
          window_ends_at: windowEndsAt,
          status: "pending",
          pass_mark: passMark,
        },
      });

      return reply.send({
        ok: true,
        trial_id: trial.id,
        attempt_number: trial.attempt_number,
        pass_mark: trial.pass_mark,
        window_ends_at: trial.window_ends_at.toISOString(),
        prompts: DEFAULT_TRIAL_PROMPTS as any,
      });
    }
  );

  /**
   * POST /v1/orbits/:id/doors/trial/answers
   * Submit Duo Trial answers for scoring on the server.
   */
  app.post<{
    Params: { id: string };
    Body: {
      trial_id?: string;
      answers: Array<{ prompt_id: string; choice: string }>;
    };
  }>(
    "/v1/orbits/:id/doors/trial/answers",
    {
      schema: {
        tags: ["Orbit"],
        summary: "Submit answers for Duo Trial",
        params: z.object({ id: z.string() }),
        body: z.object({
          trial_id: z.string().optional(),
          answers: z.array(
            z.object({
              prompt_id: z.string(),
              choice: z.string(),
            })
          ),
        }),
        response: {
          200: z.object({
            ok: z.literal(true),
            trial_id: z.string(),
            answers_saved: z.number(),
            both_completed: z.boolean(),
            passed: z.boolean().nullable(),
            matches: z.number().nullable(),
            pass_mark: z.number(),
            is_unlocked: z.boolean(),
          }),
          400: z.object({ ok: z.boolean(), error: z.string(), message: z.string() }),
          401: z.object({ ok: z.boolean(), error: z.string(), message: z.string() }),
          404: z.object({ ok: z.boolean(), error: z.string(), message: z.string() }),
        },
      },
    },
    async (req, reply) => {
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({
          ok: false,
          error: "UNAUTHORIZED",
          message: "Authentication required to submit answers.",
        });
      }

      const { id } = req.params;
      const orbit = await OrbitsRepository.getOrbitForPlayer(id, player.id);
      if (!orbit || orbit.status !== "active") {
        return reply.status(404).send({
          ok: false,
          error: "ORBIT_NOT_FOUND",
          message: "Active orbit not found.",
        });
      }

      const partnerId = orbit.player_a_id === player.id ? orbit.player_b_id : orbit.player_a_id;

      let trial = req.body.trial_id
        ? await prisma.orbitTrial.findUnique({
            where: { id: req.body.trial_id },
            include: { answers: true },
          })
        : await prisma.orbitTrial.findFirst({
            where: { orbit_id: orbit.id, status: "pending" },
            orderBy: { attempt_number: "desc" },
            include: { answers: true },
          });

      if (!trial || trial.orbit_id !== orbit.id) {
        return reply.status(404).send({
          ok: false,
          error: "TRIAL_NOT_FOUND",
          message: "Active Duo Trial not found. Start one first.",
        });
      }

      if (new Date() > trial.window_ends_at) {
        await prisma.orbitTrial.update({
          where: { id: trial.id },
          data: { status: "expired" },
        });
        return reply.status(400).send({
          ok: false,
          error: "TRIAL_EXPIRED",
          message: "Trial 24h window has expired.",
        });
      }

      const prompts = new Map(req.body.answers.map(a => [a.prompt_id, a.choice]));
      if (trial.status !== "pending" || req.body.answers.length !== DEFAULT_TRIAL_PROMPTS.length ||
        !DEFAULT_TRIAL_PROMPTS.every(p => [p.option_a, p.option_b].includes(prompts.get(p.id) ?? ""))) {
        return reply.status(400).send({ok:false,error:"INVALID_TRIAL",message:"Choose one option for each active prompt."});
      }
      for (const ans of req.body.answers) {
        await prisma.orbitTrialAnswer.upsert({
          where: {
            trial_id_player_id_prompt_id: {
              trial_id: trial.id,
              player_id: player.id,
              prompt_id: ans.prompt_id,
            },
          },
          update: {},
          create: {
            trial_id: trial.id,
            player_id: player.id,
            prompt_id: ans.prompt_id,
            choice: ans.choice,
          },
        });
      }

      const allAnswers = await prisma.orbitTrialAnswer.findMany({
        where: { trial_id: trial.id },
      });

      const myAnswers = allAnswers.filter((a) => a.player_id === player.id);
      const partnerAnswers = allAnswers.filter((a) => a.player_id === partnerId);

      const bothCompleted =
        myAnswers.length === DEFAULT_TRIAL_PROMPTS.length &&
        partnerAnswers.length === DEFAULT_TRIAL_PROMPTS.length;

      let passed: boolean | null = null;
      let matches: number | null = null;
      let isUnlocked = orbit.unlock_state === "unlocked";

      if (bothCompleted) {
        // Scored on the server (Rule 39 / product §0.5)
        const scoreResult = scoreDuoTrial(
          myAnswers.map((a) => ({ prompt_id: a.prompt_id, choice: a.choice })),
          partnerAnswers.map((a) => ({ prompt_id: a.prompt_id, choice: a.choice })),
          trial.pass_mark
        );

        passed = scoreResult.passed;
        matches = scoreResult.matches;

        await prisma.orbitTrial.update({
          where: { id: trial.id },
          data: {
            status: "completed",
            passed,
            score: matches,
          },
        });

        if (passed) {
          isUnlocked = true;
          await prisma.orbit.update({
            where: { id: orbit.id },
            data: {
              unlock_state: "unlocked",
              unlocked_by: "trial",
              unlocked_at: new Date(),
            },
          });
        }
      }

      return reply.send({
        ok: true,
        trial_id: trial.id,
        answers_saved: req.body.answers.length,
        both_completed: bothCompleted,
        passed,
        matches,
        pass_mark: trial.pass_mark,
        is_unlocked: isUnlocked,
      });
    }
  );

  /**
   * POST /v1/orbits/:id/doors/confirm
   * Both-confirm transition to chat_ready (terminal state).
   */
  app.post<{
    Params: { id: string };
  }>(
    "/v1/orbits/:id/doors/confirm",
    {
      schema: {
        tags: ["Orbit"],
        summary: "Confirm desire to start chatting",
        params: z.object({ id: z.string() }),
        response: {
          200: z.object({
            ok: z.literal(true),
            chat_state: z.string(),
            is_ready: z.boolean(),
            already_confirmed: z.boolean().optional(),
          }),
          400: z.object({ ok: z.boolean(), error: z.string(), message: z.string() }),
          401: z.object({ ok: z.boolean(), error: z.string(), message: z.string() }),
          404: z.object({ ok: z.boolean(), error: z.string(), message: z.string() }),
        },
      },
    },
    async (req, reply) => {
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({
          ok: false,
          error: "UNAUTHORIZED",
          message: "Authentication required to confirm chat.",
        });
      }

      const { id } = req.params;
      const orbit = await OrbitsRepository.getOrbitForPlayer(id, player.id);
      if (!orbit || orbit.status !== "active") {
        return reply.status(404).send({
          ok: false,
          error: "ORBIT_NOT_FOUND",
          message: "Active orbit not found.",
        });
      }

      let unlockState = orbit.unlock_state;
      if (unlockState !== "unlocked") {
        const thresholds = await getUnlockThresholds();
        if (orbit.co_streak_current >= thresholds.door2Days) {
          unlockState = "unlocked";
          await prisma.orbit.update({
            where: { id: orbit.id },
            data: { unlock_state: "unlocked", unlocked_by: "streak", unlocked_at: new Date() },
          });
        } else {
          const allGuesses = await prisma.telepathyGuess.findMany({
            where: { orbit_id: orbit.id, guesser_player_id: player.id },
            select: { hit: true, baseline_p: true },
          });
          const syncSummary = calculateSyncScore(
            allGuesses.map((g) => ({ hit: g.hit, baseline_p: g.baseline_p })),
            thresholds.door3Rounds
          );
          if (syncSummary.total_rounds >= thresholds.door3Rounds && (syncSummary.sync_score ?? 0) >= thresholds.door3SyncMin) {
            unlockState = "unlocked";
            await prisma.orbit.update({
              where: { id: orbit.id },
              data: { unlock_state: "unlocked", unlocked_by: "sync", unlocked_at: new Date() },
            });
          }
        }
      }

      const result = transitionChatConfirm({
        currentChatState: orbit.chat_state,
        callerPlayerId: player.id,
        consentPlayerId: orbit.consent_player_id,
        unlockState,
      });

      if (!result.ok) {
        return reply.status(400).send({
          ok: false,
          error: result.error || "DOORS_LOCKED",
          message: "Cannot confirm chat until at least one of the Three Doors is passed.",
        });
      }

      await prisma.orbit.update({
        where: { id: orbit.id },
        data: {
          chat_state: result.nextChatState,
          consent_player_id: result.consentPlayerId,
          consent_at: new Date(),
        },
      });

      return reply.send({
        ok: true,
        chat_state: result.nextChatState,
        is_ready: result.isReady,
        already_confirmed: result.alreadyConfirmed,
      });
    }
  );
};
