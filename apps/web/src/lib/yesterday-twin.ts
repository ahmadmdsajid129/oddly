import { offsetDate, todayDropDate } from "@oddly/shared";

export function previousDrop(now: Date) {
  return offsetDate(todayDropDate(now), -1);
}

type Match = {
  is_mutual?: boolean;
  is_provisional?: boolean;
  matched_picks?: number;
  total_picks?: number;
  twin_region?: string | null;
  pick_matches?: { matched: boolean }[];
};

export function extractValidYesterdayTwin(date: string, expected: string, match?: Match | null) {
  if (date !== expected || match?.is_mutual !== true || match.is_provisional !== false) return null;
  const count = match.matched_picks;
  if (
    match.total_picks !== 5 ||
    count == null ||
    !Number.isInteger(count) ||
    count < 0 ||
    count > 5 ||
    match.pick_matches?.length !== 5 ||
    match.pick_matches.filter((p) => p.matched).length !== count
  )
    return null;
  const code = match.twin_region
    ?.replace(/^Region /i, "")
    .trim()
    .toUpperCase();
  const region =
    code && /^[A-Z]{2}$/.test(code) && typeof Intl.DisplayNames === "function"
      ? new Intl.DisplayNames(["en"], { type: "region", fallback: "none" }).of(code)
      : undefined;
  return { count, region };
}
