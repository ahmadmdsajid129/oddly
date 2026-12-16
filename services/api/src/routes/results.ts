/**
 * @file results.ts
 * @package @oddly/api
 *
 * Results endpoint for viewing matches and Oddness scores (P3.07).
 */

import { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { hashTwinId, extractWhyYouTwo } from "@oddly/shared";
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
      message: "A signed session cookie is required to access results.",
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

      const oddness = await prisma.oddnessScore.findUnique({
        where: {
          submission_id_drop_date: {
            submission_id: submission.id,
            drop_date: submission.drop_date,
          },
        },
      });

      const match = await MatchesRepository.getMatchForPlayer(
        req.params.dropId,
        playerId
      );

      const twinId = match
        ? match.player_a_id === playerId
          ? match.player_b_id
          : match.player_a_id
        : null;

      let matchedPicks=0;
      let pickMatches: {question_number:number;label:string;matched:boolean}[] = [];
      let whyYouTwo: Array<{ question_id: string; value: unknown; rarity_percent: number }> = [];
      if (match && twinId) {
        const twinSubId = match.player_a_id === playerId ? match.submission_b_id : match.submission_a_id;
        if (twinSubId) {
          const twinSub = await SubmissionsRepository.getById(twinSubId);
          if (twinSub && Array.isArray(submission.answers) && Array.isArray(twinSub.answers)) {
            const stats=await prisma.answerStat.findMany({where:{drop_id:submission.drop_id}});
            const frequencies=new Map<string,Map<string,number>>();
            for(const stat of stats){
              if(!frequencies.has(stat.question_id))frequencies.set(stat.question_id,new Map());
              const total=stats.filter(s=>s.question_id===stat.question_id).reduce((n,s)=>n+s.count,0);
              if(total>=20)frequencies.get(stat.question_id)!.set(stat.value,stat.count/total);
            }
            const shared=extractWhyYouTwo(submission.answers as any,twinSub.answers as any,frequencies);
            matchedPicks=shared.length;
            const ordered=await prisma.question.findMany({where:{drop_id:submission.drop_id},orderBy:{position:"asc"},select:{id:true,position:true}});
            pickMatches=ordered.map(q=>({question_number:q.position,label:"Question "+q.position,matched:shared.some(a=>a.question_id===q.id)}));
            whyYouTwo=shared.filter(a=>frequencies.get(a.question_id)?.has(Array.isArray(a.value)?a.value.join(","):String(a.value)));
          }
        }
      }

      const totalPlayersToday = await prisma.submission.count({
        where: { drop_id: req.params.dropId },
      });
      const isEarly = totalPlayersToday < 30;

      const twinPlayer = match
        ? match.player_a_id === playerId
          ? match.player_b
          : match.player_a
        : null;
      const twinRegion = twinPlayer?.region ? `Region ${twinPlayer.region}` : "Global";
      const twinAgeBand = twinPlayer?.age_band || null;


      return {
        ok: true,
        submission_id: submission.id,
        drop_id: req.params.dropId,
        total_players_today: totalPlayersToday,
        is_early: isEarly,
        oddness: {
          raw_score: oddness?.raw_score ?? 0.5,
          percentile: isEarly ? null : (oddness?.percentile ?? 50),
          tier: oddness?.tier ?? "Common",
          status: isEarly ? "early" : "computed",
        },
        match: match && twinId
          ? {
              twin_token: hashTwinId(twinId, req.params.dropId),
              similarity_score: match.similarity_score,
              matched_picks: matchedPicks,
              pick_matches: pickMatches,
              total_picks: 5,
              twin_region: twinRegion,
              twin_age_band: twinAgeBand,
              total_players_today: totalPlayersToday,
              is_provisional: match.is_provisional,
              tie_group_size: match.tie_group_size ?? 1,
              is_mutual: match.is_mutual ?? false,
              tie_break_reason: match.tie_break_reason ?? "similarity",
              history_days: match.history_days ?? 0,
              why_you_two: whyYouTwo,
              matched_at: match.matched_at.toISOString(),
            }
          : null,
      };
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

      const match = await MatchesRepository.getMatchForPlayer(
        submission.drop_id,
        submission.player_id
      );

      const twinId = match
        ? match.player_a_id === submission.player_id
          ? match.player_b_id
          : match.player_a_id
        : null;

      let matchedPicks=0;
      let pickMatches: {question_number:number;label:string;matched:boolean}[] = [];
      let whyYouTwo: Array<{ question_id: string; value: unknown; rarity_percent: number }> = [];
      if (match && twinId) {
        const twinSubId = match.player_a_id === submission.player_id ? match.submission_b_id : match.submission_a_id;
        if (twinSubId) {
          const twinSub = await SubmissionsRepository.getById(twinSubId);
          if (twinSub && Array.isArray(submission.answers) && Array.isArray(twinSub.answers)) {
            const stats=await prisma.answerStat.findMany({where:{drop_id:submission.drop_id}});
            const frequencies=new Map<string,Map<string,number>>();
            for(const stat of stats){
              if(!frequencies.has(stat.question_id))frequencies.set(stat.question_id,new Map());
              const total=stats.filter(s=>s.question_id===stat.question_id).reduce((n,s)=>n+s.count,0);
              if(total>=20)frequencies.get(stat.question_id)!.set(stat.value,stat.count/total);
            }
            const shared=extractWhyYouTwo(submission.answers as any,twinSub.answers as any,frequencies);
            matchedPicks=shared.length;
            const ordered=await prisma.question.findMany({where:{drop_id:submission.drop_id},orderBy:{position:"asc"},select:{id:true,position:true}});
            pickMatches=ordered.map(q=>({question_number:q.position,label:"Question "+q.position,matched:shared.some(a=>a.question_id===q.id)}));
            whyYouTwo=shared.filter(a=>frequencies.get(a.question_id)?.has(Array.isArray(a.value)?a.value.join(","):String(a.value)));
          }
        }
      }

      const totalPlayersToday = await prisma.submission.count({
        where: { drop_id: submission.drop_id },
      });
      const isEarly = totalPlayersToday < 30;

      const twinPlayer = match
        ? match.player_a_id === submission.player_id
          ? match.player_b
          : match.player_a
        : null;
      const twinRegion = twinPlayer?.region ? `Region ${twinPlayer.region}` : "Global";
      const twinAgeBand = twinPlayer?.age_band || null;


      return {
        ok: true,
        submission_id: submission.id,
        drop_id: submission.drop_id,
        total_players_today: totalPlayersToday,
        is_early: isEarly,
        oddness: {
          raw_score: submission.oddnessScore?.raw_score ?? 0.5,
          percentile: isEarly ? null : (submission.oddnessScore?.percentile ?? 50),
          tier: submission.oddnessScore?.tier ?? "Common",
          status: isEarly ? "early" : "computed",
        },
        match: match && twinId
          ? {
              twin_token: hashTwinId(twinId, submission.drop_id),
              similarity_score: match.similarity_score,
              matched_picks: matchedPicks,
              pick_matches: pickMatches,
              total_picks: 5,
              twin_region: twinRegion,
              twin_age_band: twinAgeBand,
              total_players_today: totalPlayersToday,
              is_provisional: match.is_provisional,
              tie_group_size: match.tie_group_size ?? 1,
              is_mutual: match.is_mutual ?? false,
              tie_break_reason: match.tie_break_reason ?? "similarity",
              history_days: match.history_days ?? 0,
              why_you_two: whyYouTwo,
            }
          : null,
      };
    }
  );
};

