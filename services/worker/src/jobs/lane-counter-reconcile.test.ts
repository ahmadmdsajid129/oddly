import { describe, it, expect, vi } from "vitest";
import { reconcileLanePlayersToday } from "./lane-counter-reconcile.job.js";
import { RedisKeys } from "@oddly/shared";

describe("RT-02 reconcileLanePlayersToday", () => {
  it("fixes a deliberately corrupted Redis counter to match the exact DB count", async () => {
    const redisStore = new Map<string, string>([
      [RedisKeys.counter.lanePlayersToday("everyday"), "99999"],
      [RedisKeys.counter.lanePlayersToday("memes"), "3"],
    ]);

    const mockRedis = {
      get: vi.fn(async (k: string) => redisStore.get(k) ?? null),
      set: vi.fn(async (k: string, v: string) => {
        redisStore.set(k, v);
        return "OK";
      }),
    };

    const mockPrisma = {
      lane: {
        findMany: vi.fn(async () => [
          { id: "lane-1", slug: "everyday" },
          { id: "lane-2", slug: "memes" },
        ]),
      },
      drop: {
        findFirst: vi.fn(async ({ where }: { where: { lane_id: string } }) =>
          where.lane_id === "lane-1" ? { id: "drop-1" } : { id: "drop-2" }
        ),
      },
      submission: {
        count: vi.fn(async ({ where }: { where: { drop_id: string } }) =>
          where.drop_id === "drop-1" ? 42 : 17
        ),
      },
    };

    const result = await reconcileLanePlayersToday(
      mockPrisma as never,
      mockRedis as never,
      new Date("2026-12-15T02:15:00.000Z")
    );

    expect(result.reconciled).toEqual([
      { slug: "everyday", previous: 99999, dbCount: 42 },
      { slug: "memes", previous: 3, dbCount: 17 },
    ]);
    expect(redisStore.get(RedisKeys.counter.lanePlayersToday("everyday"))).toBe("42");
    expect(redisStore.get(RedisKeys.counter.lanePlayersToday("memes"))).toBe("17");
  });
});

