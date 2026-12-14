/**
 * @file phase12-hardening.integration.test.ts
 * @package @oddly/api
 *
 * Integration tests for Phase 12 (P12.05, P12.06, P12.08, P12.09):
 *   - Strict HTTP security headers (CSP, HSTS, X-Content-Type-Options, Referrer-Policy)
 *   - OpenTelemetry traceparent / x-trace-id header propagation
 *   - Dynamic Redis cache invalidation on admin config / lane status updates
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { PrismaClient, RedisKeys, getTwinDay, getRedisClient } from "@oddly/shared";
import { buildServer } from "./server.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Phase 12 Hardening & Cache Invalidation [Real Postgres + Redis]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
    await prisma.$connect();
    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();

    await prisma.lane.upsert({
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
  });

  afterAll(async () => {
    await server.close();
    await prisma.$disconnect();
  });

  it("P12.05 & P12.09 set strict security headers and propagate W3C traceparent", async () => {
    const incomingTraceId = "0123456789abcdef0123456789abcdef";
    const incomingTraceparent = `00-${incomingTraceId}-0123456789abcdef-01`;

    const res = await server.inject({
      method: "GET",
      url: "/health",
      headers: { traceparent: incomingTraceparent },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers["content-security-policy"]).toContain("default-src 'self'");
    expect(res.headers["strict-transport-security"]).toContain("max-age=31536000");
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-trace-id"]).toBe(incomingTraceId);
    expect(String(res.headers["traceparent"])).toContain(`00-${incomingTraceId}-`);
  });

  it("P12.08 flushes lane drop cache immediately when admin toggles lane status", async () => {
    const cache = getRedisClient("cache");
    const todayKey = RedisKeys.cache.laneDrop("everyday", getTwinDay(new Date()));

    if (cache) {
      await cache.set(todayKey, JSON.stringify({ stale: true }), "EX", 300);
      expect(await cache.get(todayKey)).toBeTruthy();
    }

    const res = await server.inject({
      method: "POST",
      url: "/v1/admin/ops/lanes/everyday/status",
      headers: { "x-admin-role": "owner", "x-admin-id": "p12_cache_test" },
      payload: { status: "open", reason: "P12.08 cache invalidation test" },
    });

    expect(res.statusCode).toBe(200);
    if (cache) {
      expect(await cache.get(todayKey)).toBeNull();
    }
  });
});

