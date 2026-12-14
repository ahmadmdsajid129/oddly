/**
 * @file admin-p2.integration.test.ts
 * @package @oddly/api
 *
 * Integration tests for remaining Phase 11 tasks:
 *   - P11.06: POST /v1/admin/ops/panel-test
 *   - P11.39: GET /v1/admin/ops/super-twin-stats
 *   - P11.40: GET /v1/admin/ops/held-texts & POST /v1/admin/ops/held-texts/:id/reveal
 *   - P11.41 & P11.42: GET /v1/admin/ops/text-safety & POST /v1/admin/ops/text-safety/kill-switch
 *   - P11.44: GET/POST /v1/admin/ops/notifications-ops
 *   - P11.29 - P11.32: GET /v1/admin/ops/p2-surfaces
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Phase 11 Final Tasks (P11.06, P11.29-32, P11.39-42, P11.44) [Real Postgres]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;
  const adminHeaders = { "x-admin-role": "owner", "x-admin-id": "p2_owner" };
  const playerId = randomUUID();
  const dropId = randomUUID();
  const questionId = randomUUID();
  const answerTextId = randomUUID();
  const testDate = new Date("2034-10-01T00:00:00.000Z");

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
    await prisma.$connect();
    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();

    const lane = await prisma.lane.upsert({
      where: { slug: "everyday" },
      update: { status: "open" },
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

    await prisma.answerText.deleteMany({ where: { drop_date: testDate, lane_id: lane.id } });
    await prisma.question.deleteMany({ where: { drop: { drop_date: testDate, lane_id: lane.id } } });
    await prisma.drop.deleteMany({ where: { drop_date: testDate, lane_id: lane.id } });

    await prisma.drop.create({
      data: {
        id: dropId,
        lane_id: lane.id,
        drop_date: testDate,
        opens_at: testDate,
        closes_at: new Date(testDate.getTime() + 86_400_000),
        status: "pending",
        questions: {
          create: [
            {
              id: questionId,
              lane_id: lane.id,
              position: 1,
              type: "text",
              format: "pick1",
              payload: { prompt: "Held text test prompt" },
            },
          ],
        },
      },
    });

    await prisma.player.create({
      data: {
        id: playerId,
        did: `did-p2-test-${playerId}`,
        region: "IN",
        age_band: "25-34",
        age_confirmed_at: new Date(),
      },
    });

    await prisma.answerText.create({
      data: {
        id: answerTextId,
        submission_id: randomUUID(),
        player_id: playerId,
        question_id: questionId,
        lane_id: lane.id,
        drop_date: testDate,
        raw_text: "I prefer quiet mornings with tea.",
        archetype_key: "quiet_observer",
        confidence: 0.72,
        purge_raw_at: new Date(Date.now() + 86_400_000),
        purge_all_at: new Date(Date.now() + 28 * 86_400_000),
      },
    });
  });

  afterAll(async () => {
    await prisma.answerText.deleteMany({ where: { id: answerTextId } });
    await prisma.question.deleteMany({ where: { id: questionId } });
    await prisma.drop.deleteMany({ where: { id: dropId } });
    await prisma.player.deleteMany({ where: { id: playerId } });
    await prisma.appConfig.deleteMany({
      where: { key: { in: ["feature.say_it_text", "notifications.max_per_day"] } },
    });
    await prisma.appContent.deleteMany({
      where: { key: "push.lane.everyday.reminder" },
    });
    await server.close();
    await prisma.$disconnect();
  });

  it("P11.06 computes panel_entropy and flags skewed options (< 10% or > 75%)", async () => {
    const res = await server.inject({
      method: "POST",
      url: "/v1/admin/ops/panel-test",
      headers: adminHeaders,
      payload: {
        question_id: "q-test-1",
        options: [
          { key: "a", label: "Mostly A", votes: 80 },
          { key: "b", label: "Rare B", votes: 5 },
          { key: "c", label: "Mid C", votes: 15 },
        ],
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(body.total_votes).toBe(100);
    expect(body.panel_entropy).toBeGreaterThan(0);
    expect(body.has_skew_warnings).toBe(true);
    expect(body.flagged_options.map((f: { key: string }) => f.key)).toEqual(["a", "b"]);
  });

  it("P11.39 - P11.42 return Super Twin stats, masked held texts with audited reveal, and text safety controls", async () => {
    const stRes = await server.inject({
      method: "GET",
      url: "/v1/admin/ops/super-twin-stats",
      headers: adminHeaders,
    });
    expect(stRes.statusCode).toBe(200);
    expect(stRes.json().k_anonymity_min).toBe(20);

    const listRes = await server.inject({
      method: "GET",
      url: "/v1/admin/ops/held-texts",
      headers: adminHeaders,
    });
    expect(listRes.statusCode).toBe(200);
    const listed = listRes.json().items.find((i: { id: string }) => i.id === answerTextId);
    expect(listed).toBeDefined();
    expect(listed.masked_preview).toContain("REDACTED");

    const revealRes = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/held-texts/${answerTextId}/reveal`,
      headers: adminHeaders,
      payload: { reason: "Investigating moderation alert #101" },
    });
    expect(revealRes.statusCode).toBe(200);
    expect(revealRes.json().audit_id).toBeTruthy();
    expect(revealRes.json().item.raw_text).toBe("I prefer quiet mornings with tea.");

    const tsRes = await server.inject({
      method: "GET",
      url: "/v1/admin/ops/text-safety",
      headers: adminHeaders,
    });
    expect(tsRes.statusCode).toBe(200);
    expect(tsRes.json().gate_g4.target_model_agreement).toBe(0.85);

    const ksRes = await server.inject({
      method: "POST",
      url: "/v1/admin/ops/text-safety/kill-switch",
      headers: adminHeaders,
      payload: { enabled: false, reason: "Routine safety check" },
    });
    expect(ksRes.statusCode).toBe(200);
    expect(ksRes.json().say_it_enabled).toBe(false);
  });

  it("P11.44 & P11.29-P11.32 manage per-lane notification templates (cap <= 2) and P2 surfaces", async () => {
    const badCapRes = await server.inject({
      method: "POST",
      url: "/v1/admin/ops/notifications-ops",
      headers: adminHeaders,
      payload: {
        lane_key: "everyday",
        template_text: "Today's Everyday Drop is live.",
        max_per_day: 3,
      },
    });
    expect(badCapRes.statusCode).toBe(400);

    const okNotifRes = await server.inject({
      method: "POST",
      url: "/v1/admin/ops/notifications-ops",
      headers: adminHeaders,
      payload: {
        lane_key: "everyday",
        template_text: "Today's Everyday Drop is live.",
        max_per_day: 2,
      },
    });
    expect(okNotifRes.statusCode).toBe(200);
    expect(okNotifRes.json().max_per_day).toBe(2);

    const p2Res = await server.inject({
      method: "GET",
      url: "/v1/admin/ops/p2-surfaces",
      headers: adminHeaders,
    });
    expect(p2Res.statusCode).toBe(200);
    const p2 = p2Res.json();
    expect(p2.ok).toBe(true);
    expect(p2.premium_guardrails.matching_isolation_enforced).toBe(true);
  });
});
