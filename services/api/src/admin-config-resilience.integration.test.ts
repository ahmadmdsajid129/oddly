/**
 * @file admin-config-resilience.integration.test.ts
 * @package @oddly/api
 *
 * Integration tests for Phase 11 (P11.09, P11.11, P11.21, P11.22):
 *   - app_config update + AuditLog + one-click rollback
 *   - app_content and pages markdown upsert
 *   - Degradation ladder override, Incident Mode toggle, and timeline
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";
import { DegradationManager } from "./resilience/degradation.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Phase 11 (P11.09, P11.11, P11.21, P11.22): Config Rollback & Incident Mode [Real Postgres]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;
  const adminHeaders = { "x-admin-role": "owner", "x-admin-id": "p11_ops_owner" };
  const testConfigKey = "test.p11_rollback_key";
  const testContentKey = "test.p11_copy_key";
  const testPageSlug = "test-p11-page";
  const createdAuditIds: string[] = [];

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
    await prisma.$connect();
    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();

    await prisma.appConfig.upsert({
      where: { key: testConfigKey },
      update: { value: 10 },
      create: { key: testConfigKey, value: 10 },
    });
  });

  afterAll(async () => {
    DegradationManager.setManualOverride(null);
    await prisma.appConfig.deleteMany({ where: { key: { in: [testConfigKey, "incident_mode.active"] } } });
    await prisma.appContent.deleteMany({ where: { key: testContentKey } });
    await prisma.page.deleteMany({ where: { slug: testPageSlug } });
    if (createdAuditIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { id: { in: createdAuditIds } } });
    }
    await server.close();
    await prisma.$disconnect();
  });

  it("updates app_config, records AuditLog, and rolls back to prior value", async () => {
    const putRes = await server.inject({
      method: "PUT",
      url: `/v1/admin/ops/config/${testConfigKey}`,
      headers: adminHeaders,
      payload: { value: 42, reason: "Test bump" },
    });
    expect(putRes.statusCode).toBe(200);
    const updateAuditId = putRes.json().audit_id;
    createdAuditIds.push(updateAuditId);

    const rbRes = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/config/${updateAuditId}/rollback`,
      headers: adminHeaders,
    });
    expect(rbRes.statusCode).toBe(200);
    expect(rbRes.json().config.value).toBe(10);
    createdAuditIds.push(rbRes.json().audit_id);
  });

  it("upserts app_content and pages markdown with AuditLog", async () => {
    const cRes = await server.inject({
      method: "PUT",
      url: "/v1/admin/ops/content",
      headers: adminHeaders,
      payload: { key: testContentKey, locale: "en", value: "Hello Oddly" },
    });
    expect(cRes.statusCode).toBe(200);
    createdAuditIds.push(cRes.json().audit_id);

    const pRes = await server.inject({
      method: "PUT",
      url: `/v1/admin/ops/pages/${testPageSlug}`,
      headers: adminHeaders,
      payload: { title: "Test Page", body_md: "# Heading" },
    });
    expect(pRes.statusCode).toBe(200);
    createdAuditIds.push(pRes.json().audit_id);
  });

  it("controls degradation ladder override and Incident Mode with timeline", async () => {
    const degRes = await server.inject({
      method: "POST",
      url: "/v1/admin/ops/degradation",
      headers: adminHeaders,
      payload: { level: 2, reason: "Spike drill" },
    });
    expect(degRes.statusCode).toBe(200);
    expect(degRes.json().degradation_level).toBe(2);
    createdAuditIds.push(degRes.json().audit_id);

    const incRes = await server.inject({
      method: "POST",
      url: "/v1/admin/ops/incident-mode",
      headers: adminHeaders,
      payload: { active: true, reason: "Emergency drill" },
    });
    expect(incRes.statusCode).toBe(200);
    expect(incRes.json().incident_active).toBe(true);
    expect(incRes.json().degradation_level).toBe(3);
    createdAuditIds.push(incRes.json().audit_id);

    const resGet = await server.inject({
      method: "GET",
      url: "/v1/admin/ops/resilience",
      headers: adminHeaders,
    });
    expect(resGet.statusCode).toBe(200);
    expect(resGet.json().incident_active).toBe(true);
    expect(resGet.json().timeline.length).toBeGreaterThanOrEqual(2);
  });
});

