/**
 * @file live-stats.ts
 * @package @oddly/shared
 *
 * D10 Honest Live Counter Formatting (Stage DOC3 / RT-04).
 * - Below 20: show "Be among the first today" instead of a tiny number.
 * - Below 100: exact integer.
 * - 100..999: nearest 5.
 * - >= 1,000: "1.2k" style.
 */

export const LIVE_COUNT_MIN_THRESHOLD = 20;

export function formatCountBucket(rawCount: number): string {
  const n = Math.max(0, Math.floor(Number.isFinite(rawCount) ? rawCount : 0));
  if (n < LIVE_COUNT_MIN_THRESHOLD) return "";
  if (n < 100) return String(n);
  if (n < 1000) {
    const rounded = Math.round(n / 5) * 5;
    return rounded >= 1000 ? "1k" : String(rounded);
  }
  const tenths = Math.round(n / 100) / 10;
  const formatted = tenths.toFixed(1).replace(/\.0$/, "");
  return `${formatted}k`;
}

export interface LiveStatsInput {
  playedToday?: number | null;
  hereNow?: number | null;
}

export interface FormattedLiveStats {
  isEarly: boolean;
  text: string;
  playedLabel: string | null;
  hereLabel: string | null;
}

export function formatLiveStatsLabel({
  playedToday = 0,
  hereNow = 0,
}: LiveStatsInput): FormattedLiveStats {
  const played = Math.max(0, Math.floor(playedToday ?? 0));
  const here = Math.max(0, Math.floor(hereNow ?? 0));

  const playedBucket = formatCountBucket(played);
  const hereBucket = formatCountBucket(here);

  if (!playedBucket) {
    return {
      isEarly: true,
      text: "Be among the first today",
      playedLabel: null,
      hereLabel: hereBucket ? `${hereBucket} here now` : null,
    };
  }

  const playedLabel = `${playedBucket} played today`;
  const hereLabel = hereBucket ? `${hereBucket} here now` : null;

  return {
    isEarly: false,
    text: hereLabel ? `${playedLabel} · ${hereLabel}` : playedLabel,
    playedLabel,
    hereLabel,
  };
}

