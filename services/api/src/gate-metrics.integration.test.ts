/**
 * @file gate-metrics.integration.test.ts
 * @package @oddly/api
 *
 * Integration tests for Phase D4 (D4.02) & Phase D5 (D5.02) Gate G0/G1 metrics verifier.
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import {
  PrismaClient,
  computeGateG0Metrics,
  computeGateG1Metrics,
} from "@oddly/shared";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Phase D4/D5 (D4.02 & D5.02): Gate G0 & G1 Metrics Verifier [Real Postgres]", () => {
  let prisma: PrismaClient;
  const p1 = randomUUID();
  const p2 = randomUUID();
  const drop1Id = randomUUID();
  const drop2Id = randomUUID();
  const day0 = new Date("2034-01-01T00:00:00.000Z");
  const day7 = new Date("2034-01-08T00:00:00.000Z");
  let orbitId = "";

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
        accent_token: "violet",
        icon_key: "sparkles",
        status: "open",
        sort_order: 1,
      },
    });

    await prisma.player.createMany({
      data: [
        { id: p1, did: `did_gate_${p1.slice(0, 8)}`, region: "IN", age_band: "25-34", age_confirmed_at: new Date(), is_synthetic: true },
        { id: p2, did: `did_gate_${p2.slice(0, 8)}`, region: "IN", age_band: "25-34", age_confirmed_at: new Date(), is_synthetic: true },
      ],
    });

    await prisma.drop.createMany({
      data: [
        { id: drop1Id, lane_id: lane.id, drop_date: day0, opens_at: day0, closes_at: day0, status: "closed" },
        { id: drop2Id, lane_id: lane.id, drop_date: day7, opens_at: day7, closes_at: day7, status: "closed" },
      ],
    });

    await prisma.submission.createMany({
      data: [
        { drop_id: drop1Id, drop_date: day0, lane_id: lane.id, player_id: p1, request_id: `req_g_1_${p1.slice(0, 6)}`, answers: [] },
        { drop_id: drop1Id, drop_date: day0, lane_id: lane.id, player_id: p2, request_id: `req_g_2_${p2.slice(0, 6)}`, answers: [] },
        { drop_id: drop2Id, drop_date: day7, lane_id: lane.id, player_id: p1, request_id: `req_g_3_${p1.slice(0, 6)}`, answers: [] },
      ],
    });

    const [aId, bId] = p1 < p2 ? [p1, p2] : [p2, p1];
    const orbit = await prisma.orbit.create({
      data: {
        lane_id: lane.id,
        player_a_id: aId,
        player_b_id: bId,
        status: "active",
        started_on: day0,
        chat_state: "chat_ready",
      },
    });
    orbitId = orbit.id;
  });

  afterAll(async () => {
    if (orbitId) await prisma.orbit.deleteMany({ where: { id: orbitId } });
    await prisma.submission.deleteMany({ where: { drop_id: { in: [drop1Id, drop2Id] } } });
    await prisma.drop.deleteMany({ where: { id: { in: [drop1Id, drop2Id] } } });
    await prisma.player.deleteMany({ where: { id: { in: [p1, p2] } } });
    await prisma.$disconnect();
  });

  it("computes Gate G0 and G1 metrics from real PostgreSQL rows", async () => {
    const g0 = await computeGateG0Metrics(prisma, { includeSynthetic: true });
    expect(g0.gate).toBe("G0");
    expect(g0.chatReadyOrbits).toBeGreaterThanOrEqual(1);
    expect(g0.blockedPairMatchLeaks).toBe(0);

    const g1 = await computeGateG1Metrics(prisma, { includeSynthetic: true });
    expect(g1.gate).toBe("G1");
    expect(g1.dpdpSlaBreaches).toBe(0);
    expect(g1.day7RetainedCount).toBeGreaterThanOrEqual(1);
  });
});

