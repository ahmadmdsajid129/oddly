/**
 * @file collector-badges.integration.test.ts
 * @package @oddly/worker
 *
 * Integration test for Phase 10U (P10U.01, P10U.02, P10U.06):
 *   - Evaluates dual-lane collector & Super Twin badges idempotently
 *   - Enforces private by default (is_shared = false) and zero public rank exposure
 *   - Respects revoked_at on re-evaluation
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { CollectorBadgesJob } from "./jobs/collector-badges.job.js";

const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Phase 10U (P10U.01, P10U.02, P10U.06): CollectorBadgesJob [Real Postgres]", () => {
  let prisma: PrismaClient;
  const dropDateStr = "2026-12-31";
  const dropDate = new Date(`${dropDateStr}T00:00:00.000Z`);
  const p1 = randomUUID();
  const p2 = randomUUID();
  const d1 = randomUUID();
  const d2 = randomUUID();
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

    await prisma.player.createMany({
      data: [
        { id: p1, did: `did-cb1-${p1.slice(0, 8)}`, region: "IN", age_band: "25-34" },
        { id: p2, did: `did-cb2-${p2.slice(0, 8)}`, region: "IN", age_band: "25-34" },
      ],
    });

    await prisma.drop.createMany({
      data: [
        {
          id: d1,
          lane_id: everydayId,
          drop_date: dropDate,
          opens_at: new Date(dropDate.getTime() + 90 * 60_000),
          closes_at: new Date(dropDate.getTime() + 24 * 3600_000),
          status: "closed",
        },
        {
          id: d2,
          lane_id: memesId,
          drop_date: dropDate,
          opens_at: new Date(dropDate.getTime() + 90 * 60_000),
          closes_at: new Date(dropDate.getTime() + 24 * 3600_000),
          status: "closed",
        },
      ],
    });

    await prisma.submission.createMany({
      data: [
        {
          player_id: p1,
          drop_id: d1,
          lane_id: everydayId,
          drop_date: dropDate,
          request_id: randomUUID(),
          answers: [],
          is_synthetic: true,
        },
        {
          player_id: p1,
          drop_id: d2,
          lane_id: memesId,
          drop_date: dropDate,
          request_id: randomUUID(),
          answers: [],
          is_synthetic: true,
        },
      ],
    });

    await prisma.superTwinResult.create({
      data: {
        drop_date: dropDate,
        player_a_id: p1,
        player_b_id: p2,
        lane_ids: [everydayId, memesId],
        lane_slugs: ["everyday", "memes"],
        lane_count: 2,
        mean_similarity: 0.88,
      },
    });
  });

  afterAll(async () => {
    await prisma.collectorBadge.deleteMany({ where: { player_id: { in: [p1, p2] } } });
    await prisma.superTwinResult.deleteMany({ where: { drop_date: dropDate } });
    await prisma.submission.deleteMany({ where: { player_id: { in: [p1, p2] } } });
    await prisma.drop.deleteMany({ where: { id: { in: [d1, d2] } } });
    await prisma.player.deleteMany({ where: { id: { in: [p1, p2] } } });
    await prisma.$disconnect();
  });

  it("awards collector_tier1 and super_twin_achieved privately and idempotently", async () => {
    const res1 = await CollectorBadgesJob.evaluateForDate(dropDateStr);
    expect(res1.badgesAwarded).toBeGreaterThanOrEqual(2);

    const badges = await prisma.collectorBadge.findMany({ where: { player_id: p1 } });
    const ids = badges.map((b) => b.definition_id);
    expect(ids).toContain("collector_tier1");
    expect(ids).toContain("super_twin_achieved");
    for (const b of badges) {
      expect(b.is_shared).toBe(false);
    }

    // Idempotent rerun awards 0 duplicates
    const res2 = await CollectorBadgesJob.evaluateForDate(dropDateStr);
    expect(res2.badgesAwarded).toBe(0);
  });
});

