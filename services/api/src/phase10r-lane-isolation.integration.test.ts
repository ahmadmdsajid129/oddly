/**
 * @file phase10r-lane-isolation.integration.test.ts
 * @package @oddly/api
 *
 * Integration test for Phase 10R (P10R.04, P10R.05, P10R.06):
 *   - GET /v1/globe?lane=memes filters by lane and enforces k >= 20 anonymity
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { buildServer } from "./server.js";

describe("Phase 10R (P10R.04): Twin Globe lane filter & k>=20 anonymity", () => {
  let server: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();
  });

  afterAll(async () => {
    await server.close();
  });

  it("accepts ?lane=memes and enforces k>=20 (zero invented arcs on small pool)", async () => {
    const res = await server.inject({
      method: "GET",
      url: "/v1/globe?lane=memes",
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(Array.isArray(body.arcs)).toBe(true);
    for (const arc of body.arcs) {
      expect(arc.count).toBeGreaterThanOrEqual(20);
    }
  });
});

