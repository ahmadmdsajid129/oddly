/**
 * @file rate-limit-proxy.integration.test.ts
 * @package @oddly/api
 *
 * Integration tests for Phase D3 (D3.05):
 *   - Verifies trustProxy + CGNAT-safe keyGenerator behind X-Forwarded-For proxy
 *   - Confirms distinct devices sharing a proxy/CGNAT IP do not trigger false 429s
 *   - Confirms excessive single-IP burst over IP_RATE_LIMIT_CEILING returns 429
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { buildServer } from "./server.js";

describe("Phase D3 (D3.05): Proxy-Aware Rate Limiting [Real Redis]", () => {
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    app = await buildServer({
      logger: false,
      underPressure: false,
      ipRateLimitCeiling: 30,
      allowList: [],
    });
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("allows multiple distinct players behind a shared CGNAT/proxy IP without false 429s", async () => {
    const sharedCgnatIp = "203.0.113.42";
    for (let i = 0; i < 10; i++) {
      const res = await app.inject({
        method: "GET",
        url: "/health",
        headers: {
          "x-forwarded-for": sharedCgnatIp,
          "x-device-id": `did_cgnat_${i}`,
        },
      });
      expect(res.statusCode).toBe(200);
    }
  });

  it("throttles single-IP burst exceeding IP ceiling with 429 IP_RATE_LIMIT_EXCEEDED", async () => {
    const burstIp = "203.0.113.99";
    let hit429 = false;
    for (let i = 0; i < 35; i++) {
      const res = await app.inject({
        method: "GET",
        url: "/health",
        headers: {
          "x-forwarded-for": burstIp,
          "x-device-id": `did_burst_${i}`,
        },
      });
      if (res.statusCode === 429) {
        hit429 = true;
        expect(res.json().error).toBe("IP_RATE_LIMIT_EXCEEDED");
        break;
      }
    }
    expect(hit429).toBe(true);
  });
});

