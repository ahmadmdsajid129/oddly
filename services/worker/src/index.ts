import { rollupDueContentEngagement, runContentIntelligence } from "@oddly/shared";
/**
 * @file index.ts
 * @package @oddly/worker
 *
 * Worker & Daily Pipeline Scheduler entry point (R1.1, R1.3).
 */

import {getTwinDay,offsetDate} from "@oddly/shared";
import { Redis } from "ioredis";
import { Worker, type Job } from "bullmq";
import { processRenderCardJob } from "./jobs/render-card.js";
import { DailyScheduler } from "./scheduler.js";
import { PipelineWorker } from "./workers/pipeline.worker.js";
import { ProvisionalRefreshWorker } from "./provisional.worker.js";
import { aggregateGlobeArcs } from "./workers/globe.worker.js";
import { UpdateLaneHistorySignatureJob } from "./jobs/lane-history-signature.job.js";
import { PurgeTextLifecycleJob } from "./jobs/purge-text-lifecycle.job.js";
import { SuperTwinJob } from "./jobs/super-twin.job.js";
import { CollectorBadgesJob } from "./jobs/collector-badges.job.js";
import { checkLaneRunway } from "./jobs/runway-check.job.js";
import { reconcileLanePlayersToday } from "./jobs/lane-counter-reconcile.job.js";
import { runAdminRollupSnapshot } from "./jobs/admin-rollups.job.js";
import { prisma } from "./db.js";
import { dlqManager } from "./dlq.js";
import { initSentry, captureExceptionSafe } from "@oddly/shared";

export * from "./clock.js";
export * from "./scheduler.js";
export * from "./workers/pairing.worker.js";
export * from "./workers/closure.worker.js";
export * from "./workers/pipeline.worker.js";
export * from "./workers/globe.worker.js";
export * from "./jobs/wilson-scoring.job.js";
export * from "./jobs/player-taste.job.js";
export * from "./jobs/notification-timing.job.js";
export * from "./workers/submit-persist.worker.js";
export * from "./jobs/persist-reconciliation.job.js";
export * from "./jobs/lane-history-signature.job.js";
export * from "./jobs/purge-text-lifecycle.job.js";
export * from "./jobs/super-twin.job.js";
export * from "./jobs/collector-badges.job.js";
export * from "./workers/text-embedding.worker.js";
export * from "./db.js";
export * from "./dlq.js";

const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
const SHUTDOWN_GRACE_MS = Number(process.env.SHUTDOWN_GRACE_MS) || 15000;

console.log("[Oddly Worker] Initializing worker service & daily pipeline...");

export const redis = new Redis(redisUrl, {
  maxRetriesPerRequest: null,
  lazyConnect: true,
  commandTimeout: 1000,
  connectTimeout: 2000,
  retryStrategy(times) {
    const delay = Math.min(times * 500, 2000);
    return delay;
  },
});

redis.on("error", (err) => {
  if (process.env.NODE_ENV !== "production") {
    // Suppress connection spam in local dev when Redis is not running
  } else {
    console.error("[Oddly Worker] Redis client error:", err.message);
  }
});

export const dailyScheduler = new DailyScheduler();
let cardWorker: Worker | null = null;
let pipelineWorker: Worker | null = null;
let isShuttingDown = false;

/**
 * BullMQ Dead Letter Queue Alert Hook & Quarantine Engine (R1.1, P9.15)
 */
export async function triggerDeadLetterAlert(job: Job | undefined, err: Error) {
  if (job) {
    return dlqManager.quarantineJob(job, err);
  }

  const alertPayload = {
    alert: "BULLMQ_DEAD_LETTER_EXHAUSTED",
    failedReason: err.message,
    timestamp: new Date().toISOString(),
  };

  console.error("[CRITICAL ALERT] BullMQ job exceeded max retries. Moved to DLQ:", JSON.stringify(alertPayload));
  return null;
}

/**
 * Processor for Daily Pipeline BullMQ Queue
 */
export async function processPipelineJob(job: Job): Promise<unknown> {
  console.log(`[Oddly Worker] Processing pipeline job: ${job.name} (${job.id})`);

  switch (job.name) {
    case "stage-drop":
      return PipelineWorker.executeStageDrop(redis);
    case "open-drop":
      return PipelineWorker.executeOpenDrop(redis);
    case "close-drop":
      return PipelineWorker.executeCloseDrop(redis,offsetDate(getTwinDay(new Date()),-1));
    case "match-final": {
      if (job.data?.dropId) {
        return PipelineWorker.executeMatchFinal(redis, job.data.dropId);
      }
      const drops = await prisma.drop.findMany({
        where: { status: { in: ["closed", "live"] }, closes_at: {lte:new Date()}, OR:[{pairing_locked_at:null},{batchRuns:{some:{status:{not:"completed"}}}}] },
        select: { id: true },
      });
      const results = [];
      for (const d of drops) {
        const res = await PipelineWorker.executeMatchFinal(redis, d.id);
        results.push(res);
      }
      return { finalMatches: results };
    }
    case "provisional-pairing": {
      if (job.data?.dropId) {
        return ProvisionalRefreshWorker.runSweep({
          dropId: job.data.dropId,
          dropDate: job.data.dropDate ? new Date(job.data.dropDate) : new Date(),
        });
      }
      const liveDrops = await prisma.drop.findMany({
        where: { status: "live" },
        select: { id: true, drop_date: true },
      });
      const results = [];
      for (const drop of liveDrops) {
        const sweepResult = await ProvisionalRefreshWorker.runSweep({
          dropId: drop.id,
          dropDate: drop.drop_date,
        });
        results.push({ dropId: drop.id, ...sweepResult });
      }
      return { provisionalRuns: results };
    }
    case "recap":
      return PipelineWorker.executeRecap(redis);
    case "globe-aggregation":
      return aggregateGlobeArcs();
    case "bonus-close":
      return PipelineWorker.executeBonusClose();
    case "history-signature":
      return UpdateLaneHistorySignatureJob.runBatchAggregation(
        job.data?.targetDate ? new Date(job.data.targetDate) : new Date(),
        job.data?.laneId
      );
    case "purge-text-lifecycle":
      return PurgeTextLifecycleJob.runNightlyPurge(
        job.data?.now ? new Date(job.data.now) : new Date()
      );
    case "super-twin":
      return SuperTwinJob.detectForDate(job.data?.dropDate??offsetDate(getTwinDay(new Date()),-1));
    case "bonus-open":
      return PipelineWorker.executeBonusOpen(job.data?.dropDate??offsetDate(getTwinDay(new Date()),-1));
    case "collector-badges":
      return CollectorBadgesJob.evaluateForDate(job.data?.dropDate);
    case "keep-expiry":
      return { expiredCount: await PipelineWorker.expireStaleKeeps(48) };
    case "runway-check":
      return checkLaneRunway();
    case "lane-counter-reconcile":
      return reconcileLanePlayersToday(prisma, redis);
    case "content-engagement":
      await rollupDueContentEngagement(prisma);
      return runContentIntelligence(prisma);
    case "admin-rollups":
      return runAdminRollupSnapshot(prisma, redis);
    default:
      console.warn(`[Oddly Worker] Unknown pipeline job type: ${job.name}`);
      return { skipped: true, reason: "unknown_job" };
  }
}

async function bootstrap() {
  try {
    await redis.connect();
    console.log("[Oddly Worker] Connected to Redis successfully.");
    dlqManager.setRedis(redis);

    // 1. Initialize BullMQ Daily Pipeline Scheduler
    dailyScheduler.initQueue(redis);
    await dailyScheduler.registerSchedules();
    console.log("[Oddly Worker] Daily pipeline cron schedules registered.");

    // 2. Start Cards rendering worker (concurrency: 4)
    cardWorker = new Worker("cards", processRenderCardJob, {
      connection: redis,
      concurrency: 4,
    });

    cardWorker.on("completed", (job) => {
      console.log(`[Oddly Worker] Card rendered for job ${job.id}`);
    });

    cardWorker.on("failed", (job, err) => {
      console.error(`[Oddly Worker] Card rendering failed for job ${job?.id}:`, err);
      if (job && job.attemptsMade >= (job.opts.attempts || 3)) {
        triggerDeadLetterAlert(job, err);
      }
    });

    // 3. Start Daily Pipeline worker (isolated queue, concurrency: 1 for sequential lifecycle transitions)
    pipelineWorker = new Worker("daily-pipeline", processPipelineJob, {
      connection: redis,
      concurrency: 1,
    });

    pipelineWorker.on("completed", (job) => {
      console.log(`[Oddly Worker] Pipeline job completed: ${job.name} (${job.id})`);
    });

    pipelineWorker.on("failed", (job, err) => {
      console.error(`[Oddly Worker] Pipeline job failed: ${job?.name} (${job?.id}):`, err);
      if (job && job.attemptsMade >= (job.opts.attempts || 3)) {
        triggerDeadLetterAlert(job, err);
      }
    });

    // 4. Sequential Boot Catch-up Check (R1.1)
    const catchupResult = await PipelineWorker.catchUpMissedSteps(redis);
    if (catchupResult.caughtUp) {
      console.log("[Oddly Worker] Successfully caught up missed pipeline steps:", catchupResult.stepsExecuted);
    }
  } catch (error) {
    console.warn(
      "[Oddly Worker] Redis connection deferred or offline. Starting idle worker:",
      (error as Error).message
    );
  }

  console.log("worker ready");
}

/**
 * Graceful Shutdown for Worker (R1.3)
 */
export async function shutdownWorker(signal = "SIGTERM"): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`[Oddly Worker] Received ${signal}. Draining queues and shutting down gracefully (grace: ${SHUTDOWN_GRACE_MS}ms)...`);

  const shutdownTimer = setTimeout(() => {
    console.warn("[Oddly Worker] Grace period exceeded. Forcing worker shutdown.");
    process.exit(1);
  }, SHUTDOWN_GRACE_MS);

  try {
    if (cardWorker) {
      await cardWorker.close();
    }
    if (pipelineWorker) {
      await pipelineWorker.close();
    }
    if (redis.status === "ready") {
      await redis.quit();
    }
    clearTimeout(shutdownTimer);
    console.log("[Oddly Worker] Worker queues cleanly drained. Goodbye.");
    if (process.env.NODE_ENV !== "test") {
      process.exit(0);
    }
  } catch (err) {
    console.error("[Oddly Worker] Error during graceful shutdown:", err);
    clearTimeout(shutdownTimer);
    if (process.env.NODE_ENV !== "test") {
      process.exit(1);
    }
  }
}

process.on("SIGTERM", () => shutdownWorker("SIGTERM"));
process.on("SIGINT", () => shutdownWorker("SIGINT"));

if (process.env.NODE_ENV !== "test") {
  initSentry({
    service: "worker",
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || "development",
  });
  bootstrap().catch(async (err) => {
    await captureExceptionSafe(err, { phase: "worker_bootstrap" });
    console.error("[Oddly Worker] Bootstrap fatal error:", err);
    process.exit(1);
  });
}
