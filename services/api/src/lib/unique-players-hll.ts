/**
 * @file unique-players-hll.ts
 * @package @oddly/api
 *
 * RT-09: Unique players over a time window using Redis HyperLogLog
 * (PFADD / PFCOUNT) instead of unbounded sets (product.md §21).
 */

import { RedisKeys } from "@oddly/shared";

export interface HllRedisClient {
  pfadd(key: string, ...elements: string[]): Promise<number>;
  pfcount(...keys: string[]): Promise<number>;
  expire(key: string, seconds: number): Promise<number>;
}

export async function recordUniquePlayerHll(
  redisClient: HllRedisClient,
  playerId: string,
  dayStr: string
): Promise<void> {
  const key = RedisKeys.hll.uniquePlayers(dayStr);
  await redisClient.pfadd(key, playerId);
  await redisClient.expire(key, 60 * 60 * 24 * 35); // Keep 35 days for 7d/30d windows
}

export async function getUniquePlayersWindowCount(
  redisClient: Pick<HllRedisClient, "pfcount">,
  dayStrs: string[]
): Promise<number> {
  if (dayStrs.length === 0) return 0;
  const keys = dayStrs.map((d) => RedisKeys.hll.uniquePlayers(d));
  return redisClient.pfcount(...keys);
}

