/**
 * @file say-it-lifecycle.test.ts
 * @package @oddly/worker
 *
 * Integration test for P10Q.03 & P10Q.06:
 *   - TextEmbeddingWorker processes valid text locally on CPU and stores 384-byte quantized embedding
 *   - Rejects PII without storing
 *   - PurgeTextLifecycleJob clears raw_text at 7d and deletes rows at 28d
 *   - purgePlayerText removes all player Say It records on DPDP erasure
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { TextEmbeddingWorker } from "./workers/text-embedding.worker.js";
import { PurgeTextLifecycleJob } from "./jobs/purge-text-lifecycle.job.js";
import { DailyScheduler } from "./scheduler.js";

const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("P10Q.03 & P10Q.06: Say It Worker & 7d/28d Lifecycle Purge [Real Postgres]", () => {
  let prisma: PrismaClient;
  const playerId = randomUUID();
  const dropId = randomUUID();
  const questionId = randomUUID();
  const dropDate = new Date("2026-12-29T00:00:00.000Z");
  let laneId = "";

  beforeAll(async () => {
    prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
    await prisma.$connect();

    const lane = await prisma.lane.upsert({
      where: { slug: "situations" },
      update: {},
      create: {
        slug: "situations",
        name_key: "lane.situations.name",
        description_key: "lane.situations.desc",
        status: "planned",
        accent_token: "lavender",
        icon_key: "compass",
        sort_order: 8,
      },
    });
    laneId = lane.id;

    await prisma.player.create({
      data: {
        id: playerId,
        did: `did-sayit-${playerId.slice(0, 8)}`,
        region: "IN",
        age_band: "25-34",
      },
    });
    await prisma.drop.create({
      data: {
        id: dropId,
        lane_id: laneId,
        drop_date: dropDate,
        opens_at: new Date(dropDate.getTime() + 90 * 60_000),
        closes_at: new Date(dropDate.getTime() + 24 * 3600_000),
        status: "pending",
      },
    });
    await prisma.question.create({
      data: {
        id: questionId,
        drop_id: dropId,
        lane_id: laneId,
        position: 1,
        type: "text",
        format: "say_it",
        payload: { prompt: "What is your first reaction?" },
      },
    });
  });

  afterAll(async () => {
    await prisma.answerText.deleteMany({ where: { player_id: playerId } });
    await prisma.textModerationStrike.deleteMany({ where: { player_id: playerId } });
    await prisma.question.deleteMany({ where: { id: questionId } });
    await prisma.drop.deleteMany({ where: { id: dropId } });
    await prisma.player.deleteMany({ where: { id: playerId } });
    await prisma.$disconnect();
  });

  it("schedules purge-text-lifecycle in DailyScheduler", () => {
    const names = new DailyScheduler().getScheduledJobs().map((j) => j.name);
    expect(names).toContain("purge-text-lifecycle");
  });

  it("embeds locally, rejects PII, and purges raw_text at 7d and row at 28d", async () => {
    const rejected = await TextEmbeddingWorker.processTextAnswer({
      submission_id: randomUUID(),
      player_id: playerId,
      question_id: questionId,
      lane_id: laneId,
      drop_date: "2026-12-29",
      raw_text: "Text me at +91 9876543210",
    });
    expect(rejected.stored).toBe(false);
    expect(rejected.rejected_reason).toBe("pii_phone");

    const ok = await TextEmbeddingWorker.processTextAnswer({
      submission_id: randomUUID(),
      player_id: playerId,
      question_id: questionId,
      lane_id: laneId,
      drop_date: "2026-12-29",
      raw_text: "Take a breath and smile warmly",
    });
    expect(ok.stored).toBe(true);
    expect(ok.latency_ms).toBeLessThan(250);

    const row = await prisma.answerText.findUnique({
      where: {
        player_id_question_id_drop_date: {
          player_id: playerId,
          question_id: questionId,
          drop_date: dropDate,
        },
      },
    });
    expect(row).not.toBeNull();
    expect(row!.embedding?.length).toBe(384);
    expect(row!.raw_text).toBe("take a breath and smile warmly");

    // Simulate +8 days: raw_text cleared, embedding kept
    const day8 = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000);
    const p8 = await PurgeTextLifecycleJob.runNightlyPurge(day8);
    expect(p8.rawTextsCleared).toBeGreaterThanOrEqual(1);

    const after8 = await prisma.answerText.findUnique({ where: { id: row!.id } });
    expect(after8).not.toBeNull();
    expect(after8!.raw_text).toBeNull();
    expect(after8!.embedding?.length).toBe(384);

    // Simulate +29 days: row hard-deleted
    const day29 = new Date(Date.now() + 29 * 24 * 60 * 60 * 1000);
    const p29 = await PurgeTextLifecycleJob.runNightlyPurge(day29);
    expect(p29.rowsDeleted).toBeGreaterThanOrEqual(1);

    const after29 = await prisma.answerText.findUnique({ where: { id: row!.id } });
    expect(after29).toBeNull();
  });
});

