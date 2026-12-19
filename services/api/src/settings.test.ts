/**
 * @file settings.test.ts
 * @package @oddly/api
 *
 * Comprehensive integration test suite for Stage 8:
 * Streaks, History, Settings, Privacy, and Reports (P8.01 – P8.10).
 */

import { beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";
import { StreaksRepository, STREAK_MILESTONES } from "./db/streaks.repo.js";
import { HistoryRepository } from "./db/history.repo.js";
import { getTwinDay, PrismaClient } from "@oddly/shared";
import { prisma } from "./db/client.js";

describe("Stage 8: Streaks, History, Settings & Privacy (P8.01 – P8.10)", () => {
  let app: Awaited<ReturnType<typeof buildServer>>;

  beforeAll(async () => {
    app = await buildServer({ logger: false });
    await app.ready();
  });

  describe("P8.01: Streak Verification & Milestone Calculation", () => {
    it("computes streak and detects milestone thresholds (7, 30, 100, 365)", async () => {
      expect(STREAK_MILESTONES).toEqual([7, 30, 100, 365]);

      const playerId = "plyr_streak_test_" + Date.now();
      const dropId = "drop_streak_test_" + Date.now();

      const res = await StreaksRepository.recordStreakForSubmission(playerId, dropId);

      expect(res.currentStreak).toBeGreaterThanOrEqual(1);
      expect(res.totalActiveDays).toBeGreaterThanOrEqual(1);
      expect(typeof res.isMilestone).toBe("boolean");
    });

    it("returns streak summary with days until next milestone", async () => {
      const playerId = "plyr_summary_" + Date.now();
      const summary = await StreaksRepository.getStreakSummary(playerId);

      expect(summary.nextMilestone).toBeGreaterThanOrEqual(7);
      expect(summary.daysToNextMilestone).toBeGreaterThanOrEqual(0);
    });
  });

  describe("P8.03: GET /v1/history Archive Endpoint", () => {
    it("returns history items and streak stats for authenticated or guest player", async () => {
      const mockPlayerId = "plyr_hist_" + Date.now();
      HistoryRepository.setInMemoryHistory(mockPlayerId, [
        {
          submissionId: "sub_1",
          dropId: "drop_1",
          dropDate: getTwinDay(new Date()),
          completedAt: new Date().toISOString(),
          sharerScore: 4,
          sharerTier: "Rare",
          sharerPercentile: 82,
          twinCity: "Tokyo, Japan",
          shareCardUrl: "http://localhost:3000/cards/card_1.png",
          answersCount: 5,
        },
      ]);

      const res = await app.inject({
        method: "GET",
        url: "/v1/history?limit=10",
        cookies: {
          oddly_session: mockPlayerId,
        },
      });

      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.body);
      expect(data.ok).toBe(true);
      expect(Array.isArray(data.items)).toBe(true);
      expect(data.streak).toBeDefined();
      expect(data.streak.next_milestone).toBeDefined();
    });
  });

  describe("P8.04: User Settings & Preferences (/v1/me/preferences)", () => {
    it("retrieves and updates notification preferences and quiet hours", async () => {
      // 1. Get default preferences
      const getRes = await app.inject({
        method: "GET",
        url: "/v1/me/preferences",
      });

      expect(getRes.statusCode).toBe(200);
      const getData = JSON.parse(getRes.body);
      expect(getData.ok).toBe(true);
      expect(getData.preferences.notifications_enabled).toBeDefined();

      // 2. Update preferences
      const putRes = await app.inject({
        method: "PUT",
        url: "/v1/me/preferences",
        payload: {
          notifications_enabled: false,
          quiet_hours_start: "23:00",
        },
      });

      expect(putRes.statusCode).toBe(200);
      const putData = JSON.parse(putRes.body);
      expect(putData.ok).toBe(true);
    });
  });

  describe("P8.05: DPDP Data Portability (/v1/me/export)", () => {
    it("exports downloadable user data containing zero plaintext email", async () => {
      const accountId = randomUUID();
      await prisma.account.create({ data: { id: accountId, google_sub: accountId, email_hash: "hash_p805", display_name: "ExportTester" } });
      try {
      const token = await signAccessToken({
        accountId,
        emailHash: "hash_p805",
        displayName: "ExportTester",
      });
      const res = await app.inject({
        method: "POST",
        url: "/v1/me/export",
        cookies: { oddly_at: token },
      });

      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.body);
      expect(data.ok).toBe(true);
      expect(data.export_date).toBeDefined();
      expect(data.streaks).toBeDefined();

      // DPDP privacy audit: zero plaintext email in export payload
      const jsonStr = JSON.stringify(data);
      expect(jsonStr).not.toContain("@oddly.app");
      expect(jsonStr).not.toContain("@gmail.com");
      } finally { await prisma.account.deleteMany({ where: { id: accountId } }); }
    });
  });

  describe("P8.06: DPDP Right to Erasure (DELETE /v1/me)", () => {
    it("erases account and clears session cookies", async () => {
      const accountId = randomUUID();
      await prisma.account.create({ data: { id: accountId, google_sub: accountId, email_hash: "hash_p806", display_name: "EraseTester" } });
      try {
      const token = await signAccessToken({
        accountId,
        emailHash: "hash_p806",
        displayName: "EraseTester",
      });
      const res = await app.inject({
        method: "DELETE",
        url: "/v1/me",
        cookies: { oddly_at: token },
      });

      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.body);
      expect(data.ok).toBe(true);
      expect(data.message).toContain("erased");

      // Verify clear cookie headers
      const setCookies = res.headers["set-cookie"] as string[];
      expect(setCookies).toBeDefined();
      const clearAccess = setCookies.find((c) => c.includes("oddly_at="));
      expect(clearAccess).toMatch(/Max-Age=0|expires=/i);
      } finally { await prisma.account.deleteMany({ where: { id: accountId } }); }
    });
  });

  describe("P8.07: Moderation Reporting (POST /v1/reports)", () => {
    it("accepts content and user conduct reports within 140 char note limit", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/v1/reports",
        payload: {
          target_type: "twin",
          target_id: "match_12345",
          reason: "offensive",
          note: "Inappropriate nickname revealed in matchup.",
        },
      });

      expect(res.statusCode).toBe(200);
      const data = JSON.parse(res.body);
      expect(data.ok).toBe(true);
      expect(data.report_id).toMatch(/^rep_/);
      expect(data.message).toContain("moderation");
    });

    it("rejects reports with notes exceeding 140 characters", async () => {
      const res = await app.inject({
        method: "POST",
        url: "/v1/reports",
        payload: {
          target_type: "drop",
          target_id: "drop_12345",
          reason: "inappropriate",
          note: "A".repeat(150), // exceeds 140 chars
        },
      });

      expect(res.statusCode).toBe(400);
    });
  });

  describe("P8.02 & P8.04: Per-Lane Streaks & Locked Twin History [Real Postgres]", () => {
    it("computes per-lane streaks on open lanes and prefers locked final matches in /v1/history", async () => {
      const dbUrl =
        process.env.DATABASE_URL ||
        "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";
      const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
      await prisma.$connect();

      const playerId = randomUUID();
      const partnerId = randomUUID();
      const provId = randomUUID();
      const dropId = randomUUID();
      const testDate = new Date("2026-12-23T00:00:00.000Z");

      try {
        const everyday = await prisma.lane.upsert({
          where: { slug: "everyday" },
          update: { status: "open" },
          create: {
            slug: "everyday",
            name_key: "lane.everyday.name",
            description_key: "lane.everyday.desc",
            status: "open",
            accent_token: "violet",
            icon_key: "sparkles",
            sort_order: 1,
          },
        });

        await prisma.match.deleteMany({ where: { drop_date: testDate } });
        await prisma.submission.deleteMany({ where: { drop_date: testDate } });
        await prisma.drop.deleteMany({ where: { id: dropId } });

        await prisma.drop.create({
          data: {
            id: dropId,
            drop_date: testDate,
            lane_id: everyday.id,
            opens_at: new Date(Date.now() - 3600_000),
            closes_at: new Date(Date.now() + 24 * 3600_000),
            status: "live",
          },
        });

        await prisma.player.createMany({
          data: [
            {
              id: playerId,
              did: `did-p8-${playerId.slice(0, 8)}`,
              region: "IN-MH",
              age_band: "25-34",
            },
            {
              id: partnerId,
              did: `did-p8-${partnerId.slice(0, 8)}`,
              region: "IN-KA",
              age_band: "25-34",
            },
            { id: provId, did: `did-p8-${provId.slice(0, 8)}`, region: "IN-DL", age_band: "25-34" },
          ],
        });

        await prisma.submission.create({
          data: {
            player_id: playerId,
            drop_id: dropId,
            drop_date: testDate,
            lane_id: everyday.id,
            request_id: randomUUID(),
            answers: [{ question_id: "q1", answer: "a" }],
          },
        });

        await prisma.match.create({
          data: {
            drop_id: dropId,
            drop_date: testDate,
            lane_id: everyday.id,
            player_a_id: provId,
            player_b_id: playerId,
            similarity_score: 0.4,
            is_provisional: true,
          },
        });
        await prisma.match.create({
          data: {
            drop_id: dropId,
            drop_date: testDate,
            lane_id: everyday.id,
            player_a_id: playerId,
            player_b_id: partnerId,
            similarity_score: 0.8,
            is_provisional: false,
            finalized_at: new Date(),
          },
        });

        const signedCookie = `oddly_at=${encodeURIComponent(app.signCookie(playerId))}`;

        const streaksRes = await app.inject({
          method: "GET",
          url: "/v1/me/streaks",
          headers: { cookie: signedCookie },
        });
        expect(streaksRes.statusCode).toBe(200);
        const streaksBody = JSON.parse(streaksRes.body);
        expect(streaksBody.ok).toBe(true);
        expect(streaksBody.lanes.everyday.total_played).toBe(1);
        expect(streaksBody.overall.total_played).toBe(1);

        const receipt = await app.inject({ url: "/v1/me/privacy-receipt", headers: { cookie: signedCookie } });
        expect(receipt.statusCode, receipt.body).toBe(200);
        expect(receipt.json().items).toContainEqual(expect.objectContaining({ category: "Daily submissions", count: 1 }));
        const exported = await app.inject({ method: "POST", url: "/v1/me/export", headers: { cookie: signedCookie } });
        expect(exported.statusCode, exported.body).toBe(200);
        expect(exported.json().submissions).toHaveLength(1);
        const consent = await app.inject({ method: "PUT", url: "/v1/consents", headers: { cookie: signedCookie }, payload: { purpose: "personalisation", granted: true } });
        expect(consent.statusCode, consent.body).toBe(200);
        const preferences = await app.inject({ url: "/v1/consents", headers: { cookie: signedCookie } });
        expect(preferences.json().personalisation).toBe(true);

        const historyRes = await app.inject({
          method: "GET",
          url: "/v1/history?lane=everyday",
          headers: { cookie: signedCookie },
        });
        expect(historyRes.statusCode).toBe(200);
        const historyBody = JSON.parse(historyRes.body);
        expect(historyBody.ok).toBe(true);
        expect(historyBody.items).toHaveLength(1);
        expect(historyBody.items[0].sharerScore).toBe(4);
        expect(historyBody.items[0].twinCity).toBe("Region IN-KA");
        expect(historyBody.items[0].laneSlug).toBe("everyday");
        expect(historyBody.items[0]).toMatchObject({
          matchStatus: "locked",
          similarity: 0.8,
          answersCount: 1,
          oddnessAvailable: false,
        });
        expect(historyBody.streak.total_played).toBe(1);
        const accountId = randomUUID();
        await prisma.account.create({
          data: {
            id: accountId,
            google_sub: accountId,
            display_name: "Archive QA",
            email_hash: accountId,
          },
        });
        try {
          await prisma.player.update({ where: { id: playerId }, data: { account_id: accountId } });
          const token = await signAccessToken({
            accountId,
            emailHash: accountId,
            displayName: "Archive QA",
          });
          const signed = await app.inject({
            url: "/v1/history",
            headers: { authorization: "Bearer " + token },
          });
          expect(signed.statusCode).toBe(200);
          expect(signed.json().items[0]).toMatchObject({ matchStatus: "locked", dropId });
        } finally {
          await prisma.player.update({ where: { id: playerId }, data: { account_id: null } });
          await prisma.account.deleteMany({ where: { id: accountId } });
        }
        await prisma.block.create({ data: { blocker_id: partnerId, blocked_id: playerId } });
        try {
          const blocked = await app.inject({
            method: "GET",
            url: "/v1/history?limit=1&offset=-2",
            headers: { cookie: signedCookie },
          });
          expect(blocked.statusCode).toBe(200);
          expect(blocked.json().items[0]).toMatchObject({
            similarity: null,
            twinCity: "Hidden",
            shareCardUrl: null,
          });
          expect(blocked.json().items[0].matchStatus).not.toBe("locked");
        } finally {
          await prisma.block.deleteMany({ where: { blocker_id: partnerId, blocked_id: playerId } });
        }
      } finally {
        await prisma.match.deleteMany({ where: { drop_date: testDate } });
        await prisma.submission.deleteMany({ where: { drop_date: testDate } });
        await prisma.drop.deleteMany({ where: { id: dropId } });
        await prisma.player.deleteMany({ where: { id: { in: [playerId, partnerId, provId] } } });
        await prisma.$disconnect();
      }
    });
  });
});
