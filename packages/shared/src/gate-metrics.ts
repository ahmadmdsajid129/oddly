/**
 * @file gate-metrics.ts
 * @package @oddly/shared
 *
 * Phase D4 (D4.02) & Phase D5 (D5.02): Automated Gate G0 & Gate G1 Exit Criteria Verifier.
 * Queries real PostgreSQL tables (excluding synthetic rows where flagged) to evaluate
 * numeric launch-gate thresholds.
 */

import type { PrismaClient } from "./db.js";

export interface GateG0Report {
  gate: "G0";
  totalPlayers: number;
  totalSubmissions: number;
  dropCompletionRate: number;
  blockedPairMatchLeaks: number;
  chatReadyOrbits: number;
  passed: boolean;
  criteria: {
    completionRateMin85: boolean;
    zeroBlockedLeaks: boolean;
    atLeastOneChatReadyOrbit: boolean;
  };
}

export interface GateG1Report {
  gate: "G1";
  finalMatchesTotal: number;
  mutualMatchesCount: number;
  mutualPairingRate: number;
  day7CohortSize: number;
  day7RetainedCount: number;
  day7RetentionRate: number;
  dpdpSlaBreaches: number;
  passed: boolean;
  criteria: {
    day7RetentionMin25: boolean;
    mutualPairingMin85: boolean;
    zeroDpdpBreaches: boolean;
  };
}

export async function computeGateG0Metrics(
  prisma: PrismaClient,
  options: { includeSynthetic?: boolean } = {}
): Promise<GateG0Report> {
  const playerWhere = options.includeSynthetic ? {} : { is_synthetic: false };

  const [players, submissionsCount, chatReadyOrbits, blocks, matches] = await Promise.all([
    prisma.player.findMany({ where: playerWhere, select: { id: true } }),
    prisma.submission.count({
      where: options.includeSynthetic ? {} : { player: { is_synthetic: false } },
    }),
    prisma.orbit.count({ where: { chat_state: "chat_ready" } }),
    prisma.block.findMany({ select: { blocker_id: true, blocked_id: true } }),
    prisma.match.findMany({ select: { player_a_id: true, player_b_id: true } }),
  ]);

  const totalPlayers = players.length;
  const blockedPairs = new Set<string>();
  for (const b of blocks) {
    blockedPairs.add(`${b.blocker_id}:${b.blocked_id}`);
    blockedPairs.add(`${b.blocked_id}:${b.blocker_id}`);
  }

  let blockedPairMatchLeaks = 0;
  for (const m of matches) {
    if (blockedPairs.has(`${m.player_a_id}:${m.player_b_id}`)) {
      blockedPairMatchLeaks++;
    }
  }

  const dropCompletionRate = totalPlayers > 0 ? Math.min(1, submissionsCount / totalPlayers) : 0;

  const criteria = {
    completionRateMin85: dropCompletionRate >= 0.85,
    zeroBlockedLeaks: blockedPairMatchLeaks === 0,
    atLeastOneChatReadyOrbit: chatReadyOrbits >= 1,
  };

  return {
    gate: "G0",
    totalPlayers,
    totalSubmissions: submissionsCount,
    dropCompletionRate: Number(dropCompletionRate.toFixed(4)),
    blockedPairMatchLeaks,
    chatReadyOrbits,
    passed: criteria.completionRateMin85 && criteria.zeroBlockedLeaks && criteria.atLeastOneChatReadyOrbit,
    criteria,
  };
}

export async function computeGateG1Metrics(
  prisma: PrismaClient,
  options: { includeSynthetic?: boolean } = {}
): Promise<GateG1Report> {
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const [finalMatchesTotal, mutualMatchesCount, dpdpSlaBreaches, submissions] = await Promise.all([
    prisma.match.count({ where: { is_provisional: false } }),
    prisma.match.count({ where: { is_provisional: false, is_mutual: true } }),
    prisma.account.count({
      where: {
        deleted_at: { lt: sevenDaysAgo },
        players: { some: {} },
      },
    }),
    prisma.submission.findMany({
      where: options.includeSynthetic ? {} : { player: { is_synthetic: false } },
      select: { player_id: true, drop_date: true },
    }),
  ]);

  const datesByPlayer = new Map<string, Set<string>>();
  for (const s of submissions) {
    const dStr = s.drop_date.toISOString().slice(0, 10);
    if (!datesByPlayer.has(s.player_id)) datesByPlayer.set(s.player_id, new Set());
    datesByPlayer.get(s.player_id)!.add(dStr);
  }

  let day7CohortSize = 0;
  let day7RetainedCount = 0;
  for (const dates of datesByPlayer.values()) {
    const sorted = Array.from(dates).sort();
    if (sorted.length === 0) continue;
    day7CohortSize++;
    const firstDate = new Date(`${sorted[0]}T00:00:00.000Z`);
    const targetDay7 = new Date(firstDate.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    if (dates.has(targetDay7)) {
      day7RetainedCount++;
    }
  }

  const day7RetentionRate = day7CohortSize > 0 ? day7RetainedCount / day7CohortSize : 0;
  const mutualPairingRate = finalMatchesTotal > 0 ? mutualMatchesCount / finalMatchesTotal : 0;

  const criteria = {
    day7RetentionMin25: day7RetentionRate >= 0.25,
    mutualPairingMin85: mutualPairingRate >= 0.85,
    zeroDpdpBreaches: dpdpSlaBreaches === 0,
  };

  return {
    gate: "G1",
    finalMatchesTotal,
    mutualMatchesCount,
    mutualPairingRate: Number(mutualPairingRate.toFixed(4)),
    day7CohortSize,
    day7RetainedCount,
    day7RetentionRate: Number(day7RetentionRate.toFixed(4)),
    dpdpSlaBreaches,
    passed: criteria.day7RetentionMin25 && criteria.mutualPairingMin85 && criteria.zeroDpdpBreaches,
    criteria,
  };
}

