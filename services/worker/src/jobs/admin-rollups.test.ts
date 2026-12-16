import { describe, it, expect, vi } from "vitest";
import { runAdminRollupSnapshot } from "./admin-rollups.job.js";

describe("Stage A3 runAdminRollupSnapshot", () => {
  it("computes bounded lane runway, submissions, and writes snapshot + Redis key", async () => {
    const redisSet = vi.fn(async () => "OK");
    const execRaw = vi.fn(async () => 1);
    const mockPrisma = {
      lane: {
        findMany: vi.fn(async () => [{ id: "l1", slug: "everyday", status: "open" }]),
      },
      drop: {
        findMany: vi.fn(async ({ where }: { where: { drop_date: unknown } }) => {
          if (where.drop_date instanceof Date) return [{ id: "d1", lane_id: "l1" }];
          return [
            { lane_id: "l1", drop_date: new Date("2026-12-16T00:00:00.000Z") },
            { lane_id: "l1", drop_date: new Date("2026-12-17T00:00:00.000Z") },
          ];
        }),
      },
      submission: { count: vi.fn(async () => 42) },
      match: { count: vi.fn(async () => 20) },
      $queryRaw: vi.fn(async () => [{ total: BigInt(1) }]),
      auditLog: { findMany: vi.fn(async () => []) },
      $executeRawUnsafe: execRaw,
    };

    const res = await runAdminRollupSnapshot(
      mockPrisma as never,
      { get: vi.fn(async () => "45"), set: redisSet } as never,
      new Date("2026-12-16T02:00:00.000Z")
    );

    expect(res.lanesCount).toBe(1);
    expect(res.worstRunwayDays).toBe(2);
    expect(res.openReports).toBe(1);
    expect(execRaw).toHaveBeenCalledTimes(1);
    expect(redisSet).toHaveBeenCalledWith("adm:v1:overview", expect.any(String), "EX", 20);
  });
});

