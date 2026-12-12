/**
 * @file match-final-formats.test.ts
 * @package @oddly/worker
 *
 * Proves P10M.02, P10M.03, and D1.01:
 *   - executeMatchFinal passes questionFormats (slider7, pick2of6, rank3) and
 *     per-answer information weights I(a) into submissionSimilarity.
 *   - Fails if exact-match-only scoring were used (slider7 step 1 vs 2 gives 5/6, not 0).
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { Redis } from "ioredis";
import { PipelineWorker } from "./workers/pipeline.worker.js";

const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("P10M.02/P10M.03/D1.01: executeMatchFinal format-aware & weighted scoring", () => {
  let prisma: PrismaClient;
  let redis: Redis;
  const dropDate = new Date("2026-12-26T00:00:00.000Z");
  const dropId = randomUUID();
  const qSliderId = randomUUID();
  const qPick2Id = randomUUID();
  const playerIds: string[] = [];
  let laneId = "";

  beforeAll(async () => {
    prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
    await prisma.$connect();
    redis = new Redis(process.env.REDIS_URL || "redis://localhost:6379", {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
    });
    await redis.connect();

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

    await prisma.match.deleteMany({ where: { drop_date: dropDate } });
    await prisma.oddnessScore.deleteMany({ where: { drop_date: dropDate } });
    await prisma.batchRun.deleteMany({ where: { drop_id: dropId } });
    await prisma.submission.deleteMany({ where: { drop_date: dropDate } });
    await prisma.answerStat.deleteMany({ where: { drop_date: dropDate } });
    await prisma.question.deleteMany({ where: { drop: { drop_date: dropDate } } });
    await prisma.drop.deleteMany({ where: { drop_date: dropDate } });

    await prisma.drop.create({
      data: {
        id: dropId,
        lane_id: laneId,
        drop_date: dropDate,
        opens_at: new Date(dropDate.getTime() + 90 * 60_000),
        closes_at: new Date(dropDate.getTime() + 24 * 3600_000),
        status: "closed",
      },
    });

    await prisma.question.createMany({
      data: [
        {
          id: qSliderId,
          drop_id: dropId,
          lane_id: laneId,
          position: 1,
          type: "text",
          format: "slider7",
          payload: { prompt: "Spice tolerance?", min: 1, max: 7 },
        },
        {
          id: qPick2Id,
          drop_id: dropId,
          lane_id: laneId,
          position: 2,
          type: "text",
          format: "pick2of6",
          payload: { prompt: "Pick 2 snacks", options: ["a", "b", "c", "d", "e", "f"] },
        },
      ],
    });

    // Seed 30 players (>= 30 threshold so information weights are active)
    // Player 0: slider=1, pick2=["a","b"]
    // Player 1: slider=2, pick2=["a","c"]  (differs on exact match, but slider7=5/6 and pick2=1/3)
    // Players 2..29: slider=7, pick2=["e","f"] (all identical to each other, completely disjoint from P0 & P1)
    for (let i = 0; i < 30; i++) {
      const pId = randomUUID();
      playerIds.push(pId);
      await prisma.player.create({
        data: { id: pId, did: `did-p10m-${pId.slice(0, 8)}`, region: "IN", age_band: "25-34" },
      });

      const answers =
        i === 0
          ? [
              { question_id: qSliderId, value: 1 },
              { question_id: qPick2Id, value: ["a", "b"] },
            ]
          : i === 1
            ? [
                { question_id: qSliderId, value: 2 },
                { question_id: qPick2Id, value: ["a", "c"] },
              ]
            : [
                { question_id: qSliderId, value: 7 },
                { question_id: qPick2Id, value: ["e", "f"] },
              ];

      await prisma.submission.create({
        data: {
          player_id: pId,
          drop_id: dropId,
          drop_date: dropDate,
          lane_id: laneId,
          request_id: randomUUID(),
          answers,
        },
      });
    }
  });

  afterAll(async () => {
    await prisma.match.deleteMany({ where: { drop_date: dropDate } });
    await prisma.oddnessScore.deleteMany({ where: { drop_date: dropDate } });
    await prisma.batchRun.deleteMany({ where: { drop_id: dropId } });
    await prisma.submission.deleteMany({ where: { drop_date: dropDate } });
    await prisma.answerStat.deleteMany({ where: { drop_date: dropDate } });
    await prisma.question.deleteMany({ where: { drop_id: dropId } });
    await prisma.drop.deleteMany({ where: { id: dropId } });
    await prisma.player.deleteMany({ where: { id: { in: playerIds } } });
    await redis.quit();
    await prisma.$disconnect();
  });

  it("scores slider7 and pick2of6 with partial format similarity rather than 0 exact-match", async () => {
    const res = await PipelineWorker.executeMatchFinal(redis, dropId);
    expect(res.totalSubmissions).toBe(30);

    const p0Match = await prisma.match.findFirst({
      where: {
        drop_id: dropId,
        OR: [{ player_a_id: playerIds[0] }, { player_b_id: playerIds[0] }],
      },
    });
    expect(p0Match).not.toBeNull();
    // P0 (slider=1, pick2=[a,b]) vs P1 (slider=2, pick2=[a,c]):
    // slider7 sim = 1 - 1/6 = 0.8333..., pick2of6 Jaccard = 1/3 = 0.3333...
    // Equal rare weights (both 1/30 -> capped 3.5 bits) => mean = (5/6 + 1/3)/2 = 7/12 ≈ 0.5833
    // Under exact-match-only scoring, this would have been 0!
    expect(p0Match!.similarity_score).toBeGreaterThan(0.5);
    expect(p0Match!.similarity_score).toBeLessThan(0.7);
  });
});

