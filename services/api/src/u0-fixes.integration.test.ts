import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { buildServer } from "./server.js";
import { prisma } from "./db/client.js";
import { getSafeRedisClient, RedisKeys, getTwinDay } from "@oddly/shared";
import { parseConfigFlag } from "./config/flags.js";

describe("Phase U0 Integration & Flag Tests (U0.03, U0.12, U0.13)", () => {
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    app = await buildServer();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it("U0.12: parseConfigFlag normalizes mixed boolean, string, and numeric config values", () => {
    expect(parseConfigFlag(true)).toBe(true);
    expect(parseConfigFlag(false)).toBe(false);
    expect(parseConfigFlag("true")).toBe(true);
    expect(parseConfigFlag("TRUE")).toBe(true);
    expect(parseConfigFlag('"true"')).toBe(true);
    expect(parseConfigFlag("false")).toBe(false);
    expect(parseConfigFlag('"false"')).toBe(false);
    expect(parseConfigFlag("1")).toBe(true);
    expect(parseConfigFlag("0")).toBe(false);
    expect(parseConfigFlag(1)).toBe(true);
    expect(parseConfigFlag(0)).toBe(false);
    expect(parseConfigFlag(undefined, false)).toBe(false);
    expect(parseConfigFlag(undefined, true)).toBe(true);
  });

  it("U0.12: GET /v1/config/public returns canonical boolean flags with parked features OFF", async () => {
    await prisma.appConfig.upsert({
      where: { key: "feature.ml_ranker" },
      update: { value: false },
      create: { key: "feature.ml_ranker", value: false },
    });
    const res = await app.inject({
      method: "GET",
      url: "/v1/config/public",
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(typeof body.features.meme_lab).toBe("boolean");
    expect(typeof body.features.ml_ranker).toBe("boolean");
    expect(typeof body.features.premium).toBe("boolean");
    expect(typeof body.features.insights_engine).toBe("boolean");
    expect(body.features.meme_lab).toBe(false);
    expect(body.features.ml_ranker).toBe(false);
    expect(body.features.premium).toBe(false);
    expect(body.features.insights_engine).toBe(false);
  });

  it("U0.03: /v1/auth/session, /v1/config/public, /v1/lanes, and /v1/drop/today return 200 (resting) when 0 Drops exist today", async () => {
    const todayIst = getTwinDay(new Date());
    const todayDate = new Date(`${todayIst}T00:00:00.000Z`);
    const backupDate = new Date("2099-12-31T00:00:00.000Z");

    const existingTodayDrops = await prisma.drop.findMany({
      where: { drop_date: todayDate },
      select: { id: true },
    });

    try {
      if (existingTodayDrops.length > 0) {
        await prisma.drop.updateMany({
          where: { id: { in: existingTodayDrops.map((d) => d.id) } },
          data: { drop_date: backupDate },
        });
      }
      await getSafeRedisClient("cache").del(RedisKeys.cache.dropToday());

      const [sessionRes, configRes, lanesRes, dropRes] = await Promise.all([
        app.inject({ method: "GET", url: "/v1/auth/session" }),
        app.inject({ method: "GET", url: "/v1/config/public" }),
        app.inject({ method: "GET", url: "/v1/lanes" }),
        app.inject({ method: "GET", url: "/v1/drop/today" }),
      ]);

      expect(sessionRes.statusCode).toBe(200);
      expect(configRes.statusCode).toBe(200);
      expect(lanesRes.statusCode).toBe(200);
      expect(dropRes.statusCode).toBe(200);

      const dropBody = JSON.parse(dropRes.body);
      expect(dropBody.is_resting).toBe(true);
      expect(dropBody.status).toBe("resting");
    } finally {
      if (existingTodayDrops.length > 0) {
        await prisma.drop.updateMany({
          where: { id: { in: existingTodayDrops.map((d) => d.id) } },
          data: { drop_date: todayDate },
        });
      }
      await getSafeRedisClient("cache").del(RedisKeys.cache.dropToday());
    }
  });

  it("U0.13: GET /v1/keeps/status returns server-side Keep state for a fresh session", async () => {
    const anonRes = await app.inject({
      method: "GET",
      url: "/v1/keeps/status?drop_id=00000000-0000-4000-a000-000000000001",
    });
    expect(anonRes.statusCode).toBe(200);
    expect(JSON.parse(anonRes.body)).toEqual({ ok: true, status: "none" });

    // 1. Confirm 18+ age as guest first to create Player record
    const ageRes = await app.inject({
      method: "POST",
      url: "/v1/identity/confirm-age",
      payload: {},
    });
    expect(ageRes.statusCode).toBe(200);
    const playerId = JSON.parse(ageRes.body).player_id as string;
    expect(playerId).toBeTruthy();
    const ageCookies = ageRes.headers["set-cookie"];
    const didCookie = Array.isArray(ageCookies) ? ageCookies.join("; ") : (ageCookies as string);

    // 2. Sign in with Google, linking the player to an Account
    const oauthRes = await app.inject({
      method: "POST",
      url: "/v1/auth/oauth",
      headers: { cookie: didCookie },
      payload: {
        provider: "google",
        id_token: `mock-google-token-u013_${Date.now()}-U013Tester`,
      },
    });
    expect(oauthRes.statusCode).toBe(200);
    const oauthBody = JSON.parse(oauthRes.body);
    await prisma.player.update({
      where: { id: playerId },
      data: { account_id: oauthBody.account.id },
    });
    const rawCookies = oauthRes.headers["set-cookie"];
    const cookieHeader = Array.isArray(rawCookies) ? rawCookies.join("; ") : (rawCookies as string);

    // Ensure a drop & recipient exist to test pending keep status from server
    const lane = await prisma.lane.findFirst({ where: { slug: "everyday" } });
    expect(lane).toBeTruthy();
    const randomDay = `${2040 + Math.floor(Math.random() * 50)}-05-${String(10 + Math.floor(Math.random() * 18))}`;
    const drop = await prisma.drop.create({
      data: {
        lane_id: lane!.id,
        drop_date: new Date(`${randomDay}T00:00:00.000Z`),
        opens_at: new Date(`${randomDay}T01:30:00.000Z`),
        closes_at: new Date(`${randomDay}T23:30:00.000Z`),
        status: "live",
      },
    });
    const otherPlayer = await prisma.player.create({
      data: {
        did: `did_u013_${Date.now()}`,
        region: "South Asia",
        age_band: "25-34",
      },
    });
    const keepReq = await prisma.twinKeep.create({
      data: {
        drop_date: drop.drop_date,
        lane_id: lane!.id,
        from_player_id: playerId,
        to_player_id: otherPlayer.id,
        status: "pending",
        similarity_snapshot: 0.91,
      },
    });

    try {
      const statusRes = await app.inject({
        method: "GET",
        url: `/v1/keeps/status?drop_id=${drop.id}`,
        headers: { cookie: cookieHeader },
      });
      expect(statusRes.statusCode).toBe(200);
      expect(JSON.parse(statusRes.body)).toEqual({ ok: true, status: "pending" });
    } finally {
      await prisma.twinKeep.delete({
        where: { id_drop_date: { id: keepReq.id, drop_date: drop.drop_date } },
      });
      await prisma.player.delete({ where: { id: otherPlayer.id } });
      await prisma.drop.delete({ where: { id: drop.id } });
    }
  });
});
