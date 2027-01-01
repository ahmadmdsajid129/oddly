/**
 * @file results.ts
 * @package @oddly/api
 *
 * Results endpoint for viewing matches and Oddness scores (P3.07).
 */

import { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { hashTwinId, extractWhyYouTwo, type StoredAnswer } from "@oddly/shared";
import { isDropRevealed } from "../lib/drop-reveal.js";
import { prisma } from "../db/client.js";
import { SubmissionsRepository } from "../db/submissions.repo.js";
import { MatchesRepository } from "../db/matches.repo.js";

export function requireSignedSessionPlayerId(
  req: FastifyRequest,
  reply: FastifyReply
): string | null {
  const rawCookie = req.cookies.oddly_at;
  if (!rawCookie) {
    reply.status(401).send({
      ok: false,
      error: "SESSION_REQUIRED",
      message: "A signed player session is required.",
    });
    return null;
  }

  const unsigned = req.unsignCookie(rawCookie);
  if (!unsigned.valid || !unsigned.value) {
    reply.status(401).send({
      ok: false,
      error: "INVALID_SESSION",
      message: "Session cookie is unsigned or signature is invalid.",
    });
    return null;
  }

  return unsigned.value;
}

export const resultsRoutes: FastifyPluginAsyncZod = async (app) => {

  // GET /v1/results/:dropId — view result for drop
  app.get<{ Params: { dropId: string }; Querystring: { player_id?: string } }>(
    "/v1/results/:dropId",
    {
      schema: {
        description: "Fetch player's result, Oddness score, and twin for a drop",
        tags: ["Results"],
        params: z.object({
          dropId: z.string().uuid(),
        }),
        querystring: z.object({
          player_id: z.string().uuid().optional(),
        }),
      },
    },
    async (req, reply) => {
      // Enforce signed session (P10V.03 / Rule 39)
      const sessionPlayerId = requireSignedSessionPlayerId(req, reply);
      if (!sessionPlayerId) return;

      // Reject player_id query parameter for other players
      if (req.query.player_id && req.query.player_id !== sessionPlayerId) {
        reply.status(403).send({
          ok: false,
          error: "FORBIDDEN",
          message: "Access forbidden: cannot query results for another player.",
        });
        return;
      }

      const playerId = sessionPlayerId;

      const submission = await SubmissionsRepository.findByPlayerAndDrop(
        playerId,
        req.params.dropId
      );

      if (!submission) {
        reply.status(404).send({
          ok: false,
          error: "SUBMISSION_NOT_FOUND",
          message: "No submission found for this player in the specified drop.",
        });
        return;
      }

      reply.header("Cache-Control", "private, no-store");
      const drop = await prisma.drop.findUnique({
        where: { id: submission.drop_id },
        select: { closes_at: true, pairing_locked_at: true },
      });
      return buildResult(submission, drop);
    }
  );

  // GET /v1/results/submission/:submissionId
  app.get<{ Params: { submissionId: string } }>(
    "/v1/results/submission/:submissionId",
    {
      schema: {
        description: "Fetch result directly by submission ID",
        tags: ["Results"],
        params: z.object({
          submissionId: z.string().uuid(),
        }),
      },
    },
    async (req, reply) => {
      const sessionPlayerId = requireSignedSessionPlayerId(req, reply);
      if (!sessionPlayerId) return;

      const submission = await SubmissionsRepository.getById(
        req.params.submissionId
      );

      if (!submission) {
        reply.status(404).send({
          ok: false,
          error: "SUBMISSION_NOT_FOUND",
          message: "Submission does not exist.",
        });
        return;
      }

      if (submission.player_id !== sessionPlayerId) {
        reply.status(403).send({
          ok: false,
          error: "FORBIDDEN",
          message: "Access forbidden: cannot query results for another player.",
        });
        return;
      }

      reply.header("Cache-Control", "private, no-store");
      return buildResult(submission, submission.drop);
    }
  );
};


async function buildResult(
  submission: NonNullable<Awaited<ReturnType<typeof SubmissionsRepository.findByPlayerAndDrop>>>,
  drop: Parameters<typeof isDropRevealed>[0],
) {
  const base = { ok: true, submission_id: submission.id, drop_id: submission.drop_id };
  if (!isDropRevealed(drop)) {
    return {
      ...base,
      match_status: "waiting",
      reveal_at: drop?.closes_at.toISOString() ?? null,
      match: null,
      oddness: null,
    };
  }

  const [match, count] = await Promise.all([
    MatchesRepository.getMatchForPlayer(submission.drop_id, submission.player_id),
    prisma.submission.count({ where: { drop_id: submission.drop_id, is_bot_flagged: false } }),
  ]);
  const score = submission.oddnessScore;
  const oddness = score && count >= 30
    ? { raw_score: score.raw_score, percentile: score.percentile, tier: score.tier, status: "computed" }
    : null;
  const common = { ...base, total_players_today: count, is_early: count < 30, oddness };
  if (!match) return { ...common, match_status: "unmatched", match: null };

  const isFirst = match.player_a_id === submission.player_id;
  const twinPlayer = isFirst ? match.player_b : match.player_a;
  const twinSubmission = isFirst ? match.submission_b_id : match.submission_a_id;
  const [twin, questions, stats] = await Promise.all([
    twinSubmission ? SubmissionsRepository.getById(twinSubmission) : null,
    prisma.question.findMany({
      where: { drop_id: submission.drop_id },
      orderBy: { position: "asc" },
      select: { id: true, position: true },
    }),
    prisma.answerStat.findMany({ where: { drop_id: submission.drop_id } }),
  ]);

  const totals = new Map<string, number>();
  for (const stat of stats) totals.set(stat.question_id, (totals.get(stat.question_id) ?? 0) + stat.count);
  const frequencies = new Map<string, Map<string, number>>();
  for (const stat of stats) {
    const total = totals.get(stat.question_id) ?? 0;
    if (total < 20) continue;
    let values = frequencies.get(stat.question_id);
    if (!values) frequencies.set(stat.question_id, (values = new Map()));
    values.set(stat.value, stat.count / total);
  }

  const shared = twin && Array.isArray(submission.answers) && Array.isArray(twin.answers)
    ? extractWhyYouTwo(submission.answers as unknown as StoredAnswer[], twin.answers as unknown as StoredAnswer[], frequencies)
    : [];
  const sharedIds = new Set(shared.map((answer) => answer.question_id));
  return {
    ...common,
    match_status: "locked",
    match: {
      twin_token: hashTwinId(isFirst ? match.player_b_id : match.player_a_id, submission.drop_id),
      similarity_score: match.similarity_score,
      matched_picks: shared.length,
      pick_matches: questions.map((question) => ({
        question_number: question.position,
        label: "Question " + question.position,
        matched: sharedIds.has(question.id),
      })),
      total_picks: questions.length,
      twin_region: twinPlayer?.region ? `Region ${twinPlayer.region}` : "Global",
      twin_age_band: twinPlayer?.age_band ?? null,
      total_players_today: count,
      is_provisional: false,
      is_mutual: true,
      tie_group_size: match.tie_group_size ?? 1,
      tie_break_reason: match.tie_break_reason ?? "similarity",
      history_days: match.history_days ?? 0,
      why_you_two: shared.filter((answer) => frequencies.get(answer.question_id)?.has(
        Array.isArray(answer.value) ? answer.value.join(",") : String(answer.value),
      )),
      matched_at: match.matched_at.toISOString(),
    },
  };
}
