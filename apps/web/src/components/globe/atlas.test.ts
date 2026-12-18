import { describe, expect, it } from "vitest";
import { rankings, secret, type Question } from "./atlas";
describe("Globe", () => {
  it("compares only regions with five public results and personal answers", () => {
    const qs: Question[] = [50, 50, 90, 70, 40].map((agreement, i) => ({
      position: i + 1,
      prompt: "",
      labels: ["A", "B"],
      mine: 0,
      regions: ["IN", "DE"].map((code) => ({
        code,
        coords: [0, 0],
        shares: [agreement, 100 - agreement],
        winners: [0],
        agreement: code === "IN" ? agreement : i === 4 ? null : 90,
      })),
    }));
    expect(rankings(qs)).toEqual([{ code: "IN", coords: [0, 0], score: 60 }]);
    expect(rankings(qs.slice(1))).toEqual([]);
  });
  it("keeps a shared puzzle throughout a drop and rotates it daily", () => {
    const a = secret("2026-12-18");
    expect(a).toEqual(secret("2026-12-18"));
    expect(a.code).not.toBe(secret("2026-12-19").code);
    expect(a.pattern).toHaveLength(4);
  });
});
