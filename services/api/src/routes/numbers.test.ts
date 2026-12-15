import { describe, it, expect } from "vitest";
import { filterKAnonymousRegions } from "./numbers.js";

describe("EF-09 [LAW] public numbers k >= 20 region filter", () => {
  it("excludes regions with fewer than 20 players", () => {
    const input = [
      { region: "IN-MH", count: 45 },
      { region: "IN-KA", count: 20 },
      { region: "IN-GA", count: 19 },
      { region: "DE-BE", count: 3 },
    ];
    expect(filterKAnonymousRegions(input)).toEqual([
      { region: "IN-MH", count: 45 },
      { region: "IN-KA", count: 20 },
    ]);
  });
});

