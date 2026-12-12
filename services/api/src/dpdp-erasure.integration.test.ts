/**
 * @file dpdp-erasure.integration.test.ts
 * @package @oddly/api
 *
 * Integration test for D1.03 ([LAW] DPDP):
 *   - POST /v1/me/export and DELETE /v1/me require signed oddly_at session
 *   - Export includes all B0 player-scoped tables
 *   - DELETE /v1/me leaves zero leftover rows across all B0 tables
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("D1.03 [LAW] DPDP Export & Full Erasure [Real Postgres & Redis]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;
  const accountId = randomUUID();
  const playerId = randomUUID();
  const partnerId = randomUUID();
  const orbitId = randomUUID();
  const dropId = randomUUID();
  const bonusRoundId = randomUUID();
  const dropDate = new Date("2026-12-31T00:00:00.000Z");
  let laneId = "";
  let cookie = "";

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

    const emailHash = `dpdp_${accountId}`;
    await prisma.account.create({
      data: {
        id: accountId,
        google_sub: `dpdp_sub_${accountId}`,
        email_hash: emailHash,
        display_name: "DpdpTester",
      },
    });
    await prisma.player.createMany({
      data: [
        {
          id: playerId,
          did: `did-dpdp-${playerId.slice(0, 8)}`,
          account_id: accountId,
          region: "IN",
          age_band: "25-34",
          age_confirmed_at: new Date(),
          is_synthetic: true,
        },
        {
          id: partnerId,
          did: `did-dpdp-p-${partnerId.slice(0, 8)}`,
          region: "IN",
          age_band: "25-34",
          is_synthetic: true,
        },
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

    const [orbitA, orbitB] = playerId < partnerId ? [playerId, partnerId] : [partnerId, playerId];
    await prisma.orbit.create({
      data: {
        id: orbitId,
        lane_id: laneId,
        player_a_id: orbitA,
        player_b_id: orbitB,
        status: "active",
        started_on: dropDate,
      },
    });

    const trial = await prisma.orbitTrial.create({
      data: {
        orbit_id: orbitId,
        attempt_number: 1,
        started_by: playerId,
        window_ends_at: new Date(Date.now() + 86400_000),
        status: "pending",
      },
    });
    await prisma.orbitTrialAnswer.create({
      data: {
        trial_id: trial.id,
        player_id: playerId,
        prompt_id: "prompt-1",
        choice: "A",
      },
    });

    await prisma.bonusRound.create({
      data: {
        id: bonusRoundId,
        drop_id: dropId,
        lane_id: laneId,
        round_number: 1,
        tie_group_hash: `dpdp-${randomUUID().slice(0, 16)}`,
        question_ids: ["bonus-q1", "bonus-q2", "bonus-q3"],
        closes_at: new Date(Date.now() + 86400_000),
      },
    });
    await prisma.bonusAnswer.create({
      data: { round_id: bonusRoundId, player_id: playerId, answers: { "bonus-q1": "A" } },
    });
    await prisma.bonusResult.create({
      data: { round_id: bonusRoundId, player_id: playerId, bonus_matches: 2, similarity_score: 0.67 },
    });

    await prisma.collectorBadgeDefinition.upsert({
      where: { id: "collector_tier1" },
      update: {},
      create: {
        id: "collector_tier1",
        name: "Dual Lane Explorer",
        description: "Played both Everyday and Memes.",
        icon_key: "badge-dual-lane",
      },
    });
    await prisma.collectorBadge.create({
      data: { player_id: playerId, definition_id: "collector_tier1", is_shared: false },
    });

    await prisma.block.create({
      data: { blocker_id: playerId, blocked_id: partnerId },
    });
    await prisma.laneHistorySignature.create({
      data: {
        player_id: playerId,
        lane_id: laneId,
        signature: Buffer.alloc(32, 1),
        days_active: 3,
      },
    });
    await prisma.report.create({
      data: {
        reporter_id: playerId,
        drop_id: dropId,
        submission_id: partnerId,
        reason: "other",
      },
    });

    const token = await signAccessToken({
      accountId,
      emailHash,
      displayName: "DpdpTester",
    });
    cookie = `oddly_at=${token}`;
  });

  afterAll(async () => {
    await prisma.orbit.deleteMany({ where: { id: orbitId } });
    await prisma.bonusRound.deleteMany({ where: { id: bonusRoundId } });
    await prisma.drop.deleteMany({ where: { id: dropId } });
    await prisma.player.deleteMany({ where: { id: { in: [playerId, partnerId] } } });
    await prisma.account.deleteMany({ where: { id: accountId } });
    await server.close();
    await prisma.$disconnect();
  });

  it("rejects unauthenticated requests, exports all B0 tables, and erases zero-leftover rows", async () => {
    const unauthExport = await server.inject({ method: "POST", url: "/v1/me/export" });
    expect(unauthExport.statusCode).toBe(401);
    const unauthDel = await server.inject({ method: "DELETE", url: "/v1/me" });
    expect(unauthDel.statusCode).toBe(401);

    const exportRes = await server.inject({
      method: "POST",
      url: "/v1/me/export",
      headers: { cookie },
    });
    expect(exportRes.statusCode).toBe(200);
    const ex = exportRes.json();
    expect(ex.orbit_trials).toHaveLength(1);
    expect(ex.orbit_trial_answers).toHaveLength(1);
    expect(ex.bonus_answers).toHaveLength(1);
    expect(ex.bonus_results).toHaveLength(1);
    expect(ex.collector_badges).toHaveLength(1);
    expect(ex.blocks).toHaveLength(1);
    expect(ex.lane_history_signatures).toHaveLength(1);
    expect(ex.reports).toHaveLength(1);

    const delRes = await server.inject({
      method: "DELETE",
      url: "/v1/me",
      headers: { cookie },
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json().ok).toBe(true);

    const counts = await Promise.all([
      prisma.orbitTrial.count({ where: { started_by: playerId } }),
      prisma.orbitTrialAnswer.count({ where: { player_id: playerId } }),
      prisma.bonusAnswer.count({ where: { player_id: playerId } }),
      prisma.bonusResult.count({ where: { player_id: playerId } }),
      prisma.collectorBadge.count({ where: { player_id: playerId } }),
      prisma.block.count({ where: { OR: [{ blocker_id: playerId }, { blocked_id: playerId }] } }),
      prisma.laneHistorySignature.count({ where: { player_id: playerId } }),
      prisma.report.count({ where: { reporter_id: playerId } }),
    ]);
    expect(counts).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });
});

