/**
 * @file bonus-rounds.integration.test.ts
 * @package @oddly/worker
 *
 * Integration test for Phase 10T (P10T.03, P10T.05, P10T.07):
 *   - executeBonusOpen opens a round with deterministic HMAC-selected 3 questions
 *   - executeBonusClose computes additive BonusResult rows idempotently
 *   - Locked daily twins in `matches` are NEVER altered
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { PipelineWorker } from "./workers/pipeline.worker.js";

const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Phase 10T (P10T.03, P10T.05, P10T.07): Bonus Rounds Worker [Real Postgres]", () => {
  let prisma: PrismaClient;
  const dropDateStr = "2026-12-31";
  const dropDate = new Date(`${dropDateStr}T00:00:00.000Z`);
  const dropId = randomUUID();
  const p1 = randomUUID();
  const p2 = randomUUID();
  const p3 = randomUUID();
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

    await prisma.bonusRound.deleteMany({ where: { drop_id: dropId } });
    await prisma.match.deleteMany({ where: { drop_id: dropId } });
    await prisma.drop.deleteMany({ where: { id: dropId } });

    await prisma.player.createMany({
      data: [
        { id: p1, did: `did-b1-${p1.slice(0, 8)}`, region: "IN", age_band: "25-34" },
        { id: p2, did: `did-b2-${p2.slice(0, 8)}`, region: "IN", age_band: "25-34" },
        { id: p3, did: `did-b3-${p3.slice(0, 8)}`, region: "GB", age_band: "25-34" },
      ],
    });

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

    await prisma.match.create({
      data: {
        drop_id: dropId,
        drop_date: dropDate,
        lane_id: laneId,
        player_a_id: p1,
        player_b_id: p2,
        similarity_score: 0.9,
        tie_group_size: 3,
        is_provisional: false,
      },
    });
  });

  afterAll(async () => {
    await prisma.bonusRound.deleteMany({ where: { drop_id: dropId } });
    await prisma.match.deleteMany({ where: { drop_id: dropId } });
    await prisma.drop.deleteMany({ where: { id: dropId } });
    await prisma.player.deleteMany({ where: { id: { in: [p1, p2, p3] } } });
    await prisma.$disconnect();
  });

  it("opens deterministic HMAC bonus round, computes additive results, and leaves matches untouched", async () => {
    const open1 = await PipelineWorker.executeBonusOpen(dropDateStr, "test-secret");
    expect(open1.roundsOpened).toBeGreaterThanOrEqual(1);

    // Idempotent rerun
    await PipelineWorker.executeBonusOpen(dropDateStr, "test-secret");
    const rounds = await prisma.bonusRound.findMany({ where: { drop_id: dropId } });
    expect(rounds).toHaveLength(1);
    const round = rounds[0];
    expect(Array.isArray(round.question_ids)).toBe(true);
    expect((round.question_ids as string[]).length).toBe(3);

    // Seed 3 participants' bonus answers & set closes_at in past so executeBonusClose processes it
    const qIds = round.question_ids as string[];
    await prisma.bonusAnswer.createMany({
      data: [
        {
          round_id: round.id,
          player_id: p1,
          answers: { [qIds[0]]: "A", [qIds[1]]: "A", [qIds[2]]: "A" },
        },
        {
          round_id: round.id,
          player_id: p2,
          answers: { [qIds[0]]: "A", [qIds[1]]: "A", [qIds[2]]: "B" },
        },
        {
          round_id: round.id,
          player_id: p3,
          answers: { [qIds[0]]: "B", [qIds[1]]: "B", [qIds[2]]: "B" },
        },
      ],
    });
    await prisma.bonusRound.update({
      where: { id: round.id },
      data: { closes_at: new Date(Date.now() - 1000) },
    });

    const closeRes = await PipelineWorker.executeBonusClose();
    expect(closeRes.roundsClosed).toBeGreaterThanOrEqual(1);
    expect(closeRes.resultsComputed).toBeGreaterThanOrEqual(3);

    const p1Result = await prisma.bonusResult.findUnique({
      where: { round_id_player_id: { round_id: round.id, player_id: p1 } },
    });
    expect(p1Result).not.toBeNull();
    expect(p1Result!.closest_peer_id).toBe(p2);
    expect(p1Result!.bonus_matches).toBe(2);

    // Verify locked twin in `matches` was never altered
    const lockedMatch = await prisma.match.findFirst({ where: { drop_id: dropId } });
    expect(lockedMatch!.player_b_id).toBe(p2);
    expect(lockedMatch!.similarity_score).toBe(0.9);
  });
});

