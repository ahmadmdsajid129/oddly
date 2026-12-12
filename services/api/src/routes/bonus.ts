/**
 * @file bonus.ts
 * @package @oddly/api
 *
 * Bonus Rounds API (Stage L9 / Slice B1 / Tasks P10T.04, P10V.18).
 * Additive tie-breaker competition for tied player groups.
 * Invariants:
 * 1. Additive Result Invariant: Locked daily twins are NEVER altered or overwritten.
 * 2. Eligibility: Offered only when tie group size >= min_tie_size (default 3) and feature flag is enabled.
 * 3. 3-question additive challenge among tied participants.
 */

import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { prisma } from "../db/client.js";
import { resolveAuthenticatedPlayer } from "../auth/player-auth.js";
import { shouldOfferBonusRound, evaluateBonusRound, type BonusParticipantAnswer } from "@oddly/shared";

const DEFAULT_BONUS_QUESTIONS = [
  {
    id: "bonus-q1",
    prompt: "A sudden rainstorm starts outside while you are cozy inside:",
    option_a: "Open the window to listen and smell the wet earth",
    option_b: "Pull the curtains shut and put on headphones",
  },
  {
    id: "bonus-q2",
    prompt: "You find an unmarked wooden door in a familiar building:",
    option_a: "Turn the handle and peek inside immediately",
    option_b: "Ignore it and keep walking on your path",
  },
  {
    id: "bonus-q3",
    prompt: "Midnight snack preference:",
    option_a: "Something crunchy and salty",
    option_b: "Something sweet and warm",
  },
];

export const bonusRoutes: FastifyPluginAsyncZod = async (app) => {
  /**
   * GET /v1/bonus/:dropId
   * Check eligibility and retrieve active bonus round for the drop.
   */
  app.get<{
    Params: { dropId: string };
  }>(
    "/v1/bonus/:dropId",
    {
      schema: {
        tags: ["Bonus"],
        summary: "Check eligibility and retrieve active bonus round",
        params: z.object({ dropId: z.string() }),
        response: {
          200: z.object({
            ok: z.literal(true),
            available: z.boolean(),
            reason: z.string().optional(),
            round_id: z.string().optional(),
            questions: z
              .array(
                z.object({
                  id: z.string(),
                  prompt: z.string(),
                  option_a: z.string(),
                  option_b: z.string(),
                })
              )
              .optional(),
            has_submitted: z.boolean().optional(),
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
          message: "Authentication required to access bonus round.",
        });
      }

      const { dropId } = req.params;

      // Check feature flag from config table
      const flagConfig = await prisma.appConfig.findUnique({
        where: { key: "feature.bonus_rounds" },
      });
      const flagEnabled = flagConfig ? flagConfig.value === "true" || flagConfig.value === "1" : false;

      // Find player's match for this drop
      const match = await prisma.match.findFirst({
        where: {
          drop_id: dropId,
          OR: [{ player_a_id: player.id }, { player_b_id: player.id }],
        },
      });

      const tieGroupSize = match?.tie_group_size ?? 1;
      const qualifies = shouldOfferBonusRound({ tieGroupSize, flagEnabled, minTieSize: 3 });

      if (!qualifies) {
        return reply.send({
          ok: true,
          available: false,
          reason: !flagEnabled ? "FEATURE_DISABLED" : "NOT_TIED",
        });
      }

      const tieGroupHash = match?.tie_break_reason || `tie_${dropId}_${match?.lane_id || "default"}`;

      // Get or create BonusRound
      let round = await prisma.bonusRound.findFirst({
        where: {
          drop_id: dropId,
          tie_group_hash: tieGroupHash,
          status: "open",
        },
      });

      if (!round) {
        round = await prisma.bonusRound.create({
          data: {
            drop_id: dropId,
            lane_id: match?.lane_id || "00000000-0000-0000-0000-000000000001",
            tie_group_hash: tieGroupHash,
            question_ids: DEFAULT_BONUS_QUESTIONS.map((q) => q.id),
            status: "open",
            closes_at: new Date(Date.now() + 24 * 3600 * 1000),
          },
        });
      }

      // Check if player has already submitted answers
      const existingAnswer = await prisma.bonusAnswer.findUnique({
        where: {
          round_id_player_id: {
            round_id: round.id,
            player_id: player.id,
          },
        },
      });

      return reply.send({
        ok: true,
        available: true,
        round_id: round.id,
        questions: DEFAULT_BONUS_QUESTIONS,
        has_submitted: Boolean(existingAnswer),
      });
    }
  );

  /**
   * POST /v1/bonus/:roundId/answers
   * Submit answers to 3 bonus round questions.
   */
  app.post<{
    Params: { roundId: string };
    Body: {
      answers: Record<string, string>;
    };
  }>(
    "/v1/bonus/:roundId/answers",
    {
      schema: {
        tags: ["Bonus"],
        summary: "Submit answers for bonus round",
        params: z.object({ roundId: z.string() }),
        body: z.object({
          answers: z.record(z.string()),
        }),
        response: {
          200: z.object({
            ok: z.literal(true),
            saved: z.number(),
            message: z.string(),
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
          message: "Authentication required to submit bonus answers.",
        });
      }

      const { roundId } = req.params;
      const round = await prisma.bonusRound.findUnique({
        where: { id: roundId },
      });

      if (!round || round.status !== "open") {
        return reply.status(404).send({
          ok: false,
          error: "ROUND_NOT_OPEN",
          message: "Bonus round is not open or not found.",
        });
      }

      await prisma.bonusAnswer.upsert({
        where: {
          round_id_player_id: {
            round_id: round.id,
            player_id: player.id,
          },
        },
        update: {
          answers: req.body.answers,
          submitted_at: new Date(),
        },
        create: {
          round_id: round.id,
          player_id: player.id,
          answers: req.body.answers,
        },
      });

      // Register participant
      await prisma.bonusParticipant.upsert({
        where: {
          round_id_player_id: {
            round_id: round.id,
            player_id: player.id,
          },
        },
        update: {},
        create: {
          round_id: round.id,
          player_id: player.id,
        },
      });

      return reply.send({
        ok: true,
        saved: Object.keys(req.body.answers).length,
        message: "Bonus answers saved additively.",
      });
    }
  );

  /**
   * GET /v1/bonus/:roundId/result
   * Retrieve additive bonus match outcome among tied participants.
   */
  app.get<{
    Params: { roundId: string };
  }>(
    "/v1/bonus/:roundId/result",
    {
      schema: {
        tags: ["Bonus"],
        summary: "Get additive bonus round result",
        params: z.object({ roundId: z.string() }),
        response: {
          200: z.object({
            ok: z.literal(true),
            has_result: z.boolean(),
            bonus_matches: z.number().optional(),
            similarity_score: z.number().optional(),
            closest_peer_id: z.string().nullable().optional(),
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
          message: "Authentication required to view bonus result.",
        });
      }

      const { roundId } = req.params;
      const existingResult = await prisma.bonusResult.findUnique({
        where: {
          round_id_player_id: {
            round_id: roundId,
            player_id: player.id,
          },
        },
      });

      if (existingResult) {
        return reply.send({
          ok: true,
          has_result: true,
          bonus_matches: existingResult.bonus_matches,
          similarity_score: existingResult.similarity_score,
          closest_peer_id: existingResult.closest_peer_id,
        });
      }

      // Compute on the fly if participants have answered
      const allAnswers = await prisma.bonusAnswer.findMany({
        where: { round_id: roundId },
      });

      const participantAnswers = allAnswers.map((a) => ({
        playerId: a.player_id,
        answers: a.answers as Record<string, string>,
      }));

      const myResult = evaluateBonusRound(player.id, participantAnswers as BonusParticipantAnswer[]);

      if (!myResult.closestPeerId && myResult.bonusMatches === 0) {
        return reply.send({
          ok: true,
          has_result: false,
        });
      }

      // Cache result additively in database
      await prisma.bonusResult.upsert({
        where: {
          round_id_player_id: {
            round_id: roundId,
            player_id: player.id,
          },
        },
        update: {
          closest_peer_id: myResult.closestPeerId,
          similarity_score: myResult.similarityScore,
          bonus_matches: myResult.bonusMatches,
        },
        create: {
          round_id: roundId,
          player_id: player.id,
          closest_peer_id: myResult.closestPeerId,
          similarity_score: myResult.similarityScore,
          bonus_matches: myResult.bonusMatches,
        },
      });

      return reply.send({
        ok: true,
        has_result: true,
        bonus_matches: myResult.bonusMatches,
        similarity_score: myResult.similarityScore,
        closest_peer_id: myResult.closestPeerId,
      });
    }
  );
};
