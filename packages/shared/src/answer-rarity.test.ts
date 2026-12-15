import { describe, it, expect } from "vitest";
import { computeAnswerRarityDisplay } from "./answer-rarity.js";

describe("EF-01 [MATH] answer rarity display", () => {
  it("hides rarity when sample is under 30", () => {
    expect(computeAnswerRarityDisplay({ count: 2, totalSample: 29 })).toEqual({
      visible: false,
      percent: null,
      bits: null,
      label: null,
    });
  });

  it("computes log2(1/p) bits and percentage label when sample >= 30", () => {
    const res = computeAnswerRarityDisplay({ count: 6, totalSample: 100 });
    expect(res.visible).toBe(true);
    expect(res.percent).toBe(6);
    expect(res.bits).toBe(3.5); // log2(1/0.06) = 4.05 -> capped at 3.5
    expect(res.label).toBe("only 6% picked this, so it counted more");
  });
});

