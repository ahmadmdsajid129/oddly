import { describe, it, expect, vi } from "vitest";
import {
  recordUniquePlayerHll,
  getUniquePlayersWindowCount,
} from "./unique-players-hll.js";

describe("RT-09 HyperLogLog unique players", () => {
  it("records unique players with PFADD and aggregates multi-day windows with PFCOUNT", async () => {
    const sets = new Map<string, Set<string>>();
    const mockRedis = {
      pfadd: vi.fn(async (key: string, ...els: string[]) => {
        let s = sets.get(key);
        if (!s) {
          s = new Set();
          sets.set(key, s);
        }
        const before = s.size;
        for (const e of els) s.add(e);
        return s.size > before ? 1 : 0;
      }),
      pfcount: vi.fn(async (...keys: string[]) => {
        const union = new Set<string>();
        for (const k of keys) {
          for (const v of sets.get(k) ?? []) union.add(v);
        }
        return union.size;
      }),
      expire: vi.fn(async () => 1),
    };

    await recordUniquePlayerHll(mockRedis, "p-1", "2026-12-14");
    await recordUniquePlayerHll(mockRedis, "p-2", "2026-12-14");
    await recordUniquePlayerHll(mockRedis, "p-1", "2026-12-15");
    await recordUniquePlayerHll(mockRedis, "p-3", "2026-12-15");

    const day1 = await getUniquePlayersWindowCount(mockRedis, ["2026-12-14"]);
    const twoDays = await getUniquePlayersWindowCount(mockRedis, ["2026-12-14", "2026-12-15"]);

    expect(day1).toBe(2);
    expect(twoDays).toBe(3); // p-1 deduplicated across window
    expect(mockRedis.pfadd).toHaveBeenCalledTimes(4);
    expect(mockRedis.pfcount).toHaveBeenCalledTimes(2);
  });
});

