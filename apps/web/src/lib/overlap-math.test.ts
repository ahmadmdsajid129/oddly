import { describe, expect, it } from "vitest";
import { contrastRatio, overlapDistance, overlapFraction } from "./overlap-math";

describe("Overlap Design Language Math & Contrast [MATH]", () => {
  it("[MATH] overlapDistance(0, r) === 2r and overlapDistance(1, r) === 0", () => {
    const r = 40;
    expect(overlapDistance(0, r)).toBe(80);
    expect(overlapDistance(1, r)).toBe(0);
    expect(overlapDistance(-0.5, r)).toBe(80);
    expect(overlapDistance(1.5, r)).toBe(0);
  });

  it("[MATH] overlapDistance(0.5, r) yields overlapFraction within 1e-4 of 0.5 and is monotonic", () => {
    const r = 50;
    const d50 = overlapDistance(0.5, r);
    expect(Math.abs(overlapFraction(d50, r) - 0.5)).toBeLessThan(1e-4);

    const d20 = overlapDistance(0.2, r);
    const d80 = overlapDistance(0.8, r);
    expect(d20).toBeGreaterThan(d50);
    expect(d50).toBeGreaterThan(d80);
  });

  it("[MATH] contrastRatio meets WCAG AA for all Overlap text/surface pairs", () => {
    const bodyPairs: Array<[string, string, number]> = [
      ["#14123A", "#FFF8F0", 4.5], // ink on cream
      ["#14123A", "#FFFFFF", 4.5], // ink on paper
      ["#5B5780", "#FFFFFF", 4.5], // muted on paper
      ["#5B5780", "#FFF8F0", 4.5], // muted on cream
      ["#FFFFFF", "#6C4CF1", 4.5], // paper on violet
      ["#14123A", "#3DDBB0", 4.5], // ink on mint
      ["#14123A", "#FFD23F", 4.5], // ink on sun
      ["#14123A", "#FF6B5E", 4.5], // ink on coral
      ["#14123A", "#CDBFFF", 4.5], // ink on lilac
      ["#FFF8F0", "#14123A", 4.5], // cream on ink (mobile dock)
      ["#FFFFFF", "#D92D4B", 4.5], // paper on error
      ["#FFFFFF", "#1A41A6", 4.5], // paper on everyday overlap
      ["#14123A", "#FF5817", 4.5], // ink on memes overlap
      ["#14123A", "#31A4B0", 4.5], // ink on situations overlap
    ];

    for (const [fg, bg, minRatio] of bodyPairs) {
      expect(contrastRatio(fg, bg), `${fg} on ${bg}`).toBeGreaterThanOrEqual(minRatio);
    }
  });
});

