/**
 * @file admin-import.integration.test.ts
 * @package @oddly/api
 *
 * Integration tests for Phase 11 (P11.03 & P11.04):
 *   - POST /v1/admin/ops/drops/import dry-run validation
 *   - Rejects forbidden-topic prompts & invalid format option counts
 *   - Imports valid Drop schedule and writes AuditLog entry
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

function makeValidDrop(dropDate: string) {
  return {
    lane: "everyday",
    drop_date: dropDate,
    questions: [
      {
        position: 1,
        format: "pick1",
        prompt: "Coffee or chai at 7am?",
        options: [
          { value: "chai", label: "Chai" },
          { value: "coffee", label: "Coffee" },
        ],
        tags: ["food-style"],
      },
      {
        position: 2,
        format: "slider7",
        prompt: "Weekend alarm tolerance?",
        options: [],
        tags: ["sleep-and-time"],
      },
      {
        position: 3,
        format: "pick2of6",
        prompt: "Pick two desk essentials",
        options: [
          { value: "a", label: "Mug" },
          { value: "b", label: "Lamp" },
          { value: "c", label: "Pen" },
          { value: "d", label: "Pad" },
          { value: "e", label: "Plant" },
          { value: "f", label: "Clock" },
        ],
        tags: ["daily-habits"],
      },
      {
        position: 4,
        format: "rank3",
        prompt: "Rank these snacks",
        options: [
          { value: "s1", label: "Samosa" },
          { value: "s2", label: "Popcorn" },
          { value: "s3", label: "Peanuts" },
        ],
        tags: ["food-style"],
      },
      {
        position: 5,
        format: "pick1",
        prompt: "Window or aisle seat?",
        options: [
          { value: "w", label: "Window" },
          { value: "a", label: "Aisle" },
        ],
        tags: ["quirks"],
      },
    ],
  };
}

describe("Phase 11 (P11.03 & P11.04): Admin Bulk Drop Import & Validation [Real Postgres]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;
  const adminHeaders = { "x-admin-role": "owner", "x-admin-id": "p11_admin" };
  const testDate = new Date("2034-06-01T00:00:00.000Z");
  let auditId: string | null = null;

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
    await prisma.$connect();
    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();

    await prisma.lane.upsert({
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
  });

  afterAll(async () => {
    if (auditId) {
      await prisma.auditLog.deleteMany({ where: { id: auditId } });
    }
    await prisma.answerOption.deleteMany({
      where: { question: { drop: { drop_date: testDate } } },
    });
    await prisma.question.deleteMany({ where: { drop: { drop_date: testDate } } });
    await prisma.drop.deleteMany({ where: { drop_date: testDate } });
    await server.close();
    await prisma.$disconnect();
  });

  it("rejects forbidden topics and invalid option counts with 400 VALIDATION_FAILED", async () => {
    const bad = makeValidDrop("2034-06-01");
    bad.questions[0]!.prompt = "Which election party do you support?";
    bad.questions[2]!.options = [{ value: "only1", label: "Only one" }];

    const res = await server.inject({
      method: "POST",
      url: "/v1/admin/ops/drops/import",
      headers: adminHeaders,
      payload: { drops: [bad], dry_run: true },
    });

    expect(res.statusCode).toBe(400);
    const body = res.json();
    expect(body.error).toBe("VALIDATION_FAILED");
    expect(body.errors.some((e: string) => e.includes("forbidden-topics"))).toBe(true);
    expect(body.errors.some((e: string) => e.includes("pick2of6"))).toBe(true);
  });

  it("supports dry_run and real import with AuditLog entry", async () => {
    const valid = makeValidDrop("2034-06-01");

    const dryRes = await server.inject({
      method: "POST",
      url: "/v1/admin/ops/drops/import",
      headers: adminHeaders,
      payload: { drops: [valid], dry_run: true },
    });
    expect(dryRes.statusCode).toBe(200);
    expect(dryRes.json().dryRun).toBe(true);
    expect(dryRes.json().audit_id).toBeNull();

    const realRes = await server.inject({
      method: "POST",
      url: "/v1/admin/ops/drops/import",
      headers: adminHeaders,
      payload: { drops: [valid], dry_run: false, reason: "P11.03 import test" },
    });
    expect(realRes.statusCode).toBe(200);
    const body = realRes.json();
    expect(body.ok).toBe(true);
    expect(body.importedDrops).toBe(1);
    expect(body.importedQuestions).toBe(5);
    expect(body.audit_id).toBeTruthy();
    auditId = body.audit_id;
  });
});

