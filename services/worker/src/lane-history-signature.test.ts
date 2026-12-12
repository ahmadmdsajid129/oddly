/**
 * @file lane-history-signature.test.ts
 * @package @oddly/worker
 *
 * Integration test for P10N.02 & D1.02:
 *   - Verifies DailyScheduler includes "history-signature"
 *   - Verifies processPipelineJob({ name: "history-signature" }) triggers UpdateLaneHistorySignatureJob
 *   - Verifies 32-byte BitMinHash signature upsert is idempotent across reruns
 *   - Verifies purgePlayerSignatures removes all signatures for a player
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { DailyScheduler } from "./scheduler.js";
import { processPipelineJob, UpdateLaneHistorySignatureJob } from "./index.js";

const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("P10N.02 / D1.02: 28-day BitMinHash history signature job", () => {
  let prisma: PrismaClient;
  const dropDate1 = new Date("2026-12-27T00:00:00.000Z");
  const dropDate2 = new Date("2026-12-28T00:00:00.000Z");
  const targetDate = new Date("2026-12-28T12:00:00.000Z");
  const dropId1 = randomUUID();
  const dropId2 = randomUUID();
  const playerId = randomUUID();
  let laneId = "";

  beforeAll(async () => {
    prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
    await prisma.$connect();

    const lane = await prisma.lane.upsert({
      where: { slug: "everyday" },
      update: {},
      create: {
        slug: "everyday",
        name_key: "lane.everyday.name",
        description_key: "lane.everyday.desc",
        status: "open",
        accent_token: "violet",
        icon_key: "sparkles",
        sort_order: 1,
      },
    });
    laneId = lane.id;

    await prisma.laneHistorySignature.deleteMany({ where: { player_id: playerId } });
    await prisma.submission.deleteMany({ where: { player_id: playerId } });
    await prisma.drop.deleteMany({ where: { id: { in: [dropId1, dropId2] } } });
    await prisma.player.deleteMany({ where: { id: playerId } });

    await prisma.player.create({
      data: {
        id: playerId,
        did: `did-hs-${playerId.slice(0, 8)}`,
        age_band: "25-34",
        region: "IN-KA",
      },
    });

    await prisma.drop.createMany({
      data: [
        {
          id: dropId1,
          lane_id: laneId,
          drop_date: dropDate1,
          opens_at: new Date(dropDate1.getTime() + 90 * 60_000),
          closes_at: new Date(dropDate1.getTime() + 24 * 3600_000),
          status: "closed",
        },
        {
          id: dropId2,
          lane_id: laneId,
          drop_date: dropDate2,
          opens_at: new Date(dropDate2.getTime() + 90 * 60_000),
          closes_at: new Date(dropDate2.getTime() + 24 * 3600_000),
          status: "closed",
        },
      ],
    });

    await prisma.submission.createMany({
      data: [
        {
          player_id: playerId,
          drop_id: dropId1,
          lane_id: laneId,
          drop_date: dropDate1,
          request_id: randomUUID(),
          answers: [{ question_id: "q1", value: "A" }],
          is_synthetic: true,
        },
        {
          player_id: playerId,
          drop_id: dropId2,
          lane_id: laneId,
          drop_date: dropDate2,
          request_id: randomUUID(),
          answers: [{ question_id: "q2", value: "B" }],
          is_synthetic: true,
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.laneHistorySignature.deleteMany({ where: { player_id: playerId } });
    await prisma.submission.deleteMany({ where: { player_id: playerId } });
    await prisma.drop.deleteMany({ where: { id: { in: [dropId1, dropId2] } } });
    await prisma.player.deleteMany({ where: { id: playerId } });
    await prisma.$disconnect();
  });

  it("DailyScheduler schedules history-signature job", () => {
    const scheduler = new DailyScheduler();
    const names = scheduler.getScheduledJobs().map((j) => j.name);
    expect(names).toContain("history-signature");
  });

  it("aggregates a 32-byte BitMinHash signature idempotently via processPipelineJob and supports purge", async () => {
    const first = (await processPipelineJob({
      id: "job-hs-1",
      name: "history-signature",
      data: { targetDate: targetDate.toISOString(), laneId },
    } as never)) as { signaturesUpdated: number };

    expect(first.signaturesUpdated).toBeGreaterThanOrEqual(1);

    const row1 = await prisma.laneHistorySignature.findUnique({
      where: { player_id_lane_id: { player_id: playerId, lane_id: laneId } },
    });
    expect(row1).not.toBeNull();
    expect(row1!.signature.length).toBe(32);
    expect(row1!.days_active).toBe(2);

    // Re-running is idempotent and produces identical 32-byte signature
    await UpdateLaneHistorySignatureJob.runBatchAggregation(targetDate, laneId);
    const row2 = await prisma.laneHistorySignature.findUnique({
      where: { player_id_lane_id: { player_id: playerId, lane_id: laneId } },
    });
    expect(Buffer.compare(row1!.signature, row2!.signature)).toBe(0);
    expect(row2!.days_active).toBe(2);

    // Purge removes player signatures
    const purged = await UpdateLaneHistorySignatureJob.purgePlayerSignatures(playerId);
    expect(purged).toBe(1);
    const afterPurge = await prisma.laneHistorySignature.findUnique({
      where: { player_id_lane_id: { player_id: playerId, lane_id: laneId } },
    });
    expect(afterPurge).toBeNull();
  });
});
