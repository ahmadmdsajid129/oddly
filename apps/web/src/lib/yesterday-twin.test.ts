import { it, expect } from "vitest";
import { previousDrop, extractValidYesterdayTwin as validate } from "./yesterday-twin";
const day = "2026-12-16";
const match = {
  is_mutual: true,
  is_provisional: false,
  matched_picks: 5,
  total_picks: 5,
  twin_region: "IN",
  pick_matches: Array(5).fill({ matched: true }),
  sharerPercentile: 67,
};
it("changes yesterday at 7am IST", () => {
  expect(previousDrop(new Date("2026-12-17T01:29:59Z"))).toBe("2026-12-15");
  expect(previousDrop(new Date("2026-12-17T01:30:00Z"))).toBe(day);
});
it("shows exact shared picks independently of oddness", () => {
  expect(validate(day, day, match)).toEqual({ count: 5, region: "India" });
  expect(validate(day, day, { ...match, twin_region: "Hidden" })?.region).toBeUndefined();
});
it("hides stale, unavailable and one-sided results", () => {
  expect(validate("2026-12-15", day, match)).toBeNull();
  for (const m of [
    null,
    { ...match, is_mutual: false },
    { ...match, is_provisional: true },
    { ...match, matched_picks: 4 },
    { ...match, pick_matches: [] },
  ])
    expect(validate(day, day, m)).toBeNull();
});
