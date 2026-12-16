import { describe, it, expect } from "vitest";
import { extractValidYesterdayTwin } from "./yesterday-twin";

describe("U0.19 Home Yesterday's twin teaser validation", () => {
  it("returns null when history is empty or unauthenticated", () => {
    expect(extractValidYesterdayTwin(null)).toBeNull();
    expect(extractValidYesterdayTwin({ ok: false, items: [] })).toBeNull();
    expect(extractValidYesterdayTwin({ ok: true, items: [] })).toBeNull();
  });

  it("returns null for empty/placeholder guest values (0% / Somewhere nearby)", () => {
    expect(
      extractValidYesterdayTwin({
        ok: true,
        items: [
          {
            dropId: "drop-1",
            sharerPercentile: 0,
            twinCity: "Somewhere nearby",
            sharerTier: "Common",
          },
        ],
      })
    ).toBeNull();

    expect(
      extractValidYesterdayTwin({
        ok: true,
        items: [
          {
            dropId: "drop-1",
            sharerPercentile: 0,
            twinCity: "",
            sharerTier: "Common",
          },
        ],
      })
    ).toBeNull();
  });

  it("returns the teaser data only when a real sealed result exists", () => {
    expect(
      extractValidYesterdayTwin({
        ok: true,
        items: [
          {
            dropId: "drop-1",
            sharerPercentile: 84.4,
            twinCity: "IN-MH",
            sharerTier: "Rare",
          },
        ],
      })
    ).toEqual({
      percentile: 84,
      twinCity: "IN-MH",
      tier: "Rare",
    });
  });
});

