/**
 * @file lane-counter-reconcile.job.ts
 * @package @oddly/worker
 *
 * RT-02: Nightly reconciliation of per-lane "played today" Redis counters
 * against the authoritative PostgreSQL submission count.
 */

import type { Redis } from "ioredis";
import { getTwinDay, RedisKeys } from "@oddly/shared";
import type { PrismaClient } from "@oddly/shared";

export interface LaneReconcileResult {
  date: string;
  reconciled: Array<{ slug: string; previous: number | null; dbCount: number }>;
}

export async function reconcileLanePlayersToday(
  prismaClient: Pick<PrismaClient, "lane" | "drop" | "submission">,
  redisClient: Pick<Redis, "get" | "set">,
  now: Date = new Date()
): Promise<LaneReconcileResult> {
  const todayStr = getTwinDay(now);
  const todayDate = new Date(`${todayStr}T00:00:00.000Z`);

  const lanes = await prismaClient.lane.findMany({
    where: { status: { in: ["open", "preview"] } },
    select: { id: true, slug: true },
  });

  const reconciled: LaneReconcileResult["reconciled"] = [];

  for (const lane of lanes) {
    const drop = await prismaClient.drop.findFirst({
      where: { lane_id: lane.id, drop_date: todayDate },
      select: { id: true },
    });

    const dbCount = drop
      ? await prismaClient.submission.count({ where: { drop_id: drop.id } })
      : 0;

    const key = RedisKeys.counter.lanePlayersToday(lane.slug);
    const prevRaw = await redisClient.get(key);
    const previous = prevRaw !== null ? parseInt(prevRaw, 10) : null;

    await redisClient.set(key, String(dbCount), "EX", 172800);
    reconciled.push({ slug: lane.slug, previous, dbCount });
  }

  return { date: todayStr, reconciled };
}

