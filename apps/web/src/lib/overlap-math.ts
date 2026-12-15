/**
 * Pure geometry and WCAG contrast helpers for the Overlap design language.
 */

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/**
 * Fraction of one circle's area overlapped by an equal circle of radius r at centre distance d.
 */
export function overlapFraction(d: number, r: number): number {
  if (r <= 0) return 0;
  if (d <= 0) return 1;
  if (d >= 2 * r) return 0;
  const term1 = 2 * r * r * Math.acos(d / (2 * r));
  const term2 = (d / 2) * Math.sqrt(Math.max(0, 4 * r * r - d * d));
  return (term1 - term2) / (Math.PI * r * r);
}

/**
 * Solves overlapFraction(d, r) = similarity on [0, 2r] via bisection.
 * s = 0 -> 2r (touching), s = 1 -> 0 (identical).
 */
export function overlapDistance(similarity: number, r: number): number {
  if (r <= 0) return 0;
  const s = clamp01(similarity);
  if (s === 0) return 2 * r;
  if (s === 1) return 0;

  let lo = 0;
  let hi = 2 * r;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const f = overlapFraction(mid, r);
    if (f > s) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) / 2;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * WCAG 2.1 contrast ratio between two hex colours (1..21).
 */
export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

