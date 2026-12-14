/**
 * @file globe.test.ts
 * @package @oddly/api
 *
 * Integration tests for Twin Globe API (P10B.06, P10B.07, P10B.08):
 *   - Enforces k >= 20 anonymity on all returned arcs
 *   - Discards matches without coarse regions
 *   - Returns honest replay mode when daily submissions < 50
 *   - Sets s-maxage=60 edge cache header
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient, getRedisClient } from "@oddly/shared";
import { buildServer } from "./server.js";

const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("P10B.06–P10B.08: Twin Globe API (/v1/globe)", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;
  const createdPlayerIds: string[] = [];
  const createdMatchIds: string[] = [];
  const dropId = randomUUID();
  let laneId = "";

  const yesterdayDate = new Date(new Date(Date.now() - 86400000).toISOString().split("T")[0]!);

  beforeAll(async () => {
    prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
    await prisma.$connect();

    server = await buildServer({ logger: false });
    await server.ready();

    const redis = getRedisClient("cache");
    if (redis) {
      await redis.del("oddly:globe:aggregated_arcs");
    }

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

    await prisma.drop.create({
      data: {
        id: dropId,
        lane_id: laneId,
        drop_date: yesterdayDate,
        opens_at: new Date(yesterdayDate.getTime() + 90 * 60_000),
        closes_at: new Date(yesterdayDate.getTime() + 24 * 3600_000),
        status: "closed",
      },
    });

    // Seed 5 matches (< 20 threshold) between South Asia and Western Europe
    for (let i = 0; i < 5; i++) {
      const pA = randomUUID();
      const pB = randomUUID();
      createdPlayerIds.push(pA, pB);
      await prisma.player.createMany({
        data: [
          { id: pA, did: `did-globe-a-${pA.slice(0, 8)}`, region: "IN", age_band: "25-34" },
          { id: pB, did: `did-globe-b-${pB.slice(0, 8)}`, region: "DE", age_band: "25-34" },
        ],
      });
      const mId = randomUUID();
      createdMatchIds.push(mId);
      await prisma.match.create({
        data: {
          id: mId,
          drop_id: dropId,
          drop_date: yesterdayDate,
          lane_id: laneId,
          player_a_id: pA,
          player_b_id: pB,
          similarity_score: 0.8,
          is_provisional: false,
        },
      });
    }
  });

  afterAll(async () => {
    const redis = getRedisClient("cache");
    if (redis) {
      await redis.del("oddly:globe:aggregated_arcs");
    }
    await prisma.match.deleteMany({ where: { id: { in: createdMatchIds } } });
    await prisma.drop.deleteMany({ where: { id: dropId } });
    await prisma.player.deleteMany({ where: { id: { in: createdPlayerIds } } });
    await server.close();
    await prisma.$disconnect();
  });

  it("filters out arcs below k=20 in DB fallback and returns s-maxage=60", async () => {
    const res = await server.inject({
      method: "GET",
      url: "/v1/globe",
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers["cache-control"]).toContain("s-maxage=60");
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(body.mode).toBe("replay");
    // Only 5 matches exist for South Asia <-> Western Europe, so k >= 20 hides it
    expect(body.arcs).toEqual([]);
  });

  it("returns cached arcs only when count >= 20", async () => {
    const redis = getRedisClient("cache");
    if (!redis) return;

    await redis.set(
      "oddly:globe:aggregated_arcs",
      JSON.stringify([
        { from_region: "South Asia", to_region: "Western Europe", count: 19 },
        { from_region: "South Asia", to_region: "East Asia", count: 24 },
      ]),
      "EX",
      60
    );

    const res = await server.inject({
      method: "GET",
      url: "/v1/globe",
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.arcs).toHaveLength(1);
    expect(body.arcs[0].from_region).toBe("South Asia");
    expect(body.arcs[0].to_region).toBe("East Asia");
    expect(body.arcs[0].count).toBe(24);
    // GL-11 & GL-12: k >= 20 region_heat & suppressed counter below 20
    expect(body.region_heat.some((r: { region: string; count: number }) => r.region === "Western Europe")).toBe(false);
    expect(body.region_heat.some((r: { region: string; count: number }) => r.region === "South Asia" && r.count >= 20)).toBe(true);
    expect(body.anti_twin_arc).toBeNull();
  });
});
