import { describe, expect, it } from "vitest";
import { promptFingerprint } from "./db/coincidence-library.js";
import { chatViolation } from "./db/chat-safety.js";
import { calculatePairSyncScore,calculateSyncScore, predictionBaseline } from "@oddly/shared";

describe("Phase one trust invariants", () => {
  it("deduplicates normalized prompt punctuation", () => {
    expect(promptFingerprint("Wait… you too?")).toBe(promptFingerprint("wait you too"));
  });
  it("screens normal conversation, Unicode, obfuscated and split contact attempts", () => {
    expect(chatViolation("That was a good puzzle!")).toBeNull();
    expect(chatViolation("my number is ९८७६५४३२१०")).not.toBeNull();
    expect(chatViolation("gram", ["insta"])).not.toBeNull();
    expect(chatViolation("654321", ["1234"])).not.toBeNull();
    expect(chatViolation("m a d a r c h o d")).not.toBeNull();
    expect(chatViolation("іnstagram")).not.toBeNull();
  });
  it("uses the guessed answer probability and a sparse-cohort fallback", () => {
    const choices = ["a", "b"],
      counts = [
        { value: "a", count: 80 },
        { value: "b", count: 20 },
      ];
    expect(predictionBaseline(choices, "a", counts)).toBeCloseTo(81 / 102);
    expect(predictionBaseline(choices, "b", counts)).toBeCloseTo(21 / 102);
    expect(predictionBaseline(choices, "a", [{ value: "a", count: 4 }])).toBe(0.5);
    expect(() => predictionBaseline(choices, "x", counts)).toThrow("INVALID_GUESS");
  });
  it("shows developing score and pools unequal directional samples correctly", () => {
    const summary = calculateSyncScore([
      { hit: true, baseline_p: 0.8 },
      { hit: false, baseline_p: 0.2 },
      { hit: null, baseline_p: 0.5 },
    ]);
    expect(summary).toMatchObject({
      total_rounds: 2,
      sync_score: 0.5,
      adjusted_score: 0,
      confidence: "developing",
    });
    expect(summary.accuracy_interval?.[0]).toBeLessThan(0.5);
    expect(calculateSyncScore([{ hit: false, baseline_p: 0 }]).baseline_score).toBe(0);
  });
  it("uses distinct day clusters for shared confidence",()=>{
    const pair=Array.from({length:5},(_,i)=>({hit:i%2===0,baseline_p:.5,cluster:"day-1"}));
    expect(calculatePairSyncScore(pair)).toMatchObject({confidence:"developing",adjusted_interval:null});
    const summary=calculatePairSyncScore(pair.map((r,i)=>({...r,cluster:"day-"+i})));
    expect(summary.confidence).toBe("established");
    expect(summary.adjusted_interval?.[0]).toBeLessThanOrEqual(summary.adjusted_score!);
    expect(summary.adjusted_interval?.[1]).toBeGreaterThanOrEqual(summary.adjusted_score!);
  });
});
