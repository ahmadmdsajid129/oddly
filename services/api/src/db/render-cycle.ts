import { dropClosesAt, dropOpensAt, todayDropDate } from "@oddly/shared";
import { prisma } from "./client.js";
import { redis } from "../lib/redis.js";

// Only the Render web service without a dedicated worker runs this loop.
export async function openScheduled(now = new Date()) {
  const day = todayDropDate(now);
  const rows = await prisma.drop.findMany({
    where: { drop_date: new Date(day), status: { in: ["live", "pending"] },
      lane: { status: "open" }, pairing_locked_at: null },
    select: { id: true, opens_at: true, closes_at: true, status: true,
      _count: { select: { questions: true, submissions: true } } },
  });
  const active = [];
  for (const row of rows) {
    if (row._count.questions !== 5 || row.opens_at > now) continue;
    const end = dropClosesAt(day);
    // Only extend the old seeded 07:00–23:59:59 IST window.
    const legacy = +row.opens_at === +dropOpensAt(day) &&
      Math.floor((+end - +row.closes_at) / 1000) === 7 * 3600;
    if (!legacy && row.closes_at < now) continue;
    if (legacy || row.status === "pending") {
      await prisma.drop.updateMany({
        where: { id: row.id, status: row.status, pairing_locked_at: null, closes_at: row.closes_at },
        data: { status: "live", ...(legacy ? { closes_at: end } : {}) },
      });
    }
    if (row._count.submissions >= 2) active.push(row.id);
  }
  return active;
}

export async function runCycle(now = new Date()) {
  const active = await openScheduled(now);
  const day = new Date(todayDropDate(now));
  const due = await prisma.drop.findMany({
    where: { drop_date: { lt: day, gte: new Date(+day - 7 * 86400000) },
      closes_at: { lt: now }, status: { in: ["live", "closed"] },
      OR: [{ status: "live" }, { pairing_locked_at: null, submissions: { some: {} } }] },
    orderBy: { drop_date: "asc" }, select: { id: true },
  });
  // Render runs tsx. Load processors only, never the standalone queue bootstrap.
  const { PipelineWorker } = require("@oddly/worker/src/workers/pipeline.worker.ts");
  const { ProvisionalRefreshWorker } = require("@oddly/worker/src/provisional.worker.ts");
  for (const row of due) {
    try {
      await PipelineWorker.executeMatchFinal(redis, row.id, { concurrency: 1 });
      await prisma.drop.updateMany({ where: { id: row.id, status: "live" }, data: { status: "closed" } });
    } catch (error) {
      console.error("[Oddly] Final pairing will retry", row.id, error);
    }
  }
  for (const dropId of active) {
    if (todayDropDate() !== todayDropDate(now)) break;
    await ProvisionalRefreshWorker.runSweep({ dropId, dropDate: day });
  }
}
