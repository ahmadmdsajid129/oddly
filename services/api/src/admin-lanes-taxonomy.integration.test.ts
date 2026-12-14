/**
 * @file admin-lanes-taxonomy.integration.test.ts
 * @package @oddly/api
 *
 * Integration tests for Phase 11 (P11.26-P11.28, P11.33, P11.38, P11.43, P11.45):
 *   - Taxonomy tags & vector templates + tag retirement with AuditLog
 *   - Question quality & signals/consent admin view
 *   - Lanes Manager, Gate L-A readiness, Scorecard & matching parameters
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Phase 11 (Addenda A & B): Lanes Ops, Taxonomy & Signals Admin [Real Postgres]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;
  const adminHeaders = { "x-admin-role": "owner", "x-admin-id": "lanes_admin" };
  let tagId = "";
  const createdAuditIds: string[] = [];

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
    await prisma.$connect();
    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();

    const tag = await prisma.tag.create({
      data: {
        key: `test_tag_${randomUUID().slice(0, 8)}`,
        label_i18n: { en: "Test Tag" },
        category: "style",
        is_active: true,
      },
    });
    tagId = tag.id;
  });

  afterAll(async () => {
    if (createdAuditIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { id: { in: createdAuditIds } } });
    }
    if (tagId) await prisma.tag.deleteMany({ where: { id: tagId } });
    await server.close();
    await prisma.$disconnect();
  });

  it("lists taxonomy & templates and retires a tag with AuditLog", async () => {
    const listRes = await server.inject({
      method: "GET",
      url: "/v1/admin/ops/taxonomy-templates",
      headers: adminHeaders,
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().tags.some((t: { id: string }) => t.id === tagId)).toBe(true);

    const retRes = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/tags/${tagId}/retire`,
      headers: adminHeaders,
      payload: { reason: "Retiring test tag" },
    });
    expect(retRes.statusCode).toBe(200);
    expect(retRes.json().tag.status).toBe("retired");
    createdAuditIds.push(retRes.json().audit_id);
  });

  it("serves insights-signals and lanes-ops scorecard & matching configs", async () => {
    const sigRes = await server.inject({
      method: "GET",
      url: "/v1/admin/ops/insights-signals",
      headers: adminHeaders,
    });
    expect(sigRes.statusCode).toBe(200);
    expect(typeof sigRes.json().signals_enabled).toBe("boolean");

    const lanesRes = await server.inject({
      method: "GET",
      url: "/v1/admin/ops/lanes-ops",
      headers: adminHeaders,
    });
    expect(lanesRes.statusCode).toBe(200);
    expect(Array.isArray(lanesRes.json().lanes)).toBe(true);
    expect(Array.isArray(lanesRes.json().matching_configs)).toBe(true);
  });
});
