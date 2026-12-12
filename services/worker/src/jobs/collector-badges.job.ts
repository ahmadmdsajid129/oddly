/**
 * @file collector-badges.job.ts
 * @package @oddly/worker
 *
 * Post-recap Collector Badges Evaluator Job (Stage L10 / P10U.02):
 * Evaluates Collector I-III, All-Lanes, and Super Twin conditions idempotently
 * with tamper-evident JSONB evidence. Never exposes rankings; private by default.
 */

import {
  STANDARD_COLLECTOR_BADGES,
  awardCollectorBadge,
  getTwinDay,
  type Prisma,
} from "@oddly/shared";
import { prisma } from "../db.js";

export interface CollectorBadgesJobResult {
  dropDate: string;
  playersEvaluated: number;
  badgesAwarded: number;
}

export class CollectorBadgesJob {
  static async evaluateForDate(
    dropDateStr: string = getTwinDay(new Date())
  ): Promise<CollectorBadgesJobResult> {
    const dropDate = new Date(`${dropDateStr}T00:00:00.000Z`);

    // Ensure definitions exist idempotently
    for (const def of STANDARD_COLLECTOR_BADGES) {
      await prisma.collectorBadgeDefinition.upsert({
        where: { id: def.id },
        update: {},
        create: {
          id: def.id,
          name: def.name,
          description: def.description,
          icon_key: def.iconKey,
        },
      });
    }

    const [activeLanesCount, submissions, superTwins] = await Promise.all([
      prisma.lane.count({ where: { status: "open" } }),
      prisma.submission.findMany({
        where: { drop_date: dropDate, lane_id: { not: null } },
        select: { player_id: true, lane_id: true },
      }),
      prisma.superTwinResult.findMany({
        where: { drop_date: dropDate },
        select: { player_a_id: true, player_b_id: true, mean_similarity: true, lane_ids: true },
      }),
    ]);

    const lanesByPlayer = new Map<string, Set<string>>();
    for (const s of submissions) {
      if (!s.lane_id) continue;
      let set = lanesByPlayer.get(s.player_id);
      if (!set) {
        set = new Set<string>();
        lanesByPlayer.set(s.player_id, set);
      }
      set.add(s.lane_id);
    }

    const superTwinByPlayer = new Map<
      string,
      { partnerId: string; similarity: number; laneIds: string[] }
    >();
    for (const st of superTwins) {
      const laneIds = Array.isArray(st.lane_ids) ? st.lane_ids.map(String) : [];
      superTwinByPlayer.set(st.player_a_id, {
        partnerId: st.player_b_id,
        similarity: st.mean_similarity,
        laneIds,
      });
      superTwinByPlayer.set(st.player_b_id, {
        partnerId: st.player_a_id,
        similarity: st.mean_similarity,
        laneIds,
      });
    }

    const allPlayers = new Set<string>([
      ...lanesByPlayer.keys(),
      ...superTwinByPlayer.keys(),
    ]);

    let badgesAwarded = 0;

    for (const playerId of allPlayers) {
      const playedLanes = Array.from(lanesByPlayer.get(playerId) ?? []);
      const stInfo = superTwinByPlayer.get(playerId);

      const candidates: Array<{
        definitionId: string;
        evidence: { dropDate: string; laneIds?: string[]; similarity?: number; partnerId?: string };
      }> = [];

      if (playedLanes.length >= 2) {
        candidates.push({
          definitionId: "collector_tier1",
          evidence: { dropDate: dropDateStr, laneIds: playedLanes },
        });
      }
      if (activeLanesCount > 0 && playedLanes.length >= activeLanesCount) {
        candidates.push({
          definitionId: "all_lanes",
          evidence: { dropDate: dropDateStr, laneIds: playedLanes },
        });
      }
      if (stInfo) {
        candidates.push({
          definitionId: "super_twin_achieved",
          evidence: {
            dropDate: dropDateStr,
            laneIds: stInfo.laneIds,
            similarity: stInfo.similarity,
            partnerId: stInfo.partnerId,
          },
        });
      }

      for (const c of candidates) {
        const existing = await prisma.collectorBadge.findUnique({
          where: {
            player_id_definition_id: {
              player_id: playerId,
              definition_id: c.definitionId,
            },
          },
        });
        if (existing) continue; // Idempotent & respects revoked_at

        const record = awardCollectorBadge({
          playerId,
          definitionId: c.definitionId,
          evidence: c.evidence,
        });

        await prisma.collectorBadge.create({
          data: {
            player_id: playerId,
            definition_id: c.definitionId,
            evidence_data: {
              ...record.evidenceData,
              evidence_hash: record.evidenceHash,
            } as Prisma.InputJsonValue,
            is_shared: false,
          },
        });
        badgesAwarded++;
      }
    }

    return {
      dropDate: dropDateStr,
      playersEvaluated: allPlayers.size,
      badgesAwarded,
    };
  }
}

