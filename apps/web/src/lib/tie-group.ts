/**
 * @file tie-group.ts
 * @package @oddly/web
 *
 * Shared formatter for Stage L3 (P10N.06) honest group-size & "Closest so far" badges.
 */

export interface TieGroupBadgeInfo {
  kind: "closest" | "unique" | "tie_group";
  testId: string;
  label: string;
}

/**
 * Formats the honest tie-group / closest-so-far badge copy.
 * - Below 200 players in the lane today: always "Closest so far" (never "1 of 1 unique pair").
 * - T = 1 (with >= 200 players): "1 of 1 unique pair".
 * - 1 < T < 1000: "<T> people matched you this way".
 * - T >= 1000: "1,000+ people matched you this way".
 */
export function formatTieGroupBadge(
  tieGroupSize?: number,
  totalPlayersToday?: number
): TieGroupBadgeInfo | null {
  if (totalPlayersToday !== undefined && totalPlayersToday < 200) {
    return {
      kind: "closest",
      testId: "badge-closest-so-far",
      label: "Closest so far",
    };
  }
  if (tieGroupSize === 1) {
    return {
      kind: "unique",
      testId: "badge-unique-twin",
      label: "1 of 1 unique pair",
    };
  }
  if (tieGroupSize !== undefined && tieGroupSize >= 1000) {
    return {
      kind: "tie_group",
      testId: "badge-tie-group",
      label: "1,000+ people matched you this way",
    };
  }
  if (tieGroupSize !== undefined && tieGroupSize > 1) {
    return {
      kind: "tie_group",
      testId: "badge-tie-group",
      label: `${tieGroupSize} people matched you this way`,
    };
  }
  return null;
}

