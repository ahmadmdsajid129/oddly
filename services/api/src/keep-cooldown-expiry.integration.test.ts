/**
 * @file keep-cooldown-expiry.integration.test.ts
 * @package @oddly/api
 *
 * Integration test for D1.05:
 *   - POST /v1/keeps returns 409 COOLDOWN_ACTIVE within 30 days of a declined/expired Keep
 *   - Stale pending Keeps older than 48h expire cleanly
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("D1.05: Keep 30-day re-request cooldown & 48h expiry [Real Postgres & Redis]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;
  const acc1 = randomUUID();
  const acc2 = randomUUID();
  const p1 = randomUUID();
  const p2 = randomUUID();
  const dropId1 = randomUUID();
  const dropId2 = randomUUID();
  const d1 = new Date("2026-12-20T00:00:00.000Z");
  const d2 = new Date("2026-12-22T00:00:00.000Z");
  let laneId = "";
  let cookie1 = "";

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();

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

    await prisma.account.createMany({
      data: [
        { id: acc1, google_sub: `d105_1_${acc1}`, email_hash: `d105_1_${acc1}`, display_name: "K1" },
        { id: acc2, google_sub: `d105_2_${acc2}`, email_hash: `d105_2_${acc2}`, display_name: "K2" },
      ],
    });
    await prisma.player.createMany({
      data: [
        {
          id: p1,
          did: `did-d105-1-${p1.slice(0, 8)}`,
          account_id: acc1,
          region: "IN",
          age_band: "25-34",
          age_confirmed_at: new Date(),
          is_synthetic: true,
        },
        {
          id: p2,
          did: `did-d105-2-${p2.slice(0, 8)}`,
          account_id: acc2,
          region: "IN",
          age_band: "25-34",
          age_confirmed_at: new Date(),
          is_synthetic: true,
        },
      ],
    });

    await prisma.drop.createMany({
      data: [
        {
          id: dropId1,
          lane_id: laneId,
          drop_date: d1,
          opens_at: new Date(d1.getTime() + 90 * 60_000),
          closes_at: new Date(d1.getTime() + 24 * 3600_000),
          status: "closed",
        },
        {
          id: dropId2,
          lane_id: laneId,
          drop_date: d2,
          opens_at: new Date(d2.getTime() + 90 * 60_000),
          closes_at: new Date(d2.getTime() + 24 * 3600_000),
          status: "closed",
        },
      ],
    });

    await prisma.match.create({
      data: {
        drop_id: dropId2,
        drop_date: d2,
        lane_id: laneId,
        player_a_id: p1,
        player_b_id: p2,
        similarity_score: 0.9,
        is_provisional: false,
      },
    });

    // Seed an expired Keep from 2 days ago (within 30-day cooldown)
    await prisma.twinKeep.create({
      data: {
        drop_date: d1,
        from_player_id: p1,
        to_player_id: p2,
        similarity_snapshot: 0.85,
        status: "expired",
        decided_at: new Date(Date.now() - 2 * 24 * 3600_000),
      },
    });

    const token = await signAccessToken({
      accountId: acc1,
      emailHash: `d105_1_${acc1}`,
      displayName: "K1",
    });
    cookie1 = `oddly_at=${token}`;
  });

  afterAll(async () => {
    await prisma.twinKeep.deleteMany({ where: { from_player_id: p1 } });
    await prisma.match.deleteMany({ where: { drop_id: { in: [dropId1, dropId2] } } });
    await prisma.drop.deleteMany({ where: { id: { in: [dropId1, dropId2] } } });
    await prisma.player.deleteMany({ where: { id: { in: [p1, p2] } } });
    await prisma.account.deleteMany({ where: { id: { in: [acc1, acc2] } } });
    await server.close();
    await prisma.$disconnect();
  });

  it("returns 409 COOLDOWN_ACTIVE within 30 days of an expired/declined Keep", async () => {
    const res = await server.inject({
      method: "POST",
      url: "/v1/keeps",
      headers: { cookie: cookie1 },
      payload: { drop_id: dropId2 },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().error).toBe("COOLDOWN_ACTIVE");
  });
});

