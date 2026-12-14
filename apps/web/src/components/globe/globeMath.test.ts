import { describe, expect, it } from "vitest";
import {
  subsolarPoint,
  distanceKm,
  approxLocalTime,
  aggregatePinCounts,
} from "./globeMath";
import type { GlobeArc } from "@oddly/api-client";

describe("Twin Globe Pure Math Helpers", () => {
  it("[MATH] distanceKm computes Mumbai to Berlin around 6,300 km", () => {
    const mumbai: [number, number] = [19.076, 72.8777];
    const berlin: [number, number] = [52.52, 13.405];
    const dist = distanceKm(mumbai, berlin);
    expect(dist).toBeGreaterThan(6150);
    expect(dist).toBeLessThan(6450);
  });

  it("[MATH] subsolarPoint at 12:00 UTC on March equinox has lng ~0° and lat near 0°", () => {
    const equinoxNoon = new Date("2026-03-21T12:00:00.000Z");
    const pt = subsolarPoint(equinoxNoon);
    expect(Math.abs(pt.lng)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(pt.lat)).toBeLessThanOrEqual(1.5);
  });

  it("[MATH] approxLocalTime formats longitude-derived local time with tilde/about prefix", () => {
    const utcNoon = new Date("2026-06-15T12:00:00.000Z");
    // +75° -> UTC+5 -> 5:00 pm
    expect(approxLocalTime(utcNoon, 75)).toBe("about 5:00 pm there");
    // +15° -> UTC+1 -> 1:00 pm
    expect(approxLocalTime(utcNoon, 15)).toBe("about 1:00 pm there");
  });

  it("[MATH] aggregatePinCounts sums counts per region and caps labeled pins at 12", () => {
    const arcs: GlobeArc[] = Array.from({ length: 14 }, (_, i) => ({
      id: `a-${i}`,
      from_region: "Hub",
      from_coords: [20, 78],
      to_region: `Region-${i + 1}`,
      to_coords: [10 + i, 20 + i],
      count: (i + 1) * 10,
    }));

    const { allPins, labeledPins } = aggregatePinCounts(arcs, 12);
    expect(allPins.length).toBe(15);
    expect(labeledPins.length).toBe(12);
    expect(labeledPins[0]?.name).toBe("Hub");
    expect(labeledPins[0]?.count).toBe(1050); // 10+20+...+140
  });
});

