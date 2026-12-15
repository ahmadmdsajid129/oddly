import { describe, it, expect } from "vitest";
import {
  PRESENCE_WINDOW_MS,
  recordPresencePing,
  readPresenceCounts,
} from "./presence.js";

function createInMemoryRedis() {
  const zsets = new Map<string, Map<string, number>>();
  const kv = new Map<string, string>();

  return {
    async zadd(key: string, score: number | string, member: string) {
      let map = zsets.get(key);
      if (!map) {
        map = new Map();
        zsets.set(key, map);
      }
      map.set(member, Number(score));
      return 1;
    },
    async expire() {
      return 1;
    },
    async zremrangebyscore(key: string, _min: string | number, max: string | number) {
      const map = zsets.get(key);
      if (!map) return 0;
      const maxNum = Number(max);
      let removed = 0;
      for (const [m, s] of map.entries()) {
        if (s <= maxNum) {
          map.delete(m);
          removed++;
        }
      }
      return removed;
    },
    async zcard(key: string) {
      return zsets.get(key)?.size ?? 0;
    },
    async get(key: string) {
      return kv.get(key) ?? null;
    },
    async set(key: string, val: string) {
      kv.set(key, val);
      return "OK" as const;
    },
    clearCache() {
      kv.clear();
    },
  };
}

describe("RT-03 interim HTTP presence", () => {
  it("counts distinct active sessions and expires entries older than 60s", async () => {
    const mockRedis = createInMemoryRedis();
    const t0 = 1_700_000_000_000;

    await recordPresencePing(mockRedis as never, "everyday", "sess-a", t0);
    await recordPresencePing(mockRedis as never, "everyday", "sess-b", t0 + 10_000);
    await recordPresencePing(mockRedis as never, "everyday", "sess-a", t0 + 15_000);

    const res1 = await readPresenceCounts(mockRedis as never, ["everyday", "memes"], t0 + 20_000);
    expect(res1.lanes.everyday).toBe(2);
    expect(res1.lanes.memes).toBe(0);
    expect(res1.total_here_now).toBe(2);

    // Clear 5s cache and advance past 60s from sess-a (t0 + 15s + 60s + 1ms)
    mockRedis.clearCache();
    const res2 = await readPresenceCounts(
      mockRedis as never,
      ["everyday", "memes"],
      t0 + 15_000 + PRESENCE_WINDOW_MS + 1
    );
    expect(res2.lanes.everyday).toBe(0);
    expect(res2.total_here_now).toBe(0);
  });

  it("serves cached counts within the 5-second window", async () => {
    const mockRedis = createInMemoryRedis();
    const t0 = 1_700_000_000_000;
    await recordPresencePing(mockRedis as never, "everyday", "sess-1", t0);

    const first = await readPresenceCounts(mockRedis as never, ["everyday"], t0 + 1000);
    expect(first.lanes.everyday).toBe(1);

    // Second session joins while cache is warm
    await recordPresencePing(mockRedis as never, "everyday", "sess-2", t0 + 2000);
    const second = await readPresenceCounts(mockRedis as never, ["everyday"], t0 + 2000);
    expect(second.lanes.everyday).toBe(1);
    expect(second.cached_at).toBe(first.cached_at);
  });
});

