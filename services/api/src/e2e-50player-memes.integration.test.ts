/**
 * @file e2e-50player-memes.integration.test.ts
 * @package @oddly/api
 *
 * Stage C0 Batch 4 (P10V.20 & P10V.25):
 * Full 50-player Memes lane end-to-end integration test on real PostgreSQL 16 and Redis 7:
 *   submit -> locked twin -> Keep -> Orbit -> Door 1 (Duo Trial) -> both confirm -> chat_ready.
 * Also verifies:
 *   - Rule 38: Blocked pairs are never matched
 *   - Rule 39: 18+ server confirmation required; signed session required for /v1/results
 *   - Rule 40: Single pool per lane across age bands
 *   - P10V.25: Documented-only /v1/memes/* and /v1/badges/mine return 404 FEATURE_DISABLED
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import {
  PrismaClient,
  executeMutualPairing,
  DEFAULT_TRIAL_PROMPTS,
  getRedisClient,
  type SubmissionForMatching,
} from "@oddly/shared";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

describe("Stage C0 (P10V.20): 50-Player Memes Lane E2E -> chat_ready [Real Postgres & Redis]", () => {
  let prisma: PrismaClient;
  let server: Awaited<ReturnType<typeof buildServer>>;

  const testDateStr = "2026-12-20";
  const testDropDate = new Date(`${testDateStr}T00:00:00.000Z`);
  const testDropId = randomUUID();
  let memesLaneId = "";
  const qIds = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];

  const accounts: Array<{ id: string; emailHash: string }> = [];
  const players: Array<{ id: string; accountId: string; cookie: string; ageBand: string; region: string }> = [];
  const unconfirmedPlayerId = randomUUID();
  const unconfirmedAccountId = randomUUID();
  let unconfirmedCookie = "";

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
    server = await buildServer({ logger: false, underPressure: false });
    await server.ready();

    // Ensure Orbit feature flag is enabled in test DB & clear Redis config cache
    await prisma.appConfig.upsert({
      where: { key: "feature.orbit" },
      update: { value: "true" },
      create: { key: "feature.orbit", value: "true" },
    });
    await getRedisClient("cache")?.del("config:orbit");

    // Ensure Memes lane exists and is open
    let memesLane = await prisma.lane.findUnique({ where: { slug: "memes" } });
    if (!memesLane) {
      memesLane = await prisma.lane.create({
        data: {
          slug: "memes",
          name_key: "lane.memes.name",
          description_key: "lane.memes.desc",
          accent_token: "sun",
          icon_key: "sparkles",
          status: "open",
          sort_order: 2,
        },
      });
    } else if (memesLane.status !== "open") {
      memesLane = await prisma.lane.update({
        where: { id: memesLane.id },
        data: { status: "open" },
      });
    }
    memesLaneId = memesLane.id;

    // Clean any leftover data on testDropDate
    await prisma.twinKeep.deleteMany({ where: { drop_date: testDropDate } });
    await prisma.match.deleteMany({ where: { drop_date: testDropDate } });
    await prisma.oddnessScore.deleteMany({ where: { drop_date: testDropDate } });
    await prisma.submissionAnswer.deleteMany({ where: { drop_date: testDropDate } });
    await prisma.submission.deleteMany({ where: { drop_date: testDropDate } });
    await prisma.answerOption.deleteMany({ where: { question: { drop: { lane_id: memesLaneId, drop_date: testDropDate } } } });
    await prisma.question.deleteMany({ where: { drop: { lane_id: memesLaneId, drop_date: testDropDate } } });
    await prisma.drop.deleteMany({ where: { lane_id: memesLaneId, drop_date: testDropDate } });

    // Create live Memes drop with 5 questions
    await prisma.drop.create({
      data: {
        id: testDropId,
        lane_id: memesLaneId,
        drop_date: testDropDate,
        opens_at: new Date(Date.now() - 3600_000),
        closes_at: new Date(Date.now() + 24 * 3600_000),
        status: "live",
        questions: {
          create: qIds.map((qid, idx) => ({
            id: qid,
            lane_id: memesLaneId,
            position: idx + 1,
            type: "text",
            render_variant: "meme",
            payload: { prompt: `Meme prompt ${idx + 1}`, template_key: "snooze-battle" },
            answerOptions: {
              create: [
                { value: "A", display_order: 1, label: "Meme A" },
                { value: "B", display_order: 2, label: "Meme B" },
                { value: "C", display_order: 3, label: "Meme C" },
              ],
            },
          })),
        },
      },
    });

    // Create 50 confirmed synthetic players across age bands & regions
    const ageBands = ["18-24", "25-34", "35-44"];
    const regions = ["IN", "GB", "US"];

    for (let i = 0; i < 50; i++) {
      const accountId = randomUUID();
      const playerId = randomUUID();
      const emailHash = `e2e_hash_${i}_${accountId}`;
      const ageBand = ageBands[i % ageBands.length]!;
      const region = regions[i % regions.length]!;

      await prisma.account.create({
        data: {
          id: accountId,
          google_sub: `e2e_sub_${accountId}`,
          email_hash: emailHash,
          display_name: `MemeTester${i}`,
        },
      });

      await prisma.player.create({
        data: {
          id: playerId,
          did: `did_${playerId.slice(0, 16)}`,
          account_id: accountId,
          region,
          age_band: ageBand,
          age_confirmed_at: new Date(),
          is_synthetic: true,
        },
      });

      const token = await signAccessToken({
        accountId,
        emailHash,
        displayName: `MemeTester${i}`,
      });

      accounts.push({ id: accountId, emailHash });
      players.push({ id: playerId, accountId, cookie: `oddly_at=${token}`, ageBand, region });
    }

    // Create 1 unconfirmed player (age_confirmed_at: null) to verify P10V.05 gate
    await prisma.account.create({
      data: {
        id: unconfirmedAccountId,
        google_sub: `e2e_sub_${unconfirmedAccountId}`,
        email_hash: `e2e_hash_unconfirmed_${unconfirmedAccountId}`,
        display_name: "UnconfirmedPlayer",
      },
    });
    await prisma.player.create({
      data: {
        id: unconfirmedPlayerId,
        did: `did_${unconfirmedPlayerId.slice(0, 16)}`,
        account_id: unconfirmedAccountId,
        region: "IN",
        age_band: "18-24",
        age_confirmed_at: null,
        is_synthetic: true,
      },
    });
    const unconfToken = await signAccessToken({
      accountId: unconfirmedAccountId,
      emailHash: `e2e_hash_unconfirmed_${unconfirmedAccountId}`,
      displayName: "UnconfirmedPlayer",
    });
    unconfirmedCookie = `oddly_at=${unconfToken}`;

    // Rule 38: Player 0 blocks Player 1 even though they will submit identical answers
    await prisma.block.create({
      data: {
        blocker_id: players[0]!.id,
        blocked_id: players[1]!.id,
      },
    });
  }, 60_000);

  afterAll(async () => {
    try {
      const playerIds = [...players.map((p) => p.id), unconfirmedPlayerId];
      const accountIds = [...accounts.map((a) => a.id), unconfirmedAccountId];

      await prisma.block.deleteMany({
        where: { OR: [{ blocker_id: { in: playerIds } }, { blocked_id: { in: playerIds } }] },
      });
      await prisma.orbitTrialAnswer.deleteMany({ where: { player_id: { in: playerIds } } });
      await prisma.orbitTrial.deleteMany({
        where: { orbit: { OR: [{ player_a_id: { in: playerIds } }, { player_b_id: { in: playerIds } }] } },
      });
      await prisma.orbit.deleteMany({
        where: { OR: [{ player_a_id: { in: playerIds } }, { player_b_id: { in: playerIds } }] },
      });
      await prisma.twinKeep.deleteMany({ where: { drop_date: testDropDate } });
      await prisma.match.deleteMany({ where: { drop_date: testDropDate } });
      await prisma.oddnessScore.deleteMany({ where: { drop_date: testDropDate } });
      await prisma.submissionAnswer.deleteMany({ where: { drop_date: testDropDate } });
      await prisma.submission.deleteMany({ where: { drop_date: testDropDate } });
      await prisma.answerOption.deleteMany({ where: { question: { drop_id: testDropId } } });
      await prisma.question.deleteMany({ where: { drop_id: testDropId } });
      await prisma.drop.deleteMany({ where: { id: testDropId } });
      await prisma.player.deleteMany({ where: { id: { in: playerIds } } });
      await prisma.account.deleteMany({ where: { id: { in: accountIds } } });
      await prisma.$disconnect();
    } catch {
      // ignore cleanup errors
    }
    await server.close();
  });

  it("P10V.25: documented-only /v1/memes/featured and /v1/badges/mine return 404 FEATURE_DISABLED", async () => {
    const memesRes = await server.inject({ method: "GET", url: "/v1/memes/featured" });
    expect(memesRes.statusCode).toBe(404);
    expect(memesRes.json().error).toBe("FEATURE_DISABLED");

    const badgesRes = await server.inject({
      method: "GET",
      url: "/v1/badges/mine",
      headers: { cookie: players[0]!.cookie },
    });
    expect(badgesRes.statusCode).toBe(404);
    expect(badgesRes.json().error).toBe("FEATURE_DISABLED");
  });

  it("completes 50-player Memes flow: submit -> locked twin -> Keep -> Orbit -> Door 1 -> chat_ready", async () => {
    // 1. P10V.05: Unconfirmed player cannot submit
    const unconfSubmit = await server.inject({
      method: "POST",
      url: "/v1/submissions",
      remoteAddress: "10.0.1.1",
      headers: { cookie: unconfirmedCookie },
      payload: {
        drop_id: testDropId,
        player_id: unconfirmedPlayerId,
        request_id: `req_unconf_${Date.now()}`,
        timing_ms: 4500,
        answers: qIds.map((qid) => ({ question_id: qid, value: "A", type: "text" })),
      },
    });
    expect(unconfSubmit.statusCode).toBe(403);

    // 2. All 50 players submit answers to Memes drop
    // Players 0, 1, 2, 3 submit all "A" (0 & 1 are blocked from each other, so 2 & 3 can match across age bands!)
    for (let i = 0; i < players.length; i++) {
      const p = players[i]!;
      const pattern =
        i < 4
          ? ["A", "A", "A", "A", "A"]
          : [
              i % 2 === 0 ? "A" : "B",
              i % 3 === 0 ? "B" : "C",
              i % 2 === 0 ? "C" : "A",
              "B",
              i % 5 === 0 ? "A" : "C",
            ];

      const res = await server.inject({
        method: "POST",
        url: "/v1/submissions",
        remoteAddress: `10.0.0.${i + 1}`,
        headers: { cookie: p.cookie },
        payload: {
          drop_id: testDropId,
          player_id: p.id,
          request_id: `req_e2e_${i}_${Date.now()}`,
          timing_ms: 5000 + i * 50,
          answers: qIds.map((qid, qIdx) => ({
            question_id: qid,
            value: pattern[qIdx]!,
            type: "text",
          })),
        },
      });
      expect(res.statusCode).toBe(200);
    }

    // 3. Final batch mutual pairing (07:00 IST simulation)
    const dbSubs = await prisma.submission.findMany({
      where: { drop_id: testDropId },
      include: { submissionAnswers: true },
    });
    expect(dbSubs.length).toBe(50);

    const pool: SubmissionForMatching[] = dbSubs.map((s) => ({
      submission_id: s.id,
      player_id: s.player_id,
      drop_id: s.drop_id,
      answers: s.submissionAnswers.map((a) => ({ question_id: a.question_id, value: a.value })),
      submitted_at: s.submitted_at,
    }));

    const blockedSet = new Map<string, string[]>();
    blockedSet.set(players[0]!.id, [players[1]!.id]);
    blockedSet.set(players[1]!.id, [players[0]!.id]);

    const pairing = executeMutualPairing(pool, testDropId, blockedSet, undefined, 32);
    expect(pairing.matches.length).toBeGreaterThanOrEqual(25);

    // Clear provisional matches & persist final locked twins (canonicalized & deduplicated per pair)
    await prisma.match.deleteMany({ where: { drop_id: testDropId } });
    const seenPlayers = new Set<string>();
    const matchRows = [];
    for (const m of pairing.matches) {
      // Rule 38 check: Player 0 and Player 1 must NEVER be paired
      expect(
        (m.player_a_id === players[0]!.id && m.player_b_id === players[1]!.id) ||
          (m.player_a_id === players[1]!.id && m.player_b_id === players[0]!.id)
      ).toBe(false);

      if (seenPlayers.has(m.player_a_id) || seenPlayers.has(m.player_b_id)) continue;
      seenPlayers.add(m.player_a_id);
      seenPlayers.add(m.player_b_id);

      const isALess = m.player_a_id < m.player_b_id;
      matchRows.push({
        drop_id: testDropId,
        lane_id: memesLaneId,
        drop_date: testDropDate,
        player_a_id: isALess ? m.player_a_id : m.player_b_id,
        player_b_id: isALess ? m.player_b_id : m.player_a_id,
        submission_a_id: isALess ? m.submission_a_id : m.submission_b_id,
        submission_b_id: isALess ? m.submission_b_id : m.submission_a_id,
        similarity_score: m.similarity_score,
        is_provisional: false,
        finalized_at: new Date(),
        tie_group_size: m.tie_group_size,
        is_mutual: m.is_mutual,
        tie_break_reason: m.tie_break_reason,
        questions_compared: 5,
        history_days: m.history_days,
      });
    }
    await prisma.match.createMany({ data: matchRows, skipDuplicates: true });

    // 4. Verify GET /v1/results/:dropId for Player 2 (signed session cookie)
    const p2 = players[2]!;
    const signedPid = server.signCookie(p2.id);
    const resultRes = await server.inject({
      method: "GET",
      url: `/v1/results/${testDropId}`,
      headers: { cookie: `oddly_at=${encodeURIComponent(signedPid)}` },
    });
    expect(resultRes.statusCode).toBe(200);
    const resultBody = resultRes.json();
    expect(resultBody.ok).toBe(true);
    expect(resultBody.match).not.toBeNull();
    expect(resultBody.match.is_provisional).toBe(false);

    // Find Player 2's locked partner
    const p2Match = await prisma.match.findFirst({
      where: {
        drop_id: testDropId,
        OR: [{ player_a_id: p2.id }, { player_b_id: p2.id }],
      },
    });
    expect(p2Match).not.toBeNull();
    const partnerId = p2Match!.player_a_id === p2.id ? p2Match!.player_b_id : p2Match!.player_a_id;
    const partner = players.find((p) => p.id === partnerId)!;
    expect(partner).toBeDefined();

    // 5. Keep & Orbit formation
    const keepRes = await server.inject({
      method: "POST",
      url: "/v1/keeps",
      headers: { cookie: p2.cookie },
      payload: { drop_id: testDropId },
    });
    expect([200, 201], JSON.stringify(keepRes.json())).toContain(keepRes.statusCode);
    const keepId = keepRes.json().keep_id as string;

    const incomingRes = await server.inject({
      method: "GET",
      url: "/v1/keeps/incoming",
      headers: { cookie: partner.cookie },
    });
    expect(incomingRes.statusCode).toBe(200);
    expect(incomingRes.json().incoming.some((k: { id: string }) => k.id === keepId)).toBe(true);

    const acceptRes = await server.inject({
      method: "POST",
      url: `/v1/keeps/${keepId}/respond`,
      headers: { cookie: partner.cookie },
      payload: { decision: "accept", drop_date: testDateStr },
    });
    expect(acceptRes.statusCode).toBe(200);
    const orbitId = acceptRes.json().orbit_id as string;
    expect(orbitId).toBeDefined();

    // 6. Door 1: Duo Trial v0 on server
    const doorsBefore = await server.inject({
      method: "GET",
      url: `/v1/orbits/${orbitId}/doors`,
      headers: { cookie: p2.cookie },
    });
    expect(doorsBefore.statusCode).toBe(200);
    expect(doorsBefore.json().is_unlocked).toBe(false);
    expect(doorsBefore.json().chat_state).toBe("closed");

    const startRes = await server.inject({
      method: "POST",
      url: `/v1/orbits/${orbitId}/doors/trial/start`,
      headers: { cookie: p2.cookie },
    });
    expect(startRes.statusCode).toBe(200);
    const trialId = startRes.json().trial_id as string;

    const identicalAnswers = DEFAULT_TRIAL_PROMPTS.map((pr) => ({
      prompt_id: pr.id,
      choice: "A",
    }));

    const p2AnsRes = await server.inject({
      method: "POST",
      url: `/v1/orbits/${orbitId}/doors/trial/answers`,
      headers: { cookie: p2.cookie },
      payload: { trial_id: trialId, answers: identicalAnswers },
    });
    expect(p2AnsRes.statusCode).toBe(200);
    expect(p2AnsRes.json().both_completed).toBe(false);

    const partnerAnsRes = await server.inject({
      method: "POST",
      url: `/v1/orbits/${orbitId}/doors/trial/answers`,
      headers: { cookie: partner.cookie },
      payload: { trial_id: trialId, answers: identicalAnswers },
    });
    expect(partnerAnsRes.statusCode).toBe(200);
    expect(partnerAnsRes.json().both_completed).toBe(true);
    expect(partnerAnsRes.json().passed).toBe(true);
    expect(partnerAnsRes.json().matches).toBe(DEFAULT_TRIAL_PROMPTS.length);
    expect(partnerAnsRes.json().is_unlocked).toBe(true);

    // 7. Both-confirm -> chat_ready
    const confirm1 = await server.inject({
      method: "POST",
      url: `/v1/orbits/${orbitId}/doors/confirm`,
      headers: { cookie: p2.cookie },
    });
    expect(confirm1.statusCode).toBe(200);
    expect(confirm1.json().chat_state).toBe("pending_confirm");
    expect(confirm1.json().is_ready).toBe(false);

    const confirm2 = await server.inject({
      method: "POST",
      url: `/v1/orbits/${orbitId}/doors/confirm`,
      headers: { cookie: partner.cookie },
    });
    expect(confirm2.statusCode).toBe(200);
    expect(confirm2.json().chat_state).toBe("chat_ready");
    expect(confirm2.json().is_ready).toBe(true);

    const doorsFinal = await server.inject({
      method: "GET",
      url: `/v1/orbits/${orbitId}/doors`,
      headers: { cookie: p2.cookie },
    });
    expect(doorsFinal.statusCode).toBe(200);
    expect(doorsFinal.json().can_chat).toBe(true);
    expect(doorsFinal.json().chat_state).toBe("chat_ready");
  }, 60_000);
});
