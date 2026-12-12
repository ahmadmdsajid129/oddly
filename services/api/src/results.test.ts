/**
 * @file results.test.ts
 * @package @oddly/api
 *
 * Integration tests for P3.07 (GET /v1/results/:dropId & GET /v1/results/submission/:submissionId):
 *   - Signed session cookie enforcement (401 SESSION_REQUIRED / INVALID_SESSION)
 *   - Cross-player query rejection (403 FORBIDDEN)
 *   - Deterministic locked-over-provisional twin selection
 *   - Honest Rule 36 fields (no invented age band, is_early when < 30 players)
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";

const DATABASE_URL =
  process.env.DATABASE_URL ||
  "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("P3.07: Results Endpoints (/v1/results/:dropId & /v1/results/submission/:submissionId)", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;

  const testDate = new Date("2026-12-22T00:00:00.000Z");
  const dropId = randomUUID();
  const playerAId = randomUUID();
  const playerBId = randomUUID();
  const playerCId = randomUUID();
  const subAId = randomUUID();
  const subBId = randomUUID();
  let laneId = "";

  beforeAll(async () => {
    prisma = new PrismaClient({ datasources: { db: { url: DATABASE_URL } } });
    await prisma.$connect();

    server = await buildServer({ logger: false });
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

    // Clean any leftover data on testDate
    await prisma.match.deleteMany({ where: { drop_date: testDate } });
    await prisma.submission.deleteMany({ where: { drop_date: testDate } });
    await prisma.drop.deleteMany({ where: { id: dropId } });

    await prisma.drop.create({
      data: {
        id: dropId,
        drop_date: testDate,
        lane_id: laneId,
        opens_at: new Date(Date.now() - 3600_000),
        closes_at: new Date(Date.now() + 24 * 3600_000),
        status: "live",
      },
    });

    await prisma.player.createMany({
      data: [
        {
          id: playerAId,
          did: `did-p307-a-${dropId.slice(0, 8)}`,
          region: "IN-MH",
          age_band: "25-34",
          age_confirmed_at: new Date(),
        },
        {
          id: playerBId,
          did: `did-p307-b-${dropId.slice(0, 8)}`,
          region: "IN-KA",
          age_band: "",
          age_confirmed_at: new Date(),
        },
        {
          id: playerCId,
          did: `did-p307-c-${dropId.slice(0, 8)}`,
          region: "IN-DL",
          age_band: "35-44",
          age_confirmed_at: new Date(),
        },
      ],
    });

    await prisma.submission.createMany({
      data: [
        {
          id: subAId,
          player_id: playerAId,
          drop_id: dropId,
          drop_date: testDate,
          lane_id: laneId,
          request_id: randomUUID(),
          answers: [{ question_id: "q1", answer: "a" }],
        },
        {
          id: subBId,
          player_id: playerBId,
          drop_id: dropId,
          drop_date: testDate,
          lane_id: laneId,
          request_id: randomUUID(),
          answers: [{ question_id: "q1", answer: "a" }],
        },
      ],
    });

    // Insert a provisional match (C -> A) and a locked (final) match (A -> B)
    await prisma.match.create({
      data: {
        drop_id: dropId,
        drop_date: testDate,
        lane_id: laneId,
        player_a_id: playerCId,
        player_b_id: playerAId,
        similarity_score: 0.4,
        is_provisional: true,
        is_mutual: false,
      },
    });
    await prisma.match.create({
      data: {
        drop_id: dropId,
        drop_date: testDate,
        lane_id: laneId,
        player_a_id: playerAId,
        player_b_id: playerBId,
        submission_a_id: subAId,
        submission_b_id: subBId,
        similarity_score: 0.8,
        tie_group_size: 2,
        is_provisional: false,
        is_mutual: true,
        tie_break_reason: "similarity",
        history_days: 0,
        finalized_at: new Date(),
      },
    });
  });

  afterAll(async () => {
    await prisma.match.deleteMany({ where: { drop_id: dropId } });
    await prisma.submission.deleteMany({ where: { drop_id: dropId } });
    await prisma.drop.deleteMany({ where: { id: dropId } });
    await prisma.player.deleteMany({
      where: { id: { in: [playerAId, playerBId, playerCId] } },
    });
    await server.close();
    await prisma.$disconnect();
  });

  it("rejects missing or unsigned session cookies on GET /v1/results/:dropId", async () => {
    const noCookie = await server.inject({
      method: "GET",
      url: `/v1/results/${dropId}`,
    });
    expect(noCookie.statusCode).toBe(401);
    expect(noCookie.json().error).toBe("SESSION_REQUIRED");

    const tampered = await server.inject({
      method: "GET",
      url: `/v1/results/${dropId}`,
      headers: { cookie: `oddly_at=${playerAId}.tampered-signature` },
    });
    expect(tampered.statusCode).toBe(401);
    expect(tampered.json().error).toBe("INVALID_SESSION");
  });

  it("rejects querying another player's result via player_id query param", async () => {
    const signedA = server.signCookie(playerAId);
    const res = await server.inject({
      method: "GET",
      url: `/v1/results/${dropId}?player_id=${playerBId}`,
      headers: { cookie: `oddly_at=${encodeURIComponent(signedA)}` },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("FORBIDDEN");
  });

  it("deterministically returns locked match over provisional and avoids invented age_band", async () => {
    const signedA = server.signCookie(playerAId);
    const res = await server.inject({
      method: "GET",
      url: `/v1/results/${dropId}`,
      headers: { cookie: `oddly_at=${encodeURIComponent(signedA)}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(body.is_early).toBe(true);
    expect(body.oddness.percentile).toBeNull();
    expect(body.match).not.toBeNull();
    expect(body.match.is_provisional).toBe(false);
    expect(body.match.similarity_score).toBe(0.8);
    expect(body.match.matched_picks).toBe(4);
    expect(body.match.twin_region).toBe("Region IN-KA");
    expect(body.match.twin_age_band).toBeNull();
    expect(body.match.is_mutual).toBe(true);
  });

  it("enforces signed session ownership on GET /v1/results/submission/:submissionId", async () => {
    const noCookie = await server.inject({
      method: "GET",
      url: `/v1/results/submission/${subAId}`,
    });
    expect(noCookie.statusCode).toBe(401);

    const signedB = server.signCookie(playerBId);
    const forbidden = await server.inject({
      method: "GET",
      url: `/v1/results/submission/${subAId}`,
      headers: { cookie: `oddly_at=${encodeURIComponent(signedB)}` },
    });
    expect(forbidden.statusCode).toBe(403);

    const signedA = server.signCookie(playerAId);
    const okRes = await server.inject({
      method: "GET",
      url: `/v1/results/submission/${subAId}`,
      headers: { cookie: `oddly_at=${encodeURIComponent(signedA)}` },
    });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.json().submission_id).toBe(subAId);
    expect(okRes.json().match.twin_age_band).toBeNull();
  });
});
