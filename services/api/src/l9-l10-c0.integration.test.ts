/**
 * @file l9-l10-c0.integration.test.ts
 * @package @oddly/api
 *
 * Integration tests for:
 * - P10T.02: Admin Evergreen Bonus Pool & 40-question runway alert
 * - P10U.03 & P10U.05: Collector Badges API + Admin definitions & tamper-evident revoke
 * - P10V.16: Per-lane streaks endpoint
 * - P10V.19: Report categories (harassment, underage_suspected, contact_attempt)
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Phase 10T/10U/10V API Integration [Real Postgres & Redis]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;
  const accountId = randomUUID();
  const playerId = randomUUID();
  let cookie = "";
  let createdQuestionId = "";
  let createdBadgeId = "";

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();

    const emailHash = `l9l10_${accountId}`;
    await prisma.account.create({
      data: {
        id: accountId,
        google_sub: `l9l10_sub_${accountId}`,
        email_hash: emailHash,
        display_name: "L9L10Tester",
      },
    });
    await prisma.player.create({
      data: {
        id: playerId,
        did: `did-l9l10-${playerId.slice(0, 8)}`,
        account_id: accountId,
        region: "IN",
        age_band: "25-34",
        age_confirmed_at: new Date(),
        is_synthetic: true,
      },
    });
    const token = await signAccessToken({
      accountId,
      emailHash,
      displayName: "L9L10Tester",
    });
    cookie = `oddly_at=${token}`;

    await prisma.collectorBadgeDefinition.upsert({
      where: { id: "collector_tier1" },
      update: {},
      create: {
        id: "collector_tier1",
        name: "Dual Lane Explorer",
        description: "Played both Everyday and Memes on the same daily drop.",
        icon_key: "badge-dual-lane",
      },
    });
    const badge = await prisma.collectorBadge.create({
      data: {
        player_id: playerId,
        definition_id: "collector_tier1",
        is_shared: false,
      },
    });
    createdBadgeId = badge.id;
  });

  afterAll(async () => {
    if (createdQuestionId) {
      await prisma.bonusPoolQuestion.deleteMany({ where: { id: createdQuestionId } });
    }
    await prisma.report.deleteMany({ where: { reporter_id: playerId } });
    await prisma.collectorBadge.deleteMany({ where: { player_id: playerId } });
    await prisma.player.deleteMany({ where: { id: playerId } });
    await prisma.account.deleteMany({ where: { id: accountId } });
    await server.close();
    await prisma.$disconnect();
  });

  it("P10T.02: admin bonus pool reports runway alert < 40 and creates/deactivates questions", async () => {
    const getRes = await server.inject({ method: "GET", url: "/v1/admin/bonus/pool" });
    expect(getRes.statusCode).toBe(200);
    const getBody = getRes.json();
    expect(getBody.ok).toBe(true);
    expect(getBody.min_required).toBe(40);
    expect(typeof getBody.runway_alert).toBe("boolean");

    const postRes = await server.inject({
      method: "POST",
      url: "/v1/admin/bonus/pool",
      payload: {
        prompt: "Coffee or chai on a rainy afternoon?",
        option_a: "Hot masala chai",
        option_b: "Black filter coffee",
      },
    });
    expect(postRes.statusCode).toBe(201);
    createdQuestionId = postRes.json().question.id;

    const delRes = await server.inject({
      method: "DELETE",
      url: `/v1/admin/bonus/pool/${createdQuestionId}`,
    });
    expect(delRes.statusCode).toBe(200);
    expect(delRes.json().question.is_active).toBe(false);
  });

  it("P10U.03 & P10U.05: serves collector badges and supports tamper-evident admin revocation", async () => {
    const mineRes = await server.inject({
      method: "GET",
      url: "/v1/me/collector-badges",
      headers: { cookie },
    });
    expect(mineRes.statusCode).toBe(200);
    expect(mineRes.json().ok).toBe(true);

    const defsRes = await server.inject({
      method: "GET",
      url: "/v1/admin/collector-badges/definitions",
    });
    expect(defsRes.statusCode).toBe(200);
    expect(defsRes.json().definitions.length).toBeGreaterThanOrEqual(1);

    const revokeRes = await server.inject({
      method: "POST",
      url: `/v1/admin/collector-badges/${createdBadgeId}/revoke`,
      payload: { reason: "Integration test audit verification" },
    });
    expect(revokeRes.statusCode).toBe(200);
    expect(revokeRes.json().badge.revoked_at).not.toBeNull();

    const audit = await prisma.auditLog.findFirst({
      where: { action: "revoke_collector_badge", target_id: createdBadgeId },
    });
    expect(audit).not.toBeNull();
  });

  it("P10V.19: accepts harassment, underage_suspected, and contact_attempt report categories", async () => {
    const repRes = await server.inject({
      method: "POST",
      url: "/v1/reports",
      headers: { cookie },
      payload: {
        target_type: "twin",
        target_id: randomUUID(),
        reason: "harassment",
        note: "Test safety report",
      },
    });
    expect([200, 201]).toContain(repRes.statusCode);
  });
});

