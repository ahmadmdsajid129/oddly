/**
 * @file admin-schedule.integration.test.ts
 * @package @oddly/api
 *
 * Integration tests for Phase 11 (P11.05, P11.07, P11.08, P11.12):
 *   - Scheduling calendar & runway alert levels (<14d yellow, <7d red)
 *   - Two-person approval rule enforcement (proposer !== approver)
 *   - Extend Drop window + Pull question + AuditLog viewer
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Phase 11 (P11.05, P11.07, P11.08, P11.12): Schedule, Two-Person Approval & Live Ops [Real Postgres]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;
  const adminHeaders = { "x-admin-role": "owner", "x-admin-id": "approver_b" };
  const dropId = randomUUID();
  const qId = randomUUID();
  const futureDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
  futureDate.setUTCHours(0, 0, 0, 0);
  const createdAuditIds: string[] = [];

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

    await prisma.drop.deleteMany({ where: { lane_id: lane.id, drop_date: futureDate } });
    await prisma.drop.create({
      data: {
        id: dropId,
        lane_id: lane.id,
        drop_date: futureDate,
        opens_at: futureDate,
        closes_at: new Date(futureDate.getTime() + 86400_000),
        status: "pending",
        questions: {
          create: [
            {
              id: qId,
              lane_id: lane.id,
              position: 1,
              type: "text",
              format: "pick1",
              payload: { prompt: "Schedule test Q1" },
            },
          ],
        },
      },
    });
  });

  afterAll(async () => {
    if (createdAuditIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { id: { in: createdAuditIds } } });
    }
    await prisma.question.deleteMany({ where: { id: qId } });
    await prisma.drop.deleteMany({ where: { id: dropId } });
    await server.close();
    await prisma.$disconnect();
  });

  it("returns runway buffer status and 30-day schedule", async () => {
    const res = await server.inject({
      method: "GET",
      url: "/v1/admin/ops/schedule",
      headers: adminHeaders,
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(Array.isArray(body.runway)).toBe(true);
    expect(body.schedule.some((d: { id: string }) => d.id === dropId)).toBe(true);
  });

  it("enforces two-person approval rule (proposer !== approver)", async () => {
    const selfRes = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/drops/${dropId}/approve`,
      headers: adminHeaders,
      payload: { proposed_by: "approver_b" },
    });
    expect(selfRes.statusCode).toBe(403);
    expect(selfRes.json().error).toBe("TWO_PERSON_RULE_VIOLATION");

    const okRes = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/drops/${dropId}/approve`,
      headers: adminHeaders,
      payload: { proposed_by: "writer_a", reason: "Reviewed & approved" },
    });
    expect(okRes.statusCode).toBe(200);
    expect(okRes.json().approved_by).toBe("approver_b");
    createdAuditIds.push(okRes.json().audit_id);
  });

  it("extends drop window, pulls a question, and records AuditLog entries", async () => {
    const extRes = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/drops/${dropId}/extend`,
      headers: adminHeaders,
      payload: { extend_minutes: 30, reason: "High late traffic" },
    });
    expect(extRes.statusCode).toBe(200);
    createdAuditIds.push(extRes.json().audit_id);

    const pullRes = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/questions/${qId}/pull`,
      headers: adminHeaders,
      payload: { reason: "Typo reported" },
    });
    expect(pullRes.statusCode).toBe(200);
    expect(pullRes.json().is_pulled).toBe(true);
    createdAuditIds.push(pullRes.json().audit_id);

    const logsRes = await server.inject({
      method: "GET",
      url: "/v1/admin/ops/audit-logs",
      headers: adminHeaders,
    });
    expect(logsRes.statusCode).toBe(200);
    const logs = logsRes.json().logs as Array<{ id: string }>;
    expect(logs.some((l) => l.id === pullRes.json().audit_id)).toBe(true);
  });
});

