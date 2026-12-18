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
import { PrismaClient, todayDropDate, getRedisClient } from "@oddly/shared";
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

  const yesterdayDate = new Date(todayDropDate(new Date(Date.now() - 86400000)));

  beforeAll(async () => {
    prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
    await prisma.$connect();

    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();

    const redis = getRedisClient("cache");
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
    if (redis)
      await redis.del(
        "oddly:globe:routes:v2:" + laneId + ":" + yesterdayDate.toISOString().slice(0, 10)
      );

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
      await redis.del(
        "oddly:globe:routes:v2:" + laneId + ":" + yesterdayDate.toISOString().slice(0, 10)
      );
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

  it("groups yesterday's first pick by region and suppresses small groups", async () => {
    const id = randomUUID(),
      accountId = randomUUID(),
      ids = Array.from({ length: 59 }, () => randomUUID());
    try {
      await prisma.question.create({
        data: {
          id,
          drop_id: dropId,
          lane_id: laneId,
          position: 1,
          type: "text",
          payload: {
            prompt: "Choose one",
            options: [
              { label: "Sun", value: "a" },
              { label: "Rain", value: "b" },
            ],
          },
        },
      });
      await prisma.player.createMany({
        data: ids.map((pid, i) => ({
          id: pid,
          did: pid,
          region: i < 20 ? "DE" : i < 40 ? "IN" : "NP",
          age_band: "25-34",
        })),
      });
      await prisma.submission.createMany({
        data: ids.map((pid, i) => ({
          player_id: pid,
          request_id: pid,
          drop_id: dropId,
          lane_id: laneId,
          drop_date: yesterdayDate,
          answers: [{ question_id: id, value: i < 15 ? "a" : "b" }],
        })),
      });
      const result = await server.inject({
        method: "GET",
        url: "/v1/globe/answer-map?lane=everyday",
      });
      expect(result.statusCode, result.body).toBe(200);
      expect(result.json().regions).toHaveLength(2);
      expect(result.json().regions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ region: "DE", top_label: "Sun", top_pct: 75 }),
          expect.objectContaining({ region: "IN", top_label: "Rain", top_pct: 100 }),
        ])
      );
      const pulse = await server.inject({ method: "GET", url: "/v1/globe/pulse?lane=everyday" });
      expect(pulse.json()).toMatchObject({ active_regions: 2, busiest_pair: null });
      const url = "/v1/globe/atlas?lane=everyday";
      const guest = await server.inject({ method: "GET", url });
      expect(guest.statusCode, guest.body).toBe(200);
      expect(guest.headers["cache-control"]).toBe("private, no-store");
      expect(guest.json()).toMatchObject({ signed: false, trail: [], questions: [{ mine: -1 }] });
      expect(guest.json().questions[0].regions).toHaveLength(2);
      await prisma.account.create({
        data: {
          id: accountId,
          google_sub: accountId,
          display_name: "Atlas",
          email_hash: accountId,
        },
      });
      await prisma.player.update({ where: { id: ids[0]! }, data: { account_id: accountId } });
      await prisma.match.create({
        data: {
          drop_id: dropId,
          drop_date: yesterdayDate,
          lane_id: laneId,
          player_a_id: ids[0]!,
          player_b_id: ids[20]!,
          similarity_score: 0.8,
          is_provisional: false,
        },
      });
      const atlas = () =>
        server.inject({ method: "GET", url, headers: { "x-player-id": ids[0]! } });
      const own = await atlas();
      expect(own.statusCode, own.body).toBe(200);
      expect(own.json()).toMatchObject({
        signed: true,
        trail: [{ code: "IN" }],
        questions: [{ mine: 0 }],
      });
      expect(own.json().questions[0].regions).toContainEqual(
        expect.objectContaining({ code: "DE", agreement: 75 })
      );
      await prisma.block.create({ data: { blocker_id: ids[20]!, blocked_id: ids[0]! } });
      expect((await atlas()).json().trail).toEqual([]);
    } finally {
      await prisma.match.deleteMany({ where: { player_a_id: ids[0]! } });
      await prisma.submission.deleteMany({ where: { drop_id: dropId, player_id: { in: ids } } });
      await prisma.player.deleteMany({ where: { id: { in: ids } } });
      await prisma.account.deleteMany({ where: { id: accountId } });
      await prisma.question.deleteMany({ where: { id } });
    }
  });

  it("returns cached arcs only when count >= 20", async () => {
    const redis = getRedisClient("cache");
    if (!redis) return;

    await redis.set(
      "oddly:globe:routes:v2:" + laneId + ":" + yesterdayDate.toISOString().slice(0, 10),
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
    expect(
      body.region_heat.some((r: { region: string; count: number }) => r.region === "Western Europe")
    ).toBe(false);
    expect(
      body.region_heat.some(
        (r: { region: string; count: number }) => r.region === "South Asia" && r.count >= 20
      )
    ).toBe(true);
    expect(body.anti_twin_arc).toBeNull();
  });
});
