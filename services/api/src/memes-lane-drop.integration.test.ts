/**
 * @file memes-lane-drop.integration.test.ts
 * @package @oddly/api
 *
 * Integration test for Phase 10O (P10O.02 & P10O.05):
 *   - Seeds today's mixed-format Memes Drop from SEED_MEMES_LANE_DROPS on real Postgres + Redis
 *   - Verifies GET /v1/lanes/memes returns status "open" (not "resting")
 *   - Verifies GET /v1/drop/today?lane=memes returns all 5 questions with format & render_variant="meme"
 *   - Verifies POST /v1/answers accepts mixed-format Memes Drop answers
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import {
  PrismaClient,
  SEED_MEMES_LANE_DROPS,
  getTwinDay,
  dropOpensAt,
  dropClosesAt,
  getRedisClient,
  RedisKeys,
} from "@oddly/shared";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Phase 10O (P10O.02 & P10O.05): Memes Lane Mixed-Format Drop E2E [Real Postgres & Redis]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;
  const todayStr = getTwinDay(new Date());
  const todayDate = new Date(`${todayStr}T00:00:00.000Z`);
  let memesLaneId = "";
  let seededDropId = "";
  const testDid = `did-p10o-${randomUUID().slice(0, 8)}`;
  const testAccountId = randomUUID();
  const testPlayerId = randomUUID();
  let testCookie = "";

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();

    const memesLane = await prisma.lane.upsert({
      where: { slug: "memes" },
      update: { status: "open" },
      create: {
        slug: "memes",
        name_key: "lane.memes.name",
        description_key: "lane.memes.desc",
        status: "open",
        accent_token: "sun",
        icon_key: "smile",
        sort_order: 2,
        formats_allowed: ["pick1", "pick2of6", "rank3", "slider7"],
      },
    });
    memesLaneId = memesLane.id;

    // Seed Day 0 of SEED_MEMES_LANE_DROPS for todayStr
    const mDrop = SEED_MEMES_LANE_DROPS[0];
    const drop = await prisma.drop.upsert({
      where: { lane_id_drop_date: { lane_id: memesLaneId, drop_date: todayDate } },
      update: {
        status: "live",
        opens_at: dropOpensAt(todayStr),
        closes_at: dropClosesAt(todayStr),
      },
      create: {
        lane_id: memesLaneId,
        drop_date: todayDate,
        status: "live",
        opens_at: dropOpensAt(todayStr),
        closes_at: dropClosesAt(todayStr),
      },
    });
    seededDropId = drop.id;

    for (const qDraft of mDrop.questions) {
      const q = await prisma.question.upsert({
        where: { drop_id_position: { drop_id: drop.id, position: qDraft.position } },
        update: {
          type: "text",
          format: qDraft.format,
          lane_id: memesLaneId,
          render_variant: qDraft.render_variant,
          payload: {
            prompt: qDraft.prompt,
            template_key: qDraft.template_key,
            subject_tags: qDraft.subject_tags,
            ...qDraft.payload,
          },
        },
        create: {
          drop_id: drop.id,
          position: qDraft.position,
          type: "text",
          format: qDraft.format,
          lane_id: memesLaneId,
          render_variant: qDraft.render_variant,
          payload: {
            prompt: qDraft.prompt,
            template_key: qDraft.template_key,
            subject_tags: qDraft.subject_tags,
            ...qDraft.payload,
          },
        },
      });

      await prisma.answerOption.deleteMany({ where: { question_id: q.id } });
      if (qDraft.answer_options && qDraft.answer_options.length > 0) {
        for (let j = 0; j < qDraft.answer_options.length; j++) {
          const opt = qDraft.answer_options[j];
          await prisma.answerOption.create({
            data: {
              question_id: q.id,
              label: opt.label,
              value: opt.value,
              display_order: j + 1,
            },
          });
        }
      }
    }

    await getRedisClient("cache")?.del(RedisKeys.cache.laneDrop("memes", todayStr));

    const emailHash = `p10o_hash_${testAccountId}`;
    await prisma.account.create({
      data: {
        id: testAccountId,
        google_sub: `p10o_sub_${testAccountId}`,
        email_hash: emailHash,
        display_name: "MemeTesterP10O",
      },
    });
    await prisma.player.create({
      data: {
        id: testPlayerId,
        did: testDid,
        account_id: testAccountId,
        region: "IN",
        age_band: "25-34",
        age_confirmed_at: new Date(),
        is_synthetic: true,
      },
    });
    const token = await signAccessToken({
      accountId: testAccountId,
      emailHash,
      displayName: "MemeTesterP10O",
    });
    testCookie = `oddly_at=${token}`;
  });

  afterAll(async () => {
    await prisma.answerStat.deleteMany({ where: { drop_id: seededDropId } });
    await prisma.submission.deleteMany({ where: { drop_id: seededDropId } });
    await prisma.player.deleteMany({ where: { id: testPlayerId } });
    await prisma.account.deleteMany({ where: { id: testAccountId } });
    await server.close();
    await prisma.$disconnect();
  });

  it("serves Memes lane as open and returns mixed-format meme questions with render_variant='meme'", async () => {
    const laneRes = await server.inject({ method: "GET", url: "/v1/lanes/memes" });
    expect(laneRes.statusCode).toBe(200);
    const laneBody = laneRes.json();
    expect(laneBody.lane.status).toBe("open");
    expect(laneBody.lane.is_resting).toBe(false);
    expect(laneBody.lane.current_drop.question_count).toBe(5);

    const dropRes = await server.inject({ method: "GET", url: "/v1/drop/today?lane=memes" });
    expect(dropRes.statusCode).toBe(200);
    const dropBody = dropRes.json();
    expect(dropBody.id).toBe(seededDropId);
    expect(dropBody.questions).toHaveLength(5);

    const formats = dropBody.questions.map((q: { format: string }) => q.format);
    expect(formats).toContain("pick1");
    expect(formats).toContain("pick2of6");
    expect(formats).toContain("rank3");
    expect(formats).toContain("slider7");
    for (const q of dropBody.questions) {
      expect(q.render_variant).toBe("meme");
    }

    const answers = dropBody.questions.map((q: { id: string; format: string; answer_options: Array<{ value: string }> }) => {
      if (q.format === "pick2of6") {
        return { question_id: q.id, type: "pick2of6", value: [q.answer_options[0].value, q.answer_options[1].value] };
      }
      if (q.format === "rank3") {
        return {
          question_id: q.id,
          type: "rank3",
          value: [q.answer_options[0].value, q.answer_options[1].value, q.answer_options[2].value],
        };
      }
      if (q.format === "slider7") {
        return { question_id: q.id, type: "slider7", value: 4 };
      }
      return { question_id: q.id, type: "text", value: q.answer_options[0].value };
    });

    const subRes = await server.inject({
      method: "POST",
      url: "/v1/submissions",
      headers: { cookie: testCookie },
      payload: {
        drop_id: seededDropId,
        player_id: testPlayerId,
        request_id: randomUUID(),
        answers,
      },
    });
    expect([200, 201]).toContain(subRes.statusCode);
    const subBody = subRes.json();
    expect(subBody.ok).toBe(true);
    expect(subBody.submission_id).toBeTruthy();
  });
});

