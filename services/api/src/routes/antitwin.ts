/**
 * @file antitwin.ts
 * @package @oddly/api
 *
 * Anti-Twin ("Your Opposite Today") API Endpoints (Stage F4 / Phase 10D / Tasks P10D.02, P10D.03 / ADR-040).
 * - GET /v1/results/:dropId/anti-twin: Bounded candidate sample scan for lowest similarity partner
 *
 * Invariants:
 * 1. Decoupled asynchronous on-demand computation (bounded sample <= 2,000).
 * 2. Low-pool graceful hide: Pool < 200 players returns honest notice and hides opposite card.
 * 3. Zero-pick privacy invariant: NEVER exposes or returns opposite player's pick choices or vectors.
 * 4. Degradation protection: Hidden at L2+.
 * 5. Recompute after eligibility changes.
 */

import { isDropRevealed } from "../lib/drop-reveal.js";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { AntiTwinRepository } from "../db/antitwin.repo.js";
import { resolveAuthenticatedPlayer } from "../auth/player-auth.js";
import { DegradationManager } from "../resilience/degradation.js";
import { prisma } from "../db/client.js";

const AntiTwinQuestionDetailSchema = z.object({
  question_id: z.string(),
  position: z.number(),
  prompt: z.string(),
  your_answer: z.string(),
});

const AntiTwinResultSchema = z.object({
  ok: z.boolean(),
  drop_id: z.string(),
  drop_date: z.string().optional(),
  pool_insufficient: z.boolean().optional(),
  pool_count: z.number().optional(),
  min_pool_size: z.number().optional(),
  notice: z.string().optional(),
  differed_count: z.number().optional(),
  sample_size: z.number().optional(),
  opposite: z
    .object({
      region: z.string(),
      age_band: z.string(),
    })
    .optional(),
  own_differed_questions: z.array(AntiTwinQuestionDetailSchema).optional(),
  note: z.string().optional(),
  degraded: z.boolean().optional(),
});

export const antiTwinRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    "/v1/results/:dropId/anti-twin",
    {
      schema: {
        description: "Fetch Anti-Twin opposite match for a drop (ADR-040)",
        tags: ["AntiTwin", "Results"],
        params: z.object({
          dropId: z.string(),
        }),
        response: {
          200: AntiTwinResultSchema,
          401: z.object({ ok: z.literal(false), error: z.string() }),
          404: z.object({ ok: z.literal(false), error: z.string() }),
          503: z.object({ ok: z.literal(false), error: z.string(), degraded: z.literal(true) }),
        },
      },
    },
    async (request, reply) => {
      // 1. Degradation check: Anti-Twin is hidden/paused at L2+
      const level = await DegradationManager.getLevel();
      if (level >= 2) {
        return reply.status(503).send({
          ok: false,
          error: "Anti-Twin computation temporarily paused during high load.",
          degraded: true,
        });
      }

      // 2. Resolve player identity
      const player = await resolveAuthenticatedPlayer(request);
      if (!player) {
        return reply.status(401).send({ ok: false, error: "Authentication required" });
      }

      const { dropId } = request.params as { dropId: string };

      const drop = await prisma.drop.findUnique({
        where: { id: dropId },
        select: { closes_at: true, pairing_locked_at: true },
      });
      if (!drop) return reply.code(404).send({ ok: false, error: "Drop not found" });
      if (!isDropRevealed(drop)) return reply.code(409).send({ ok: false, error: "DROP_SEALED" });

      // Read thresholds from app_config (P10V.06 / Rule 39)
      const configMinPool = await prisma.appConfig.findUnique({
        where: { key: "antitwin.min_pool" },
      });
      const configSampleSize = await prisma.appConfig.findUnique({
        where: { key: "antitwin.sample_size" },
      });
      const parsedMinPool = Number(configMinPool?.value);
      const parsedSampleSize = Number(configSampleSize?.value);
      const minPool = Number.isFinite(parsedMinPool) && parsedMinPool > 0 ? parsedMinPool : 200;
      const sampleSize = Number.isFinite(parsedSampleSize) && parsedSampleSize > 0 ? parsedSampleSize : 2000;

      // Always recheck blocks before returning an opposite.
      // Compute or retrieve Anti-Twin
      try {
        const result = await AntiTwinRepository.getOrComputeAntiTwin(
          dropId,
          player.id,
          sampleSize,
          minPool
        );

        return reply.send(result);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Internal error";
        if (message.includes("not found")) {
          return reply.status(404).send({ ok: false, error: message });
        }
        request.log.error({ err }, "[AntiTwin] Computation failed");
        return reply.status(500).send({ ok: false, error: message });
      }
    }
  );
};
