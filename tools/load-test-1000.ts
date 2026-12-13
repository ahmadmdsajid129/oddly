/**
 * @file load-test-1000.ts
 *
 * Phase D3 (D3.04): 1,000-Player Load Test (Submission Wave + 07:00 IST Final Batch).
 * Runs against real Fastify API, PostgreSQL 16 (oddly_test), and Redis 7.
 *
 * Targets:
 *   - 1,000 submissions with 0 lost and 0 false 429s
 *   - p95 submit latency < 300ms
 *   - 07:00 IST final mutual pairing batch completes under 60s
 */

import { randomUUID } from "node:crypto";
import { PrismaClient, executeMutualPairing, type SubmissionForMatching } from "@oddly/shared";
import { buildServer } from "../services/api/src/server.js";
import { signAccessToken } from "../services/api/src/auth/tokens.js";

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx]!;
}

async function main() {
  const prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
  await prisma.$connect();

  const server = await buildServer({
    logger: false,
    underPressure: false,
    ipRateLimitCeiling: 5000,
  });
  await server.ready();

  const testDateStr = "2033-07-01";
  const testDropDate = new Date(`${testDateStr}T00:00:00.000Z`);
  const testDropId = randomUUID();
  const qIds = [randomUUID(), randomUUID(), randomUUID(), randomUUID(), randomUUID()];
  const playerIds: string[] = [];

  try {
    const lane = await prisma.lane.upsert({
      where: { slug: "everyday" },
      update: {},
      create: {
        slug: "everyday",
        name_key: "lane.everyday.name",
        description_key: "lane.everyday.desc",
        accent_token: "violet",
        icon_key: "sparkles",
        status: "open",
        sort_order: 1,
      },
    });

    await prisma.submissionAnswer.deleteMany({ where: { drop_date: testDropDate } });
    await prisma.submission.deleteMany({ where: { drop_date: testDropDate } });
    await prisma.drop.deleteMany({ where: { lane_id: lane.id, drop_date: testDropDate } });

    await prisma.drop.create({
      data: {
        id: testDropId,
        lane_id: lane.id,
        drop_date: testDropDate,
        opens_at: new Date(Date.now() - 3600_000),
        closes_at: new Date(Date.now() + 86400_000),
        status: "live",
        questions: {
          create: qIds.map((qid, idx) => ({
            id: qid,
            lane_id: lane.id,
            position: idx + 1,
            type: "text",
            format: "pick1",
            payload: { prompt: `Load test Q${idx + 1}` },
            answerOptions: {
              create: [
                { value: "A", label: "Opt A", display_order: 1 },
                { value: "B", label: "Opt B", display_order: 2 },
                { value: "C", label: "Opt C", display_order: 3 },
              ],
            },
          })),
        },
      },
    });

    const N = 1000;
    const playerData = Array.from({ length: N }, (_, i) => {
      const id = randomUUID();
      playerIds.push(id);
      return {
        id,
        did: `did_load_${i}_${id.slice(0, 8)}`,
        region: i % 3 === 0 ? "IN" : i % 3 === 1 ? "US" : "GB",
        age_band: "25-34",
        age_confirmed_at: new Date(),
        is_synthetic: true,
      };
    });

    await prisma.player.createMany({ data: playerData });

    const cookies = await Promise.all(
      playerData.map(async (p, i) => {
        const tok = await signAccessToken({
          accountId: randomUUID(),
          emailHash: `load_${i}_${p.id}`,
          displayName: `Load${i}`,
        });
        return `oddly_at=${tok}`;
      })
    );

    // Dispatch 1,000 submissions in waves of 25 concurrent requests
    const latenciesMs: number[] = [];
    let okCount = 0;
    let err429 = 0;
    let errOther = 0;
    const waveStart = performance.now();

    const CONCURRENCY = 25;
    for (let start = 0; start < N; start += CONCURRENCY) {
      const batch = playerData.slice(start, start + CONCURRENCY);
      await Promise.all(
        batch.map(async (p, offset) => {
          const idx = start + offset;
          const t0 = performance.now();
          const res = await server.inject({
            method: "POST",
            url: "/v1/submissions",
            remoteAddress: `10.${Math.floor(idx / 250)}.${Math.floor((idx % 250) / 10)}.${(idx % 10) + 1}`,
            headers: { cookie: cookies[idx]! },
            payload: {
              drop_id: testDropId,
              player_id: p.id,
              request_id: `req_load_${idx}_${testDropId.slice(0, 8)}`,
              timing_ms: 4200,
              answers: qIds.map((qid, qIdx) => ({
                question_id: qid,
                value: ["A", "B", "C"][(idx + qIdx) % 3]!,
                type: "text",
              })),
            },
          });
          latenciesMs.push(performance.now() - t0);
          if (res.statusCode === 200 || res.statusCode === 201) okCount++;
          else if (res.statusCode === 429) err429++;
          else errOther++;
        })
      );
    }

    const waveDurationMs = performance.now() - waveStart;
    latenciesMs.sort((a, b) => a - b);
    const p50 = percentile(latenciesMs, 50);
    const p95 = percentile(latenciesMs, 95);
    const p99 = percentile(latenciesMs, 99);

    // 07:00 IST final batch timing
    const dbSubs = await prisma.submission.findMany({
      where: { drop_id: testDropId },
      include: { submissionAnswers: true },
    });

    const pool: SubmissionForMatching[] = dbSubs.map((s) => ({
      submission_id: s.id,
      player_id: s.player_id,
      drop_id: s.drop_id,
      answers: s.submissionAnswers.map((a) => ({ question_id: a.question_id, value: a.value })),
      submitted_at: s.submitted_at,
    }));

    const batchStart = performance.now();
    const pairing = executeMutualPairing(pool, testDropId, new Map(), undefined, 32);
    const batchDurationMs = performance.now() - batchStart;

    const summary = {
      players: N,
      okSubmissions: okCount,
      lostSubmissions: N - okCount,
      err429,
      errOther,
      waveDurationMs: Math.round(waveDurationMs),
      p50SubmitMs: Number(p50.toFixed(1)),
      p95SubmitMs: Number(p95.toFixed(1)),
      p99SubmitMs: Number(p99.toFixed(1)),
      batchMatchedCount: pairing.matches.length,
      batchDurationMs: Math.round(batchDurationMs),
      passed: okCount === N && err429 === 0 && p95 < 300 && batchDurationMs < 60_000,
    };

    console.log(JSON.stringify(summary, null, 2));
    return summary.passed ? 0 : 1;
  } finally {
    await prisma.oddnessScore.deleteMany({ where: { drop_date: testDropDate } }).catch(() => {});
    await prisma.answerStat.deleteMany({ where: { drop_date: testDropDate } }).catch(() => {});
    await prisma.submissionAnswer.deleteMany({ where: { drop_date: testDropDate } }).catch(() => {});
    await prisma.submission.deleteMany({ where: { drop_date: testDropDate } }).catch(() => {});
    await prisma.answerOption.deleteMany({ where: { question: { drop_id: testDropId } } }).catch(() => {});
    await prisma.question.deleteMany({ where: { drop_id: testDropId } }).catch(() => {});
    await prisma.drop.deleteMany({ where: { id: testDropId } }).catch(() => {});
    if (playerIds.length > 0) {
      await prisma.player.deleteMany({ where: { id: { in: playerIds } } }).catch(() => {});
    }
    await server.close();
    await prisma.$disconnect();
  }
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

