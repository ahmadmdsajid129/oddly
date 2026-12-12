/**
 * @file d109-sync-and-badge-share.integration.test.ts
 * @package @oddly/api
 *
 * Integration test for D1.09:
 *   - GET /v1/orbits/:id/subject-sync populates orbit_subject_sync and returns tag percentages
 *   - GET /v1/badges/c/:shareId returns shared badge with "Early badge" under 500 population
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@oddly/shared";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("D1.09: orbit_subject_sync & public /v1/badges/c/:shareId [Real Postgres & Redis]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;
  const acc1 = randomUUID();
  const p1 = randomUUID();
  const p2 = randomUUID();
  const orbitId = randomUUID();
  const dropId = randomUUID();
  const tagId = randomUUID();
  const tagKey = `humour_d109_${tagId.slice(0, 6)}`;
  const shareId = `share_d109_${randomUUID().slice(0, 8)}`;
  const dropDate = new Date("2026-12-24T00:00:00.000Z");
  const qIds = Array.from({ length: 5 }, () => randomUUID());
  let laneId = "";
  let cookie1 = "";

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();

    const lane = await prisma.lane.upsert({
      where: { slug: "everyday" },
      update: {},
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
    laneId = lane.id;

    await prisma.account.create({
      data: {
        id: acc1,
        google_sub: `d109_${acc1}`,
        email_hash: `d109_${acc1}`,
        display_name: "SyncTester",
      },
    });
    await prisma.player.createMany({
      data: [
        {
          id: p1,
          did: `did-d109-1-${p1.slice(0, 8)}`,
          account_id: acc1,
          region: "IN",
          age_band: "25-34",
          age_confirmed_at: new Date(),
          is_synthetic: true,
        },
        {
          id: p2,
          did: `did-d109-2-${p2.slice(0, 8)}`,
          region: "IN",
          age_band: "25-34",
          age_confirmed_at: new Date(),
          is_synthetic: true,
        },
      ],
    });

    const [a, b] = p1 < p2 ? [p1, p2] : [p2, p1];
    await prisma.orbit.create({
      data: {
        id: orbitId,
        lane_id: laneId,
        player_a_id: a,
        player_b_id: b,
        status: "active",
        started_on: dropDate,
      },
    });

    await prisma.drop.create({
      data: {
        id: dropId,
        lane_id: laneId,
        drop_date: dropDate,
        opens_at: new Date(dropDate.getTime() + 90 * 60_000),
        closes_at: new Date(dropDate.getTime() + 24 * 3600_000),
        status: "closed",
      },
    });

    await prisma.tag.create({
      data: {
        id: tagId,
        key: tagKey,
        label_i18n: { en: "Humour" },
        category: "lifestyle",
        is_active: true,
      },
    });

    for (let i = 0; i < 5; i++) {
      await prisma.question.create({
        data: {
          id: qIds[i]!,
          drop_id: dropId,
          lane_id: laneId,
          position: i + 1,
          type: "text",
          payload: { prompt: `Q${i + 1}` },
        },
      });
      await prisma.questionTag.create({
        data: { question_id: qIds[i]!, tag_id: tagId },
      });
      await prisma.submissionAnswer.createMany({
        data: [
          {
            submission_id: randomUUID(),
            drop_id: dropId,
            player_id: p1,
            question_id: qIds[i]!,
            drop_date: dropDate,
            value: "A",
          },
          {
            submission_id: randomUUID(),
            drop_id: dropId,
            player_id: p2,
            question_id: qIds[i]!,
            drop_date: dropDate,
            value: i < 4 ? "A" : "B", // 4/5 = 80% agreement
          },
        ],
      });
    }

    await prisma.collectorBadgeDefinition.upsert({
      where: { id: "collector_tier1" },
      update: {},
      create: {
        id: "collector_tier1",
        name: "Dual Lane Explorer",
        description: "Played both Everyday and Memes.",
        icon_key: "badge-dual-lane",
      },
    });
    await prisma.collectorBadge.create({
      data: {
        player_id: p1,
        definition_id: "collector_tier1",
        is_shared: true,
        share_id: shareId,
      },
    });

    const token = await signAccessToken({
      accountId: acc1,
      emailHash: `d109_${acc1}`,
      displayName: "SyncTester",
    });
    cookie1 = `oddly_at=${token}`;
  });

  afterAll(async () => {
    await prisma.orbitSubjectSync.deleteMany({ where: { orbit_id: orbitId } });
    await prisma.submissionAnswer.deleteMany({ where: { question_id: { in: qIds } } });
    await prisma.questionTag.deleteMany({ where: { tag_id: tagId } });
    await prisma.tag.deleteMany({ where: { id: tagId } });
    await prisma.question.deleteMany({ where: { id: { in: qIds } } });
    await prisma.drop.deleteMany({ where: { id: dropId } });
    await prisma.collectorBadge.deleteMany({ where: { player_id: p1 } });
    await prisma.orbit.deleteMany({ where: { id: orbitId } });
    await prisma.player.deleteMany({ where: { id: { in: [p1, p2] } } });
    await prisma.account.deleteMany({ where: { id: acc1 } });
    await server.close();
    await prisma.$disconnect();
  });

  it("populates orbit_subject_sync and serves public shared badge with Early badge under 500", async () => {
    const syncRes = await server.inject({
      method: "GET",
      url: `/v1/orbits/${orbitId}/subject-sync`,
      headers: { cookie: cookie1 },
    });
    expect(syncRes.statusCode).toBe(200);
    const syncBody = syncRes.json();
    const item = syncBody.sync_items.find((s: { tag_key: string }) => s.tag_key === tagKey);
    expect(item).toBeDefined();
    expect(item.status).toBe("unlocked");
    expect(item.agreement_percentage).toBe(80);

    const persisted = await prisma.orbitSubjectSync.findUnique({
      where: { orbit_id_tag_slug: { orbit_id: orbitId, tag_slug: tagKey } },
    });
    expect(persisted).not.toBeNull();
    expect(persisted!.agreed).toBe(4);
    expect(persisted!.total).toBe(5);

    const badgeRes = await server.inject({
      method: "GET",
      url: `/v1/badges/c/${shareId}`,
    });
    expect(badgeRes.statusCode).toBe(200);
    const badgeBody = badgeRes.json();
    expect(badgeBody.badge.rarity_label).toBe("Early badge");
    expect(badgeBody.badge.rarity_pct).toBeNull();
  });
});

