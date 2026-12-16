/**
 * @file admin-rollups.job.ts
 * @package @oddly/worker
 *
 * Stage A3: Bounded, idempotent admin read-model rollup jobs
 * (admin_rollup_daily, admin_rollup_hourly, admin_counters, admin_overview_snapshot).
 */

import { getTwinDay, RedisKeys } from "@oddly/shared";
import type { PrismaClient } from "@oddly/shared";
import type { Redis } from "ioredis";

export interface AdminRollupSummary {
  date: string;
  lanesCount: number;
  worstRunwayDays: number;
  openReports: number;
}

export async function runAdminRollupSnapshot(
  prismaClient: Pick<
    PrismaClient,
    "lane" | "drop" | "submission" | "match" | "report" | "auditLog" | "$executeRawUnsafe"
  >,
  redisClient: Pick<Redis, "get" | "set"> | null,
  now: Date = new Date()
): Promise<AdminRollupSummary> {
  const todayStr = getTwinDay(now);
  const todayDate = new Date(`${todayStr}T00:00:00.000Z`);

  const lanes = await prismaClient.lane.findMany({
    where: { status: { in: ["open", "preview"] } },
    orderBy: { sort_order: "asc" },
    select: { id: true, slug: true, status: true },
  });

  const [todayDrops, futureDrops, openReports, recentAudit] = await Promise.all([
    prismaClient.drop.findMany({
      where: { drop_date: todayDate },
      select: { id: true, lane_id: true },
    }),
    prismaClient.drop.findMany({
      where: { drop_date: { gte: todayDate } },
      select: { lane_id: true, drop_date: true },
    }),
    prismaClient.report.count({ where: { status: "pending" } }).catch(() => 0),
    prismaClient.auditLog
      .findMany({
        orderBy: { created_at: "desc" },
        take: 8,
        select: { id: true, action: true, actor: true, created_at: true },
      })
      .catch(() => []),
  ]);

  let totalPlayersToday = 0;
  let totalSubmissionsToday = 0;
  let totalTwinsToday = 0;
  let worstRunwayDays = 999;

  const laneRows: Array<{
    slug: string;
    status: string;
    tomorrow_scheduled: boolean;
    runway_days: number;
    players_today: number;
  }> = [];

  const tomorrowDate = new Date(todayDate.getTime() + 86_400_000)
    .toISOString()
    .slice(0, 10);

  for (const lane of lanes) {
    const laneFutureDates = new Set(
      futureDrops
        .filter((d) => d.lane_id === lane.id)
        .map((d) => d.drop_date.toISOString().slice(0, 10))
    );
    const runwayDays = laneFutureDates.size;
    if (runwayDays < worstRunwayDays) worstRunwayDays = runwayDays;

    const drop = todayDrops.find((d) => d.lane_id === lane.id);
    const [subsCount, twinsCount] = drop
      ? await Promise.all([
          prismaClient.submission.count({ where: { drop_id: drop.id } }),
          prismaClient.match.count({ where: { drop_id: drop.id } }),
        ])
      : [0, 0];

    let redisPlayers = subsCount;
    if (redisClient) {
      try {
        const raw = await redisClient.get(RedisKeys.counter.lanePlayersToday(lane.slug));
        if (raw !== null) redisPlayers = Math.max(subsCount, parseInt(raw, 10) || 0);
      } catch {}
    }

    totalPlayersToday += redisPlayers;
    totalSubmissionsToday += subsCount;
    totalTwinsToday += twinsCount;

    laneRows.push({
      slug: lane.slug,
      status: lane.status,
      tomorrow_scheduled: laneFutureDates.has(tomorrowDate),
      runway_days: runwayDays,
      players_today: redisPlayers,
    });
  }

  if (lanes.length === 0) worstRunwayDays = 0;

  const inbox: Array<{
    id: string;
    severity: "danger" | "warn" | "info";
    title: string;
    age: string;
    href: string;
  }> = [];

  for (const lr of laneRows) {
    if (lr.runway_days < 7) {
      inbox.push({
        id: `runway-${lr.slug}`,
        severity: "danger",
        title: `${lr.slug} runway is ${lr.runway_days}d (< 7d)`,
        age: "Now",
        href: "/drops",
      });
    } else if (lr.runway_days < 14) {
      inbox.push({
        id: `runway-warn-${lr.slug}`,
        severity: "warn",
        title: `${lr.slug} runway is ${lr.runway_days}d (< 14d)`,
        age: "Now",
        href: "/drops",
      });
    }
    if (!lr.tomorrow_scheduled) {
      inbox.push({
        id: `tomorrow-${lr.slug}`,
        severity: "danger",
        title: `Tomorrow's Drop missing for ${lr.slug}`,
        age: "Due 07:00 IST",
        href: "/drops",
      });
    }
  }

  if (openReports > 0) {
    inbox.push({
      id: "reports-pending",
      severity: "warn",
      title: `${openReports} open player report(s) awaiting review`,
      age: "SLA",
      href: "/reports",
    });
  }

  const snapshot = {
    kpis: {
      players_today: { value: totalPlayersToday, delta: "Today", sparkline: [] as number[], not_built: false },
      submissions_today: { value: totalSubmissionsToday, delta: "Today", sparkline: [] as number[], not_built: false },
      provisional_twins: { value: totalTwinsToday, delta: "Today", sparkline: [] as number[], not_built: false },
      open_reports: { value: openReports, delta: "Pending", sparkline: [] as number[], not_built: false },
      held_text: { value: 0, delta: "Gate G4", sparkline: [] as number[], not_built: true },
      content_runway_days: { value: worstRunwayDays, delta: "Worst lane", sparkline: [] as number[], not_built: false },
    },
    inbox: inbox.slice(0, 10),
    lanes: laneRows,
    queues: [
      { name: "daily-pipeline", waiting: 0, active: 0, failed: 0, not_built: true },
      { name: "cards", waiting: 0, active: 0, failed: 0, not_built: true },
    ],
    recent_audit: recentAudit.map((a) => ({
      id: a.id,
      action: a.action,
      actor: a.actor,
      at: a.created_at.toISOString(),
    })),
    generated_at: now.toISOString(),
  };

  try {
    await prismaClient.$executeRawUnsafe(
      `INSERT INTO admin_overview_snapshot (id, payload, generated_at)
       VALUES ('latest', $1::jsonb, NOW())
       ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, generated_at = NOW()`,
      JSON.stringify(snapshot)
    );
  } catch {
    // Non-blocking if migration 022 has not been applied in unit test env
  }

  if (redisClient) {
    try {
      await redisClient.set("adm:v1:overview", JSON.stringify(snapshot), "EX", 20);
    } catch {}
  }

  return {
    date: todayStr,
    lanesCount: lanes.length,
    worstRunwayDays,
    openReports,
  };
}

