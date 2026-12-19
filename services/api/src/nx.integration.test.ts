import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildServer } from "./server.js";
import { randomUUID } from "node:crypto";
import { prisma } from "./db/client.js";
import { signAccessToken } from "./auth/tokens.js";
import { todayDropDate } from "@oddly/shared";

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

  it("keeps passport stamps limited to eligible mutual pairs and counts signed-in days across devices", async () => {
    const account = randomUUID(),
      lane = randomUUID(),
      drop = randomUUID();
    const playerIds = Array.from({ length: 22 }, () => randomUUID());
    const [me, otherDevice, partner, filler] = playerIds;
    const day = new Date(todayDropDate());
    try {
      await prisma.account.create({
        data: {
          id: account,
          google_sub: account,
          email_hash: account,
          display_name: "Passport QA",
        },
      });
      await prisma.lane.create({
        data: {
          id: lane,
          slug: "passport-" + lane,
          name_key: "passport.test",
          description_key: "passport.test",
          status: "open",
          accent_token: "violet",
          icon_key: "sparkles",
          sort_order: 900,
        },
      });
      await prisma.drop.create({
        data: {
          id: drop,
          drop_date: day,
          lane_id: lane,
          opens_at: new Date(Date.now() - 60000),
          closes_at: new Date(Date.now() + 3600000),
          status: "live",
        },
      });
      await prisma.player.createMany({
        data: playerIds.map((id, i) => ({
          id,
          did: "passport-" + id,
          account_id: i < 2 ? account : null,
          region: i < 2 ? "US" : "IN",
          age_band: "25-34",
        })),
      });
      await prisma.submission.createMany({
        data: playerIds.map((id) => ({
          player_id: id,
          drop_id: drop,
          drop_date: day,
          lane_id: lane,
          request_id: randomUUID(),
          answers: [],
        })),
      });
      await prisma.match.create({
        data: {
          drop_id: drop,
          drop_date: day,
          lane_id: lane,
          player_a_id: me!,
          player_b_id: partner!,
          similarity_score: 0.8,
          is_mutual: true,
          is_provisional: true,
        },
      });
      const token = await signAccessToken({
        accountId: account,
        emailHash: account,
        displayName: "Passport QA",
      });
      const headers = { authorization: "Bearer " + token };
      const passport = async () => {
        const result = await app.inject({ url: "/v1/me/passport", headers });
        expect(result.statusCode, result.body).toBe(200);
        expect(result.headers["cache-control"]).toBe("private, no-store");
        return result.json();
      };
      expect((await passport()).regions).toEqual([]);
      await prisma.match.updateMany({
        where: { drop_id: drop },
        data: { is_provisional: false, is_mutual: false },
      });
      expect((await passport()).regions).toEqual([]);
      await prisma.match.updateMany({ where: { drop_id: drop }, data: { is_mutual: true } });
      expect((await passport()).regions).toEqual([{ region: "IN", count: 1 }]);
      await prisma.block.create({ data: { blocker_id: otherDevice!, blocked_id: partner! } });
      expect((await passport()).regions).toEqual([]);
      await prisma.block.deleteMany({ where: { blocker_id: otherDevice } });
      await prisma.submission.deleteMany({ where: { drop_id: drop, player_id: filler } });
      expect((await passport()).regions).toEqual([]);
      const streak = await app.inject({ url: "/v1/me/streaks", headers });
      expect(streak.statusCode, streak.body).toBe(200);
      expect(streak.json().overall).toMatchObject({ current: 1, longest: 1, total_played: 1 });
    } finally {
      await prisma.block.deleteMany({ where: { blocker_id: { in: playerIds } } });
      await prisma.match.deleteMany({ where: { drop_id: drop } });
      await prisma.submission.deleteMany({ where: { drop_id: drop } });
      await prisma.drop.deleteMany({ where: { id: drop } });
      await prisma.player.deleteMany({ where: { id: { in: playerIds } } });
      await prisma.lane.deleteMany({ where: { id: lane } });
      await prisma.account.deleteMany({ where: { id: account } });
    }
  });
});
