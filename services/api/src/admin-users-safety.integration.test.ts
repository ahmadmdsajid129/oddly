/**
 * @file admin-users-safety.integration.test.ts
 * @package @oddly/api
 *
 * Integration tests for Phase 11 (P11.13, P11.14, P11.17, P11.18, P11.24):
 *   - Masked user list, logged reveal with mandatory reason, idempotent suspend
 *   - Reports SLA queue with templates & DPDP retention view
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Phase 11 (P11.14, P11.17, P11.18, P11.24): Users Drawer, Idempotent Audit & DPDP [Real Postgres]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;
  const adminHeaders = { "x-admin-role": "owner", "x-admin-id": "p11_safety_lead" };
  const playerId = randomUUID();
  const secretDid = `did_secret_${playerId.slice(0, 12)}`;
  const createdAuditIds: string[] = [];

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
    await prisma.$connect();
    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();

    await prisma.player.create({
      data: {
        id: playerId,
        did: secretDid,
        region: "IN",
        age_band: "25-34",
        age_confirmed_at: new Date(),
        is_synthetic: true,
      },
    });
  });

  afterAll(async () => {
    if (createdAuditIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { id: { in: createdAuditIds } } });
    }
    await prisma.player.deleteMany({ where: { id: playerId } });
    await server.close();
    await prisma.$disconnect();
  });

  it("masks did in /users and logs reveal with mandatory reason", async () => {
    const listRes = await server.inject({
      method: "GET",
      url: `/v1/admin/ops/users?q=${playerId}`,
      headers: adminHeaders,
    });
    expect(listRes.statusCode).toBe(200);
    const found = listRes.json().users.find((u: { id: string }) => u.id === playerId);
    expect(found).toBeDefined();
    expect(found.did_masked).toContain("did_****");
    expect(found.did_masked).not.toBe(secretDid);

    const revRes = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/users/${playerId}/reveal`,
      headers: adminHeaders,
      payload: { reason: "Investigating abuse ticket #101" },
    });
    expect(revRes.statusCode).toBe(200);
    expect(revRes.json().did).toBe(secretDid);
    createdAuditIds.push(revRes.json().audit_id);
  });

  it("enforces idempotency key on suspend_user and serves reports-sla & dpdp views", async () => {
    const idemKey = `idem_susp_${randomUUID().slice(0, 8)}`;
    const s1 = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/users/${playerId}/suspend`,
      headers: { ...adminHeaders, "x-idempotency-key": idemKey },
      payload: { reason: "Repeated abuse" },
    });
    expect(s1.statusCode).toBe(200);
    expect(s1.json().idempotent_replay).toBe(false);
    createdAuditIds.push(s1.json().audit_id);

    const s2 = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/users/${playerId}/suspend`,
      headers: { ...adminHeaders, "x-idempotency-key": idemKey },
      payload: { reason: "Repeated abuse" },
    });
    expect(s2.statusCode).toBe(200);
    expect(s2.json().idempotent_replay).toBe(true);
    expect(s2.json().audit_id).toBe(s1.json().audit_id);

    const slaRes = await server.inject({ method: "GET", url: "/v1/admin/ops/reports-sla", headers: adminHeaders });
    expect(slaRes.statusCode).toBe(200);
    expect(Array.isArray(slaRes.json().templates)).toBe(true);

    const dpdpRes = await server.inject({ method: "GET", url: "/v1/admin/ops/dpdp", headers: adminHeaders });
    expect(dpdpRes.statusCode).toBe(200);
    expect(Array.isArray(dpdpRes.json().retention_policies)).toBe(true);
  });
});

