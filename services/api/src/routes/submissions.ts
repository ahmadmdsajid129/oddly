import { recordContentSignal } from "../services/content-engagement.js";
/**
 * @file submissions.ts
 * @package @oddly/api
 *
 * Core submission engine (POST /v1/submissions).
 * Implements Zod validation, idempotency, anti-bot timing detection,
 * and transactional answer sealing with frequency updates.
 */

import { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { AnswerPayloadSchema, RedisKeys, type ValidatedAnswerPayload } from "@oddly/shared";
import { prisma } from "../db/client.js";
import { SubmissionsRepository } from "../db/submissions.repo.js";
import { DropsRepository } from "../db/drops.repo.js";
import { requireSignedSessionPlayerId } from "./results.js";
import { redis } from "../lib/redis.js";

function sealed(submission_id: string, status: "accepted" | "duplicate") {
  return { ok: true, status, submission_id, match_status: "waiting", oddness: null, match: null } as const;
}

export const submissionsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post<{
    Body: {
      drop_id: string;
      player_id: string;
      request_id: string;
      timing_ms?: number;
      rhythm?:Record<string,number>;
      answers: unknown[];
    };
  }>(
    "/v1/submissions",
    {
      config: {
        rateLimit: {
          max: 30, // 30 requests per minute dedicated limit on submissions (R1.4)
          timeWindow: "1 minute",
        },
      },
      schema: {
        description:
          "Seal five answers for the daily pairing batch",
        tags: ["Submissions"],
        body: z.object({
          drop_id: z.string().uuid(),
          player_id: z.string().uuid(),
          request_id: z.string().min(16).max(64), // Client-generated idempotency key
          rhythm:z.record(z.string().uuid(),z.number().int().min(250).max(30000)).optional(),
          timing_ms: z.number().int().positive().optional(), // Duration spent answering (for bot detection)
          answers: z
            .array(AnswerPayloadSchema)
            .length(5, "Must submit exactly 5 answers"),
        }),
        response: {
          200: z.object({
            ok: z.literal(true),
            status: z.enum(["accepted", "duplicate"]),
            submission_id: z.string(),
            match_status: z.literal("waiting"),
            oddness: z.null(),
            match: z.null(),
          }),
          202: z.object({
            ok: z.literal(true),
            status: z.literal("accepted"),
            mode: z.literal("async"),
            request_id: z.string(),
            message: z.string(),
            submission_id: z.string().optional(),
            oddness: z.null().optional(),
            match: z.null().optional(),
          }),
        },
      },
    },
    async (req, reply) => {
      const { drop_id, player_id, request_id, timing_ms } = req.body;

      const signedPlayerId = requireSignedSessionPlayerId(req, reply);
      if (!signedPlayerId) return;
      if (signedPlayerId !== player_id) return reply.code(403).send({ error: "FORBIDDEN" });

      // Check server 18+ age confirmation (P10V.05 / product §0.1)
      const submittingPlayer = await prisma.player.findUnique({
        where: { id: player_id },
        select: { id: true, age_confirmed_at: true },
      });

      if (!submittingPlayer || !submittingPlayer.age_confirmed_at) {
        reply.status(403).send({
          ok: false,
          error: "AGE_CONFIRMATION_REQUIRED",
          message: "18+ age confirmation is required before submitting answers.",
        });
        return;
      }

      if (!Array.isArray(req.body.answers) || req.body.answers.length !== 5) {
        reply.status(400).send({
          ok: false,
          error: "VALIDATION_ERROR",
          message: "Must submit exactly 5 answers",
        });
        return;
      }

      const answers: ValidatedAnswerPayload[] = req.body.answers.map((a: unknown) =>
        AnswerPayloadSchema.parse(a)
      );

      // 1. Idempotency Lock with Redis NX (R1.4)
      const lockKey = `submission:lock:${request_id}`;
      let lockAcquired = false;
      try {
        const res = await redis.set(lockKey, "1", "EX", 10, "NX");
        lockAcquired = res === "OK";
      } catch {
        // If Redis is offline, continue to database unique constraint
        lockAcquired = true;
      }

      try {
        // Only committed rows count as acknowledgements, even under load.
        const existingRequest = await SubmissionsRepository.findByRequestId(request_id);
        if (existingRequest) {
          if (existingRequest.player_id !== player_id || existingRequest.drop_id !== drop_id)
            return reply.code(409).send({ error: "REQUEST_CONFLICT" });
          return sealed(existingRequest.id, "duplicate");
        }
        if (!lockAcquired) {
          return reply.code(409).send({
            error: "CONCURRENT_REQUEST",
            message: "This submission is still being processed. Please retry shortly.",
          });
        }

        // 2. Verify drop exists and is currently accepting submissions
        const drop = await DropsRepository.getDropById(drop_id);
        if (!drop) {
          reply.status(400).send({
            ok: false,
            error: "DROP_NOT_FOUND",
            message: "The requested drop does not exist.",
          });
          return;
        }

        const requestedIds=new Set(answers.map(a=>a.question_id));
        if(requestedIds.size!==5||!drop.questions.every(q=>requestedIds.has(q.id))||drop.questions.length!==5){
          return reply.code(400).send({error:"DROP_QUESTIONS",message:"Choose each of the five questions in this Drop exactly once."});
        }
        const existingPlayerSub = await SubmissionsRepository.findByPlayerAndDrop(
          player_id, drop_id, drop.drop_date,
        );
        if (existingPlayerSub) return sealed(existingPlayerSub.id, "duplicate");

        // 4. Anti-bot timing anomaly detection (flag if answering all 5 questions took < 3000ms)
        const isBotFlagged = Boolean(timing_ms && timing_ms < 3000);

        const storedAnswers = answers.map(({ question_id, value }) => ({ question_id, value }));
        const rhythm = req.body.rhythm
          ? Object.fromEntries(storedAnswers.flatMap(({ question_id }) => {
              const ms = req.body.rhythm?.[question_id];
              return ms === undefined ? [] : [[question_id, ms]];
            }))
          : undefined;

        const submission = await prisma.$transaction(async (db) => {
          // The final worker waits for admitted submissions before reading the pool.
          const [window] = await db.$queryRaw<{ open: boolean }[]>`
            SELECT status = 'live' AND pairing_locked_at IS NULL
              AND opens_at <= clock_timestamp() AND closes_at > clock_timestamp() AS open
            FROM drops WHERE id = ${drop_id} FOR SHARE
          `;
          if (!window || !window.open) return null;
          const saved = await db.submission.create({
            data: {
              drop_id, player_id, request_id, answers: storedAnswers, rhythm,
              lane_id: drop.lane_id, drop_date: drop.drop_date, is_bot_flagged: isBotFlagged,
            },
          });
          for (const { question_id, value } of [...storedAnswers].sort((a, b) => a.question_id.localeCompare(b.question_id))) {
            const key = Array.isArray(value) ? value.join(",") : String(value);
            await db.answerStat.upsert({
              where: { drop_date_question_id_value: { drop_date: saved.drop_date, question_id, value: key } },
              update: { count: { increment: 1 } },
              create: { drop_id, drop_date: saved.drop_date, question_id, value: key, count: 1, probability: 0 },
            });
          }
          return saved;
        }).catch(async (error: unknown) => {
          if ((error as { code?: string }).code !== "P2002") throw error;
          const existing = await SubmissionsRepository.findByPlayerAndDrop(player_id, drop_id, drop.drop_date);
          if (!existing) throw error;
          return { duplicate: existing };
        });
        if (!submission) {
          return reply.code(400).send({ error: "DROP_CLOSED", message: "This Drop has closed." });
        }
        if ("duplicate" in submission) return sealed(submission.duplicate.id, "duplicate");

        if (!isBotFlagged) await recordContentSignal(req, { surface: "drop", content: drop_id, mode: "daily", stage: "completed" }, player_id);

        // RT-02: Increment per-lane "played today" Redis counter once per committed submission
        try {
          const laneId = submission.lane_id ?? (drop as { lane_id?: string }).lane_id;
          if (laneId) {
            const lane = await prisma.lane.findUnique({
              where: { id: laneId },
              select: { slug: true },
            });
            if (lane?.slug) {
              const counterKey = RedisKeys.counter.lanePlayersToday(lane.slug);
              await redis.incr(counterKey);
              await redis.expire(counterKey, 172800);
            }
          }
        } catch {
          // Non-blocking: nightly reconcile job fixes any Redis counter drift
        }

        return sealed(submission.id, "accepted");
      } finally {
        // Release lock on both success and failure (R1-PATCH Item 4)
        if (lockAcquired) {
          try {
            await redis.del(lockKey);
          } catch {
            // Non-blocking fallback: lock automatically expires by 10s TTL
          }
        }
      }
    }
  );

  /**
   * GET /v1/submissions/status/:requestId
   * Check status of an asynchronous submission (Mode B).
   */
  app.get<{
    Params: { requestId: string };
  }>(
    "/v1/submissions/status/:requestId",
    {
      schema: {
        description: "Check asynchronous submission status for Mode B",
        tags: ["Submissions"],
        params: z.object({
          requestId: z.string().min(16).max(64),
        }),
        response: {
          200: z.object({
            ok: z.literal(true),
            status: z.enum(["pending", "persisted"]),
            request_id: z.string(),
            submission_id: z.string().nullable().optional(),
            oddness: z.null(),
            match: z.null(),
          }),
        },
      },
    },
    async (req, reply) => {
      const { requestId } = req.params;

      const playerId = requireSignedSessionPlayerId(req, reply);
      if (!playerId) return;
      const sub = await prisma.submission.findFirst({
        where: { request_id: requestId, player_id: playerId },
        select: { id: true },
      });
      if (sub) {
        return {
          ok: true,
          status: "persisted",
          request_id: requestId,
          submission_id: sub.id,
          oddness: null,
          match: null,
        };
      }

      return reply.status(404).send({
        ok: false,
        error: "NOT_FOUND",
        message: "Submission request not found.",
      } as any);
    }
  );

  /**
   * GET /v1/admin/submissions/reconciliation
   * Audit Mode B parity between acknowledged Redis requests and stored DB rows.
   */
  app.get<{
    Querystring: { drop_id: string };
  }>(
    "/v1/admin/submissions/reconciliation",
    {
      schema: {
        description: "Audit Mode B submission parity between Redis queue and PostgreSQL",
        tags: ["Submissions", "Admin"],
        querystring: z.object({
          drop_id: z.string().uuid(),
        }),
      },
    },
    async (req, _reply) => {
      const { drop_id } = req.query;

      const acknowledgedKey = `drop:${drop_id}:acknowledged_requests`;
      const persistedKey = `drop:${drop_id}:persisted_requests`;

      let acknowledgedIds: string[] = [];
      let redisPersistedIds = new Set<string>();

      try {
        acknowledgedIds = await redis.smembers(acknowledgedKey);
        const persistedArray = await redis.smembers(persistedKey);
        redisPersistedIds = new Set(persistedArray);
      } catch {
        // Redis error
      }

      // Query database submissions
      const dbSubs = await prisma.submission.findMany({
        where: { drop_id },
        select: { request_id: true },
      });
      for (const s of dbSubs) {
        if (s.request_id) {
          redisPersistedIds.add(s.request_id);
        }
      }

      const missingIds: string[] = [];
      for (const ackId of acknowledgedIds) {
        if (!redisPersistedIds.has(ackId)) {
          missingIds.push(ackId);
        }
      }

      const acknowledgedCount = acknowledgedIds.length;
      const persistedCount = redisPersistedIds.size;
      const parityPercentage =
        acknowledgedCount === 0 ? 100 : Math.min(100, (persistedCount / acknowledgedCount) * 100);

      return {
        ok: true,
        drop_id,
        acknowledged_count: acknowledgedCount,
        persisted_count: persistedCount,
        parity_percentage: parityPercentage,
        missing_count: missingIds.length,
        reconciled: missingIds.length === 0,
      };
    }
  );
};
