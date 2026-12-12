/**
 * @file provisional-matches-uniq.integration.test.ts
 * @package @oddly/api
 *
 * Integration test for D1.08:
 *   - Allows two provisional matches (is_provisional = true) with the same (drop_date, player_b_id)
 *   - Rejects duplicate final matches (is_provisional = false) with the same (drop_date, player_b_id)
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("D1.08: Partial unique index on matches(drop_date, player_b_id) [Real Postgres]", () => {
  let prisma: PrismaClient;
  const dropDate = new Date("2026-12-23T00:00:00.000Z");
  const dropId = randomUUID();
  const pA1 = randomUUID();
  const pA2 = randomUUID();
  const pA3 = randomUUID();
  const pA4 = randomUUID();
  const pB = randomUUID();
  let laneId = "";

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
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

    await prisma.player.createMany({
      data: [pA1, pA2, pA3, pA4, pB].map((id, i) => ({
        id,
        did: `did-d108-${i}-${id.slice(0, 8)}`,
        region: "IN",
        age_band: "25-34",
        is_synthetic: true,
      })),
    });

    await prisma.drop.create({
      data: {
        id: dropId,
        lane_id: laneId,
        drop_date: dropDate,
        opens_at: new Date(dropDate.getTime() + 90 * 60_000),
        closes_at: new Date(dropDate.getTime() + 24 * 3600_000),
        status: "live",
      },
    });
  });

  afterAll(async () => {
    await prisma.match.deleteMany({ where: { drop_id: dropId } });
    await prisma.drop.deleteMany({ where: { id: dropId } });
    await prisma.player.deleteMany({ where: { id: { in: [pA1, pA2, pA3, pA4, pB] } } });
    await prisma.$disconnect();
  });

  it("allows two provisional matches with same player_b_id, rejects duplicate final player_b_id", async () => {
    await prisma.match.create({
      data: {
        drop_id: dropId,
        drop_date: dropDate,
        lane_id: laneId,
        player_a_id: pA1,
        player_b_id: pB,
        similarity_score: 0.8,
        is_provisional: true,
      },
    });

    await prisma.match.create({
      data: {
        drop_id: dropId,
        drop_date: dropDate,
        lane_id: laneId,
        player_a_id: pA2,
        player_b_id: pB,
        similarity_score: 0.8,
        is_provisional: true,
      },
    });

    await prisma.match.create({
      data: {
        drop_id: dropId,
        drop_date: dropDate,
        lane_id: laneId,
        player_a_id: pA3,
        player_b_id: pB,
        similarity_score: 0.9,
        is_provisional: false,
      },
    });

    await expect(
      prisma.match.create({
        data: {
          drop_id: dropId,
          drop_date: dropDate,
          lane_id: laneId,
          player_a_id: pA4,
          player_b_id: pB,
          similarity_score: 0.9,
          is_provisional: false,
        },
      })
    ).rejects.toThrow();
  });
});

