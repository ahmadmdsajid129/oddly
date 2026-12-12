/**
 * @file super-twin.job.test.ts
 * @package @oddly/worker
 *
 * Integration test for P10R.01 & P10R.02:
 *   - Evaluates same-day cross-lane final matches (>= 2 lanes, mean >= 0.80)
 *   - Persists qualifying pair into super_twin_results idempotently
 *   - Ignores single-lane matches
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { SuperTwinJob } from "./jobs/super-twin.job.js";

const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("P10R.01 & P10R.02: SuperTwinJob cross-lane detection [Real Postgres]", () => {
  let prisma: PrismaClient;
  const dropDateStr = "2026-12-30";
  const dropDate = new Date(`${dropDateStr}T00:00:00.000Z`);
  const p1 = randomUUID();
  const p2 = randomUUID();
  const p3 = randomUUID();
  const p4 = randomUUID();
  const dropEverydayId = randomUUID();
  const dropMemesId = randomUUID();
  let everydayId = "";
  let memesId = "";

  beforeAll(async () => {
    prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
    await prisma.$connect();

    const everyday = await prisma.lane.upsert({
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
    const memes = await prisma.lane.upsert({
      where: { slug: "memes" },
      update: {},
      create: {
        slug: "memes",
        name_key: "lane.memes.name",
        description_key: "lane.memes.desc",
        status: "open",
        accent_token: "sun",
        icon_key: "smile",
        sort_order: 2,
      },
    });
    everydayId = everyday.id;
    memesId = memes.id;

    await prisma.superTwinResult.deleteMany({ where: { drop_date: dropDate } });
    await prisma.match.deleteMany({ where: { drop_date: dropDate } });
    await prisma.drop.deleteMany({ where: { id: { in: [dropEverydayId, dropMemesId] } } });

    await prisma.player.createMany({
      data: [
        { id: p1, did: `did-st1-${p1.slice(0, 8)}`, region: "IN", age_band: "25-34" },
        { id: p2, did: `did-st2-${p2.slice(0, 8)}`, region: "IN", age_band: "25-34" },
        { id: p3, did: `did-st3-${p3.slice(0, 8)}`, region: "GB", age_band: "25-34" },
        { id: p4, did: `did-st4-${p4.slice(0, 8)}`, region: "US", age_band: "25-34" },
      ],
    });

    await prisma.drop.createMany({
      data: [
        {
          id: dropEverydayId,
          lane_id: everydayId,
          drop_date: dropDate,
          opens_at: new Date(dropDate.getTime() + 90 * 60_000),
          closes_at: new Date(dropDate.getTime() + 24 * 3600_000),
          status: "closed",
        },
        {
          id: dropMemesId,
          lane_id: memesId,
          drop_date: dropDate,
          opens_at: new Date(dropDate.getTime() + 90 * 60_000),
          closes_at: new Date(dropDate.getTime() + 24 * 3600_000),
          status: "closed",
        },
      ],
    });

    // p1 & p2 match in BOTH everyday (0.85) and memes (0.90) -> mean 0.875 >= 0.80
    // p3 & p4 match in everyday only (0.95) -> 1 lane only, should NOT be Super Twin
    await prisma.match.createMany({
      data: [
        {
          drop_id: dropEverydayId,
          drop_date: dropDate,
          lane_id: everydayId,
          player_a_id: p1,
          player_b_id: p2,
          similarity_score: 0.85,
          is_provisional: false,
        },
        {
          drop_id: dropMemesId,
          drop_date: dropDate,
          lane_id: memesId,
          player_a_id: p2,
          player_b_id: p1,
          similarity_score: 0.9,
          is_provisional: false,
        },
        {
          drop_id: dropEverydayId,
          drop_date: dropDate,
          lane_id: everydayId,
          player_a_id: p3,
          player_b_id: p4,
          similarity_score: 0.95,
          is_provisional: false,
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.superTwinResult.deleteMany({ where: { drop_date: dropDate } });
    await prisma.match.deleteMany({ where: { drop_date: dropDate } });
    await prisma.drop.deleteMany({ where: { id: { in: [dropEverydayId, dropMemesId] } } });
    await prisma.player.deleteMany({ where: { id: { in: [p1, p2, p3, p4] } } });
    await prisma.$disconnect();
  });

  it("detects cross-lane Super Twin idempotently and ignores single-lane pairs", async () => {
    const res1 = await SuperTwinJob.detectForDate(dropDateStr);
    expect(res1.superTwinsDetected).toBe(1);

    const rows = await prisma.superTwinResult.findMany({ where: { drop_date: dropDate } });
    expect(rows).toHaveLength(1);
    expect(rows[0].lane_count).toBe(2);
    expect(rows[0].mean_similarity).toBeCloseTo(0.875, 4);

    // Idempotent rerun
    const res2 = await SuperTwinJob.detectForDate(dropDateStr);
    expect(res2.superTwinsDetected).toBe(1);
    const rowsAfter = await prisma.superTwinResult.findMany({ where: { drop_date: dropDate } });
    expect(rowsAfter).toHaveLength(1);
  });
});

