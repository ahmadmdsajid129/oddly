import { describe, it, expect } from "vitest";
import { formatCountBucket, formatLiveStatsLabel } from "./live-stats.js";

describe("D10 live-stats bucket formatting (RT-04)", () => {
  it("hides exact counts below 20 and shows Be among the first today", () => {
    expect(formatCountBucket(0)).toBe("");
    expect(formatCountBucket(19)).toBe("");
    expect(formatLiveStatsLabel({ playedToday: 12, hereNow: 4 })).toEqual({
      isEarly: true,
      text: "Be among the first today",
      playedLabel: null,
      hereLabel: null,
    });
  });

  it("shows exact integers between 20 and 99", () => {
    expect(formatCountBucket(20)).toBe("20");
    expect(formatCountBucket(37)).toBe("37");
    expect(formatCountBucket(99)).toBe("99");
  });

  it("rounds to nearest 5 between 100 and 999", () => {
    expect(formatCountBucket(100)).toBe("100");
    expect(formatCountBucket(142)).toBe("140");
    expect(formatCountBucket(143)).toBe("145");
    expect(formatCountBucket(998)).toBe("1k");
  });

  it("formats 1,000+ in 1.2k style and combines played today with here now", () => {
    expect(formatCountBucket(1000)).toBe("1k");
    expect(formatCountBucket(1240)).toBe("1.2k");
    expect(formatCountBucket(1284)).toBe("1.3k");
    expect(formatLiveStatsLabel({ playedToday: 1284, hereNow: 37 })).toEqual({
      isEarly: false,
      text: "1.3k played today · 37 here now",
      playedLabel: "1.3k played today",
      hereLabel: "37 here now",
    });
    expect(formatLiveStatsLabel({ playedToday: 245, hereNow: 8 })).toEqual({
      isEarly: false,
      text: "245 played today",
      playedLabel: "245 played today",
      hereLabel: null,
    });
  });
});

