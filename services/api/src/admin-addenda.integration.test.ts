/**
 * @file admin-addenda.integration.test.ts
 * @package @oddly/api
 *
 * Integration tests for Phase 11 (P11.34, P11.36, P11.37, P11.49):
 *   - 24h missing-drop alerts in /v1/admin/ops/schedule
 *   - Entropy & tie-risk summary + 9 checks in /v1/admin/ops/drops/:id/checks
 *   - Bonus round monitoring dashboard /v1/admin/ops/bonus-monitoring
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Phase 11 (P11.34, P11.36, P11.37, P11.49): Entropy Checks & Bonus Monitoring [Real Postgres]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;
  const adminHeaders = { "x-admin-role": "owner", "x-admin-id": "addenda_owner" };
  const dropId = randomUUID();
  const dropDate = new Date("2034-09-01T00:00:00.000Z");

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
            format: pos <= 3 ? "pick2of6" : "pick1",
            payload: { prompt: `Entropy Q${pos}` },
            answerOptions: {
              create: (pos <= 3 ? [1, 2, 3, 4, 5, 6] : [1, 2]).map((n) => ({
                value: `v${n}`,
                label: `Opt ${n}`,
                display_order: n,
              })),
            },
          })),
        },
      },
    });
  });

  afterAll(async () => {
    await prisma.answerOption.deleteMany({ where: { question: { drop_id: dropId } } });
    await prisma.question.deleteMany({ where: { drop_id: dropId } });
    await prisma.drop.deleteMany({ where: { id: dropId } });
    await server.close();
    await prisma.$disconnect();
  });

  it("returns missing_drop_24h in /schedule and entropy_summary + lane_active in /checks", async () => {
    const schedRes = await server.inject({ method: "GET", url: "/v1/admin/ops/schedule", headers: adminHeaders });
    expect(schedRes.statusCode).toBe(200);
    expect(Array.isArray(schedRes.json().missing_drop_24h)).toBe(true);

    const chkRes = await server.inject({
      method: "POST",
      url: `/v1/admin/ops/drops/${dropId}/checks`,
      headers: adminHeaders,
    });
    expect(chkRes.statusCode).toBe(200);
    const body = chkRes.json();
    expect(body.checks.some((c: { name: string }) => c.name === "lane_active_status")).toBe(true);
    expect(body.entropy_summary.highEntropyQuestionsCount).toBe(3);
    expect(body.entropy_summary.isEntropySufficient).toBe(true);
  });

  it("serves bonus-monitoring aggregate dashboard", async () => {
    const res = await server.inject({
      method: "GET",
      url: "/v1/admin/ops/bonus-monitoring",
      headers: adminHeaders,
    });
    expect(res.statusCode).toBe(200);
    expect(Array.isArray(res.json().rounds)).toBe(true);
  });
});

