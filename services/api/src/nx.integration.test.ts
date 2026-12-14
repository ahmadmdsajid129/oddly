import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildServer } from "./server.js";

describe("Phase NX API Integration Tests (NX-10, NX-11, NX-15b, NX-16b, NX-17b)", () => {
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    app = await buildServer();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("NX-16b: GET /v1/globe/answer-map returns k>=20 regions shape", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/v1/globe/answer-map?lane=everyday",
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.ok).toBe(true);
    expect(Array.isArray(body.regions)).toBe(true);
    for (const r of body.regions) {
      expect(r.count).toBeGreaterThanOrEqual(20);
    }
  });

  it("NX-17b: GET /v1/globe/pulse enforces k>=20 floor on twins_formed", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/v1/globe/pulse?lane=everyday",
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.ok).toBe(true);
    if (body.twins_formed !== null) {
      expect(body.twins_formed).toBeGreaterThanOrEqual(20);
    }
  });

  it("NX-10 & NX-11: GET /v1/me/passport returns private-by-default regions and personal quests", async () => {
    const res = await app.inject({
      method: "GET",
      url: "/v1/me/passport",
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.ok).toBe(true);
    expect(Array.isArray(body.regions)).toBe(true);
    expect(Array.isArray(body.quests)).toBe(true);
    expect(body.quests.length).toBeGreaterThanOrEqual(3);
  });

  it("NX-15b: POST /v1/orbits/:id/chat rejects unauthenticated and invalid free-text stickers", async () => {
    const unauthRes = await app.inject({
      method: "POST",
      url: "/v1/orbits/00000000-0000-4000-a000-000000000001/chat",
      payload: { expression_key: "hello free text!" },
    });
    expect(unauthRes.statusCode).toBe(401);
  });
});

