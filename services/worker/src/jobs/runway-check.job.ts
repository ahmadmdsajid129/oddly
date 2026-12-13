/**
 * @file runway-check.job.ts
 * @package @oddly/worker
 *
 * Phase D2 (D2.04): Daily Lane Runway Check Job.
 * Warns when any open lane has fewer than 7 days of approved/queued Drops.
 */

import { getTwinDay } from "@oddly/shared";
import { prisma as defaultPrisma } from "../db.js";

export interface RunwayWarning {
  laneSlug: string;
  queuedDays: number;
  minRequired: number;
}

export interface RunwayCheckResult {
  ok: true;
  checkedLanes: number;
  warnings: RunwayWarning[];
}

export interface RunwayCheckDeps {
  lane: {
    findMany: (args: { where: { status: string } }) => Promise<Array<{ id: string; slug: string }>>;
  };
  drop: {
    count: (args: {
      where: {
        lane_id: string;
        status: { in: string[] };
        drop_date: { gte: Date; lte: Date };
      };
    }) => Promise<number>;
  };
}

export async function checkLaneRunway(
  db: RunwayCheckDeps = defaultPrisma as unknown as RunwayCheckDeps,
  options: {
    minDays?: number;
    lookaheadDays?: number;
    now?: Date;
    logger?: Pick<Console, "warn" | "info">;
  } = {}
): Promise<RunwayCheckResult> {
  const minDays = options.minDays ?? 7;
  const lookaheadDays = options.lookaheadDays ?? 14;
  const now = options.now ?? new Date();
  const logger = options.logger ?? console;

  const todayStr = getTwinDay(now);
  const startDate = new Date(`${todayStr}T00:00:00.000Z`);
  const endDate = new Date(startDate.getTime() + lookaheadDays * 24 * 60 * 60 * 1000);

  const openLanes = await db.lane.findMany({ where: { status: "open" } });
  const warnings: RunwayWarning[] = [];

  for (const lane of openLanes) {
    const queuedDays = await db.drop.count({
      where: {
        lane_id: lane.id,
        status: { in: ["pending", "live"] },
        drop_date: { gte: startDate, lte: endDate },
      },
    });

    if (queuedDays < minDays) {
      warnings.push({
        laneSlug: lane.slug,
        queuedDays,
        minRequired: minDays,
      });
      logger.warn(
        `[RUNWAY_LOW_WARNING] Lane '${lane.slug}' has only ${queuedDays} days of Drops queued (minimum ${minDays} required).`
      );
    }
  }

  return {
    ok: true,
    checkedLanes: openLanes.length,
    warnings,
  };
}

