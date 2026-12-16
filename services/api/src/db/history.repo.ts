/**
 * @file history.repo.ts
 * @package @oddly/api
 *
 * Repository for player historical drops, sealed twin records, and calendar archives (P8.03).
 */

import { executeReplicaQueryWithFallback } from "./client.js";

export interface HistoryItem {
  submissionId: string;
  dropId: string;
  dropDate: string;
  completedAt: string;
  sharerScore: number;
  sharerTier: string;
  sharerPercentile: number;
  twinCity: string;
  shareCardUrl: string | null;
  answersCount: number;
  laneSlug?: string;
}

// In-memory fallback for test and offline environments
const inMemoryHistory = new Map<string, HistoryItem[]>();

export class HistoryRepository {
  /**
   * Registers history item in test mock
   */
  static setInMemoryHistory(playerId: string, items: HistoryItem[]) {
    inMemoryHistory.set(playerId, items);
  }

  /**
   * Fetches historical drop submissions and twin matches for a player or account.
   */
  static async getPlayerHistory(
    playerId: string,
    options: { limit?: number; offset?: number; lane?: string } = {}
  ): Promise<{ items: HistoryItem[]; total: number }> {
    const limit = options.limit ?? 30;
    const offset = options.offset ?? 0;
    const laneFilter = options.lane;

    try {
      return await executeReplicaQueryWithFallback(async (db) => {
        // 1. Identify player or account cluster
        const player = await db.player.findUnique({
          where: { id: playerId },
        });

        const playerIds = [playerId];
        if (player?.account_id) {
          const cluster = await db.player.findMany({
            where: { account_id: player.account_id },
            select: { id: true },
          });
          for (const p of cluster) {
            if (!playerIds.includes(p.id)) playerIds.push(p.id);
          }
        }

        // Target lane ID resolved dynamically by slug
        let targetLaneId: string | undefined;
        if (laneFilter) {
          const laneRow = await db.lane.findUnique({
            where: { slug: laneFilter },
            select: { id: true },
          });
          if (!laneRow) {
            return { items: [], total: 0 };
          }
          targetLaneId = laneRow.id;
        }

        const whereCondition: any = {
          player_id: { in: playerIds },
          ...(targetLaneId ? { lane_id: targetLaneId } : {}),
        };

        // 2. Query submissions with drop (and its lane), oddnessScore, and shareCards
        const submissions = await db.submission.findMany({
          where: whereCondition,
          include: {
            drop: {
              include: {
                lane: { select: { slug: true } },
              },
            },
            oddnessScore: true,
            shareCards: true,
          },
          orderBy: { submitted_at: "desc" },
          take: limit,
          skip: offset,
        });

        const total = await db.submission.count({
          where: whereCondition,
        });

        // 3. Map into HistoryItem (preferring locked final matches over provisional)
        const items: HistoryItem[] = [];
        for (const sub of submissions) {
          let match = await db.match.findFirst({
            where: {
              drop_id: sub.drop_id,
              OR: [{ player_a_id: sub.player_id }, { player_b_id: sub.player_id,is_provisional:false,is_mutual:true }],
            },
            orderBy: [
              { is_provisional: "asc" },
              { finalized_at: "desc" },
              { matched_at: "desc" },
            ],
            include: {
              player_a: { select: { region: true } },
              player_b: { select: { region: true } },
            },
          });

          if(match){
            const other=match.player_a_id===sub.player_id?match.player_b_id:match.player_a_id;
            if(await db.block.findFirst({where:{OR:[{blocker_id:sub.player_id,blocked_id:other},{blocker_id:other,blocked_id:sub.player_id}]}}))match=null;
          }
          const twinPlayer = match
            ? match.player_a_id === sub.player_id
              ? match.player_b
              : match.player_a
            : null;

          const dropDateStr = sub.drop?.drop_date
            ? sub.drop.drop_date.toISOString().slice(0, 10)
            : sub.submitted_at.toISOString().slice(0, 10);

          const laneSlug = sub.drop?.lane?.slug ?? "everyday";

          items.push({
            submissionId: sub.id,
            dropId: sub.drop_id,
            dropDate: dropDateStr,
            completedAt: sub.submitted_at.toISOString(),
            sharerScore: match ? Math.round(match.similarity_score * 5) : 0,
            sharerTier: sub.oddnessScore?.tier ?? "Common",
            sharerPercentile: sub.oddnessScore?.percentile ?? 0,
            twinCity: twinPlayer?.region ? `Region ${twinPlayer.region}` : "Hidden",
            shareCardUrl: sub.shareCards?.[0]?.storage_key
              ? `http://localhost:3000/cards/${sub.shareCards[0].storage_key}`
              : null,
            answersCount: 5,
            laneSlug,
          });
        }

        return { items, total };
      });
    } catch {
      let items = inMemoryHistory.get(playerId) || [];
      if (laneFilter) {
        items = items.filter((i) => i.laneSlug === laneFilter);
      }
      return {
        items: items.slice(offset, offset + limit),
        total: items.length,
      };
    }
  }
}
