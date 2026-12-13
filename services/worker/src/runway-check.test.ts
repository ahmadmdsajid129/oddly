/**
 * @file runway-check.test.ts
 * @package @oddly/worker
 *
 * Unit tests for Phase D2 (D2.04) Runway Check scheduled job.
 */

import { describe, expect, it, vi } from "vitest";
import { checkLaneRunway, type RunwayCheckDeps } from "./jobs/runway-check.job.js";

describe("Phase D2 (D2.04): Lane Runway Check Job", () => {
  it("fires a warning alert when an open lane has fewer than 7 days of Drops queued", async () => {
    const warn = vi.fn();
    const mockDb: RunwayCheckDeps = {
      lane: {
        findMany: vi.fn().mockResolvedValue([
          { id: "lane-1", slug: "everyday" },
          { id: "lane-2", slug: "memes" },
        ]),
      },
      drop: {
        count: vi.fn().mockImplementation(async ({ where }) => {
          return where.lane_id === "lane-1" ? 10 : 4;
        }),
      },
    };

    const res = await checkLaneRunway(mockDb, {
      minDays: 7,
      now: new Date("2026-12-13T02:00:00.000Z"),
      logger: { warn, info: vi.fn() },
    });

    expect(res.ok).toBe(true);
    expect(res.checkedLanes).toBe(2);
    expect(res.warnings).toEqual([{ laneSlug: "memes", queuedDays: 4, minRequired: 7 }]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain("RUNWAY_LOW_WARNING");
    expect(warn.mock.calls[0]?.[0]).toContain("memes");
  });

  it("stays silent when all open lanes have >= 7 days of Drops queued", async () => {
    const warn = vi.fn();
    const mockDb: RunwayCheckDeps = {
      lane: {
        findMany: vi.fn().mockResolvedValue([
          { id: "lane-1", slug: "everyday" },
          { id: "lane-2", slug: "memes" },
        ]),
      },
      drop: {
        count: vi.fn().mockResolvedValue(7),
      },
    };

    const res = await checkLaneRunway(mockDb, {
      minDays: 7,
      now: new Date("2026-12-13T02:00:00.000Z"),
      logger: { warn, info: vi.fn() },
    });

    expect(res.ok).toBe(true);
    expect(res.warnings).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });
});

