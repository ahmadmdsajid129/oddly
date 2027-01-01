/**
 * @file matches.repo.ts
 * @package @oddly/api
 *
 * Repository for pairwise match records and results.
 */

import { prisma } from "./client.js";

export class MatchesRepository {
  /**
   * Create or update a match record for a player pair in a drop.
   */
  static async createMatch(data: {
    drop_id: string;
    drop_date?: Date;
    lane_id?: string;
    player_a_id: string;
    player_b_id: string;
    submission_a_id?: string;
    submission_b_id?: string;
    similarity_score: number;
    tie_group_size?: number;
    is_mutual?: boolean;
    tie_break_reason?: string;
    history_days?: number;
    is_provisional?: boolean;
  }) {
    let dropDate = data.drop_date;
    let laneId = data.lane_id;
    if (!dropDate || !laneId) {
      const drop = await prisma.drop.findUnique({
        where: { id: data.drop_id },
        select: { drop_date: true, lane_id: true },
      });
      dropDate = dropDate || drop?.drop_date || new Date();
      laneId = laneId ?? drop?.lane_id ?? undefined;
    }

    return prisma.match.create({
      data: {
        drop_id: data.drop_id,
        drop_date: dropDate,
        lane_id: laneId,
        player_a_id: data.player_a_id,
        player_b_id: data.player_b_id,
        submission_a_id: data.submission_a_id,
        submission_b_id: data.submission_b_id,
        similarity_score: data.similarity_score,
        tie_group_size: data.tie_group_size ?? 1,
        is_mutual: data.is_mutual ?? (data.is_provisional === false),
        tie_break_reason: data.tie_break_reason ?? "similarity",
        history_days: data.history_days ?? 0,
        is_provisional: data.is_provisional ?? true,
      },
      include: {
        player_a: true,
        player_b: true,
      },
    });
  }

  /**
   * Find a match for a player in a specific drop (as player A or player B).
   */
  static async getMatchForPlayer(dropId: string, playerId: string) {
    const result = await prisma.match.findFirst({
      where: {
        drop_id: dropId,
        is_mutual: true,
        is_provisional: false,
        AND: [{ OR: [{ is_synthetic: false }, { is_synthetic: null }] }],
        drop: { closes_at: { lte: new Date() }, pairing_locked_at: { not: null } },
        OR: [{ player_a_id: playerId }, { player_b_id: playerId }],
      },
      orderBy: [{ finalized_at: "desc" }, { matched_at: "desc" }],
      include: { player_a: true, player_b: true },
    });
    if (!result) return null;
    const isFirst = result.player_a_id === playerId;
    const mine = isFirst ? result.player_a : result.player_b;
    const other = isFirst ? result.player_b : result.player_a;
    const myIdentity = mine.account_id ? { account_id: mine.account_id } : { id: mine.id };
    const otherIdentity = other.account_id ? { account_id: other.account_id } : { id: other.id };
    const block = await prisma.block.findFirst({
      where: {
        OR: [
          { blocker: myIdentity, blocked: otherIdentity },
          { blocker: otherIdentity, blocked: myIdentity },
        ],
      },
    });
    return block ? null : result;
  }

  /**
   * Finalise all provisional matches for a closed drop.
   */
  static async finalizeMatches(dropId: string) {
    return prisma.match.updateMany({
      where: {
        drop_id: dropId,
        is_provisional: true,
      },
      data: {
        is_provisional: false,
        finalized_at: new Date(),
      },
    });
  }
}

