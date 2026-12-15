/**
 * @file answer-rarity.ts
 * @package @oddly/shared
 *
 * EF-01: "Why you matched" answer rarity formatting using I(a) = min(log2(1/p), 3.5).
 * Hidden when the lane's sample for that question is under 30.
 */

export const MIN_RARITY_SAMPLE = 30;
export const MAX_RARITY_BITS = 3.5;

export interface AnswerRarityInput {
  count: number;
  totalSample: number;
}

export interface AnswerRarityDisplay {
  visible: boolean;
  percent: number | null;
  bits: number | null;
  label: string | null;
}

export function computeAnswerRarityDisplay({
  count,
  totalSample,
}: AnswerRarityInput): AnswerRarityDisplay {
  if (!Number.isFinite(totalSample) || totalSample < MIN_RARITY_SAMPLE) {
    return { visible: false, percent: null, bits: null, label: null };
  }

  const safeCount = Math.max(1, Math.min(totalSample, count));
  const p = safeCount / totalSample;
  const bits = Math.min(MAX_RARITY_BITS, Math.log2(1 / p));
  const percent = Math.max(1, Math.round(p * 100));

  return {
    visible: true,
    percent,
    bits: Number(bits.toFixed(2)),
    label: `only ${percent}% picked this, so it counted more`,
  };
}

