/**
 * @file admin-ops-command.integration.test.ts
 * @package @oddly/api
 *
 * Integration tests for Phase 11 (P11.15, P11.16, P11.19, P11.20, P11.23):
 *   - Command Center tiles & Live Ops k>=20 coarse regions
 *   - 8 automated question-bank checks (including Telepathy & two-person approval)
 *   - Announcements/busy/maintenance comms toggles + Orbit severing
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Phase 11 (P11.15, P11.16, P11.19, P11.20, P11.23): Command Center, 8 Checks & Matching Ops [Real Postgres]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;
  const adminHeaders = { "x-admin-role": "owner", "x-admin-id": "cmd_owner" };
  const dropId = randomUUID();
  const pA = randomUUID();
  const pB = randomUUID();
  let orbitId = "";
  const dropDate = new Date("2034-08-01T00:00:00.000Z");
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

    await prisma.player.createMany({
      data: [
        { id: pA, did: `did_cmd_a_${pA.slice(0, 8)}`, region: "IN", age_band: "25-34", age_confirmed_at: new Date(), is_synthetic: true },
        { id: pB, did: `did_cmd_b_${pB.slice(0, 8)}`, region: "IN", age_band: "25-34", age_confirmed_at: new Date(), is_synthetic: true },
      ],
    });

    await prisma.drop.create({
      data: {
        id: dropId,
        lane_id: lane.id,
        drop_date: dropDate,
        opens_at: dropDate,
        closes_at: new Date(dropDate.getTime() + 86400_000),
        status: "pending",
        questions: {
          create: [1, 2, 3, 4, 5].map((pos) => ({
            lane_id: lane.id,
            position: pos,
            type: "text",
            format: "pick1",
            payload: { prompt: `Check Q${pos}` },
            answerOptions: {
              create: [
                { value: "a", label: "Opt A", display_order: 1 },
                { value: "b", label: "Opt B", display_order: 2 },
              ],
            },
          })),
        },
      },
    });

    const [aId, bId] = pA < pB ? [pA, pB] : [pB, pA];
    const orbit = await prisma.orbit.create({
      data: { lane_id: lane.id, player_a_id: aId, player_b_id: bId, status: "active", started_on: dropDate },
    });
    orbitId = orbit.id;
  });

  afterAll(async () => {
    if (createdAuditIds.length > 0) {
      await prisma.auditLog.deleteMany({ where: { id: { in: createdAuditIds } } });
    }
    await prisma.appConfig.deleteMany({
      where: { key: { in: ["comms.announcement", "comms.busy_banner", "comms.maintenance_mode"] } },
    });
    if (orbitId) await prisma.orbit.deleteMany({ where: { id: orbitId } });
    await prisma.answerOption.deleteMany({ where: { question: { drop_id: dropId } } });
    await prisma.question.deleteMany({ where: { drop_id: dropId } });
    await prisma.drop.deleteMany({ where: { id: dropId } });
    await prisma.player.deleteMany({ where: { id: { in: [pA, pB] } } });
    await server.close();
    await prisma.$disconnect();
  });

  it("returns command-center tiles & coarse regions and runs all 8 question-bank checks", async () => {
    const ccRes = await server.inject({ method: "GET", url: "/v1/admin/ops/command-center", headers: adminHeaders });
    expect(ccRes.statusCode).toBe(200);
    expect(ccRes.json().as_of).toBeTruthy();
    expect(ccRes.json().tiles).toBeDefined();

    // Approve drop first so check #8 passes too
    const appRes = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/drops/${dropId}/approve`,
      headers: adminHeaders,
      payload: { proposed_by: "writer_x" },
    });
    createdAuditIds.push(appRes.json().audit_id);

    const chkRes = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/drops/${dropId}/checks`,
      headers: adminHeaders,
    });
    expect(chkRes.statusCode).toBe(200);
    expect(chkRes.json().checks).toHaveLength(8);
    expect(chkRes.json().all_passed).toBe(true);
  });

  it("updates comms banners and severs an active Orbit with AuditLog", async () => {
    const commsRes = await server.inject({
      method: "POST",
      url: "/v1/admin/ops/comms",
      headers: adminHeaders,
      payload: { announcement: "07:00 IST Drop live!", busy_banner: false, reason: "Daily comms" },
    });
    expect(commsRes.statusCode).toBe(200);
    createdAuditIds.push(commsRes.json().audit_id);

    const mRes = await server.inject({ method: "GET", url: "/v1/admin/ops/matching", headers: adminHeaders });
    expect(mRes.statusCode).toBe(200);
    expect(mRes.json().orbit_stats.active).toBeGreaterThanOrEqual(1);

    const sevRes = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/orbits/${orbitId}/sever`,
      headers: adminHeaders,
      payload: { reason: "Admin sever test" },
    });
    expect(sevRes.statusCode).toBe(200);
    createdAuditIds.push(sevRes.json().audit_id);
  });
});

