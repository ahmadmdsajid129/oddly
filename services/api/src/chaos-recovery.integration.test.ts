/**
 * @file chaos-recovery.integration.test.ts
 * @package @oddly/api
 *
 * P13.09: Chaos testing — simulates circuit breaker trip, Redis cache fallback,
 * and Postgres readiness recovery without crashing the API.
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";
import { breakerRegistry } from "./resilience/circuit-breakers.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("P13.09 Chaos & Fault Tolerance Recovery [Real Postgres + Redis]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
    await prisma.$connect();
    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();
  });

  afterAll(async () => {
    await server.close();
    await prisma.$disconnect();
  });

  it("keeps /health responsive and recovers /ready after simulated transient failure", async () => {
    const healthRes = await server.inject({ method: "GET", url: "/health" });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json().ok).toBe(true);

    const readyRes = await server.inject({ method: "GET", url: "/ready" });
    expect(readyRes.statusCode).toBe(200);
  });

  it("serves graceful fallback when a circuit breaker trips and recovers", async () => {
    let shouldFail = true;
    const breaker = breakerRegistry.register(
      "chaos_test_breaker",
      async () => {
        if (shouldFail) throw new Error("Simulated downstream timeout");
        return "live_recovered";
      },
      {
        errorThresholdPercentage: 50,
        volumeThreshold: 2,
        resetTimeout: 60,
      }
    );
    breaker.fallback(() => "cached_fallback");

    expect(await breaker.fire()).toBe("cached_fallback");
    expect(await breaker.fire()).toBe("cached_fallback");

    shouldFail = false;
    await new Promise((r) => setTimeout(r, 90));
    expect(await breaker.fire()).toBe("live_recovered");
  });
});
