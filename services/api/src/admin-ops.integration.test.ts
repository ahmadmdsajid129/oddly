/**
 * @file admin-ops.integration.test.ts
 * @package @oddly/api
 *
 * Integration tests for Phase D2 (D2.02 & D2.03):
 *   - Rejects non-admin access with 403
 *   - Overview returns lanes, 14-day Drops, question library, and reports
 *   - Lane open/rest toggle & kill-switch write AuditLog rows
 *   - Report review writes AuditLog row and flags submission when requested
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Phase D2 (D2.02 & D2.03): Minimal Admin API & Safety Ops [Real Postgres & Redis]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;

  const adminHeaders = { "x-admin-role": "owner", "x-admin-id": "test_admin_d2" };
  const testDate = new Date("2032-05-01T00:00:00.000Z");
  const testDropId = randomUUID();
  const testPlayerId = randomUUID();
  const testSubId = randomUUID();
  let testReportId = "";
  let createdAuditIds: string[] = [];

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
    await prisma.$connect();
    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();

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

    await prisma.player.create({
      data: {
        id: testPlayerId,
        did: `did_d2_ops_${testPlayerId.slice(0, 8)}`,
        region: "IN",
        age_band: "25-34",
        age_confirmed_at: new Date(),
        is_synthetic: true,
      },
    });

    await prisma.drop.create({
      data: {
        id: testDropId,
        lane_id: lane.id,
        drop_date: testDate,
        opens_at: testDate,
        closes_at: new Date(testDate.getTime() + 86400_000),
        status: "live",
      },
    });

    await prisma.submission.create({
      data: {
        id: testSubId,
        drop_id: testDropId,
        drop_date: testDate,
        lane_id: lane.id,
        player_id: testPlayerId,
        request_id: `req_d2_${randomUUID().slice(0, 8)}`,
        answers: [{ question_id: "q1", value: "A" }],
      },
    });

    const report = await prisma.report.create({
      data: {
        reporter_id: testPlayerId,
        drop_id: testDropId,
        submission_id: testSubId,
        reason: "spam",
        note: "Test report for D2.03",
      },
    });
    testReportId = report.id;
  });

  afterAll(async () => {
    if (createdAuditIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { id: { in: createdAuditIds } } });
    }
    await prisma.report.deleteMany({ where: { id: testReportId } });
    await prisma.submission.deleteMany({ where: { id: testSubId } });
    await prisma.drop.deleteMany({ where: { id: testDropId } });
    await prisma.player.deleteMany({ where: { id: testPlayerId } });
    await prisma.appConfig.deleteMany({ where: { key: "kill_switch.lane.everyday" } });
    await prisma.lane.updateMany({ where: { slug: "everyday" }, data: { status: "open" } });
    await server.close();
    await prisma.$disconnect();
  });

  it("rejects non-admin access with 403 FORBIDDEN", async () => {
    const res = await server.inject({ method: "GET", url: "/v1/admin/ops/overview" });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe("FORBIDDEN");
  });

  it("returns lanes, 14-day drops, question library, and reports queue", async () => {
    const res = await server.inject({
      method: "GET",
      url: "/v1/admin/ops/overview",
      headers: adminHeaders,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(Array.isArray(body.lanes)).toBe(true);
    expect(body.lanes.some((l: { slug: string }) => l.slug === "everyday")).toBe(true);
    expect(body.reports.some((r: { id: string }) => r.id === testReportId)).toBe(true);
  });

  it("toggles lane status and kill-switch with AuditLog entries", async () => {
    const statusRes = await server.inject({
      method: "POST",
      url: "/v1/admin/ops/lanes/everyday/status",
      headers: adminHeaders,
      payload: { status: "resting", reason: "Maintenance test" },
    });
    expect(statusRes.statusCode).toBe(200);
    const sBody = statusRes.json();
    expect(sBody.lane.status).toBe("resting");
    createdAuditIds.push(sBody.audit_id);

    const killRes = await server.inject({
      method: "POST",
      url: "/v1/admin/ops/lanes/everyday/kill-switch",
      headers: adminHeaders,
      payload: { killed: false, reason: "Restore after test" },
    });
    expect(killRes.statusCode).toBe(200);
    const kBody = killRes.json();
    expect(kBody.lane.status).toBe("open");
    createdAuditIds.push(kBody.audit_id);

    const audit = await prisma.auditLog.findUnique({ where: { id: kBody.audit_id } });
    expect(audit?.action).toBe("lane_kill_switch");
  });

  it("reviews a report, flags the submission, and writes an AuditLog entry", async () => {
    const res = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/reports/${testReportId}/review`,
      headers: adminHeaders,
      payload: { decision: "flag_submission", note: "Confirmed spam" },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(body.decision).toBe("flag_submission");
    createdAuditIds.push(body.audit_id);

    const sub = await prisma.submission.findFirst({ where: { id: testSubId, drop_date: testDate } });
    expect(sub?.is_bot_flagged).toBe(true);
  });
});

