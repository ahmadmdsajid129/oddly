/**
 * @file history.repo.ts
 * @package @oddly/api
 *
 * Repository for player historical drops, sealed twin records, and calendar archives (P8.03).
 */

import { todayDropDate, calculateStreak, calculateLongestStreak } from "@oddly/shared";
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
  matchStatus?: "locked" | "closest" | "waiting" | "unmatched";
  similarity?: number | null;
  oddnessAvailable?: boolean;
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
    options: { limit?: number; offset?: number; lane?: string; date?: string } = {}
  ): Promise<{
    items: HistoryItem[];
    total: number;
    streak?: { current: number; longest: number; total_played: number; next_milestone: number };
  }> {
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
          ...(options.date ? { drop_date: new Date(options.date) } : {}),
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
          orderBy: [{ submitted_at: "desc" }, { id: "desc" }],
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
              OR: [
                { player_a_id: sub.player_id },
                { player_b_id: sub.player_id, is_provisional: false, is_mutual: true },
              ],
            },
            orderBy: [{ is_provisional: "asc" }, { finalized_at: "desc" }, { matched_at: "desc" }],
            include: {
              player_a: { select: { region: true, account_id: true } },
              player_b: { select: { region: true, account_id: true } },
            },
          });

          if (match) {
            const other =
              match.player_a_id === sub.player_id ? match.player_b_id : match.player_a_id;
            const otherAccount =
              match.player_a_id === sub.player_id
                ? match.player_b?.account_id
                : match.player_a?.account_id;
            if (
              await db.block.findFirst({
                where: {
                  OR: [
                    {
                      blocker_id: { in: playerIds },
                      OR: [
                        { blocked_id: other },
                        ...(otherAccount ? [{ blocked: { account_id: otherAccount } }] : []),
                      ],
                    },
                    {
                      blocked_id: { in: playerIds },
                      OR: [
                        { blocker_id: other },
                        ...(otherAccount ? [{ blocker: { account_id: otherAccount } }] : []),
                      ],
                    },
                  ],
                },
              })
            )
              match = null;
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

          const matchStatus = match
            ? !match.is_provisional && match.is_mutual
              ? "locked"
              : "closest"
            : dropDateStr >= todayDropDate()
              ? "waiting"
              : "unmatched";
          items.push({
            submissionId: sub.id,
            dropId: sub.drop_id,
            dropDate: dropDateStr,
            completedAt: sub.submitted_at.toISOString(),
            sharerScore: match ? Math.round(match.similarity_score * 5) : 0,
            sharerTier: sub.oddnessScore?.tier ?? "Common",
            sharerPercentile: sub.oddnessScore?.percentile ?? 0,
            twinCity: twinPlayer?.region ? `Region ${twinPlayer.region}` : "Hidden",
            shareCardUrl:
              matchStatus === "locked" && sub.shareCards?.[0]?.storage_key
                ? "/v1/cards/" + sub.shareCards[0].storage_key.replace(/^cards\//, "")
                : null,
            answersCount: Array.isArray(sub.answers) ? sub.answers.length : 0,
            matchStatus,
            similarity: match?.similarity_score ?? null,
            oddnessAvailable: !!sub.oddnessScore,
            laneSlug,
          });
        }

        const days = await db.submission.findMany({
          where: { player_id: { in: playerIds } },
          distinct: ["drop_date"],
          select: { drop_date: true },
        });
        const dates = days.map((d) => d.drop_date.toISOString().slice(0, 10));
        const current = calculateStreak(dates, todayDropDate());
        return {
          items,
          total,
          streak: {
            current,
            longest: calculateLongestStreak(dates),
            total_played: dates.length,
            next_milestone: [7, 30, 100, 365].find((n) => n > current) ?? 365,
          },
        };
      });
    } catch (error) {
      if (process.env.NODE_ENV !== "test" || !inMemoryHistory.has(playerId)) throw error;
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
