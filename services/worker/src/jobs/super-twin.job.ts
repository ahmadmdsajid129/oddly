/**
 * @file super-twin.job.ts
 * @package @oddly/worker
 *
 * Super Twin Detection Worker Job (Stage L7 / P10R.02):
 * Evaluates final locked matches on a given Drop date to detect rare pairs
 * who twinned across >= 2 lanes on the same day with mean similarity >= 0.80.
 */

import { evaluateSuperTwin, getTwinDay, type LaneScoreEntry } from "@oddly/shared";
import { prisma } from "../db.js";

export interface SuperTwinJobResult {
  dropDate: string;
  pairsEvaluated: number;
  superTwinsDetected: number;
}

export class SuperTwinJob {
  static async detectForDate(
    dropDateStr: string = getTwinDay(new Date())
  ): Promise<SuperTwinJobResult> {
    const dropDate = new Date(`${dropDateStr}T00:00:00.000Z`);

    const [lanes, finalMatches] = await Promise.all([
      prisma.lane.findMany({ select: { id: true, slug: true } }),
      prisma.match.findMany({
        where: {
          drop_date: dropDate,
          is_provisional: false,is_mutual:true,
          lane_id: { not: null },
        },
        select: {
          player_a_id: true,
          player_b_id: true,
          lane_id: true,
          similarity_score: true,
        },
      }),
    ]);

    const slugByLaneId = new Map(lanes.map((l) => [l.id, l.slug]));
    const pairLaneMap = new Map<
      string,
      { a: string; b: string; byLane: Map<string, LaneScoreEntry> }
    >();

    for (const m of finalMatches) {
      if (!m.lane_id) continue;
      const [a, b] =
        m.player_a_id < m.player_b_id
          ? [m.player_a_id, m.player_b_id]
          : [m.player_b_id, m.player_a_id];
      const key = `${a}:${b}`;
      let entry = pairLaneMap.get(key);
      if (!entry) {
        entry = { a, b, byLane: new Map() };
        pairLaneMap.set(key, entry);
      }
      const existing = entry.byLane.get(m.lane_id);
      if (!existing || m.similarity_score > existing.similarity) {
        entry.byLane.set(m.lane_id, {
          laneId: m.lane_id,
          laneSlug: slugByLaneId.get(m.lane_id) ?? m.lane_id,
          similarity: m.similarity_score,
        });
      }
    }

    let superTwinsDetected = 0;
    for (const { a, b, byLane } of pairLaneMap.values()) {
      const sharedLaneScores = Array.from(byLane.values());
      const result = evaluateSuperTwin({
        playerId: a,
        candidateId: b,
        dropDate: dropDateStr,
        sharedLaneScores,
      });

      if (result.qualifies) {
        await prisma.superTwinResult.upsert({
          where: {
            drop_date_player_a_id_player_b_id: {
              drop_date: dropDate,
              player_a_id: a,
              player_b_id: b,
            },
          },
          update: {
            lane_ids: sharedLaneScores.map((s) => s.laneId),
            lane_slugs: result.sharedLanes,
            lane_count: sharedLaneScores.length,
            mean_similarity: result.meanSimilarity,
          },
          create: {
            drop_date: dropDate,
            player_a_id: a,
            player_b_id: b,
            lane_ids: sharedLaneScores.map((s) => s.laneId),
            lane_slugs: result.sharedLanes,
            lane_count: sharedLaneScores.length,
            mean_similarity: result.meanSimilarity,
          },
        });
        superTwinsDetected++;
      }
    }

    return {
      dropDate: dropDateStr,
      pairsEvaluated: pairLaneMap.size,
      superTwinsDetected,
    };
  }
}

