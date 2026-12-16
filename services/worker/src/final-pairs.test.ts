import { randomUUID } from "node:crypto";
import { it, expect } from "vitest";
import { historyScore, optimize, rhythmScore } from "./final-pairs.js";
import { PipelineWorker } from "./workers/pipeline.worker.js";
import { prisma as db } from "./db.js";

it("optimizes the whole graph and respects missing edges", () => {
  expect(
    optimize([
      [0, 1, 100],
      [0, 2, 99],
      [1, 3, 99],
      [2, 3, 40],
    ])
  ).toEqual([2, 3, 0, 1]);
  expect(
    optimize([
      [0, 2, 10],
      [1, 3, 7],
    ])
  ).toEqual([2, 3, 0, 1]);
});
it("shrinks sparse history and ignores incomplete timing", () => {
  const history = new Map(Array.from({ length: 5 }, (_, i) => [String(i), new Map([["q", "a"]])]));
  expect(historyScore(history, history).score).toBeCloseTo(7 / 9);
  const times = new Map([
    ["a", 1],
    ["b", 2],
    ["c", 3],
    ["d", 4],
  ]);
  expect(rhythmScore(times, times)).toBe(1);
  expect(rhythmScore(times, new Map())).toBeNull();
});
it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "200 players, 20 in one lane, ten identical produce five distinct reciprocal locks across retries",
  async () => {
    const players: string[] = Array.from({ length: 200 }, () => randomUUID());
    const lanes = [randomUUID(), randomUUID()];
    const drops = [randomUUID(), randomUUID()];
    const day = new Date("2026-12-15");
    const ten = players.slice(0, 10);
    try {
      await db.player.createMany({
        data: players.map((id, i) => ({
          id,
          did: id,
          region: i % 2 ? "IN" : "NP",
          age_band: "18-24",
        })),
      });
      await db.block.create({ data: { blocker_id: players[1]!, blocked_id: players[0]! } });
      for (const [n, id] of drops.entries()) {
        const lane_id = lanes[n]!;
        await db.lane.create({
          data: {
            id: lane_id,
            slug: lane_id,
            name_key: "qa",
            description_key: "qa",
            accent_token: "mint",
            icon_key: "qa",
          },
        });
        await db.drop.create({
          data: {
            id,
            lane_id,
            drop_date: day,
            status: "closed",
            opens_at: day,
            closes_at: new Date(+day + 86400000),
          },
        });
        const qs = Array.from({ length: 5 }, () => randomUUID());
        await db.question.createMany({
          data: qs.map((q, i) => ({
            id: q,
            drop_id: id,
            lane_id,
            position: i + 1,
            type: "text" as const,
            payload: {},
          })),
        });
        const group = n ? [...players.slice(20), ...players.slice(0, 2)] : players.slice(0, 20);
        await db.submission.createMany({
          data: group.map((player_id, i) => ({
            drop_id: id,
            drop_date: day,
            player_id,
            lane_id,
            request_id: randomUUID(),rhythm:Object.fromEntries(qs.map((q,j)=>[q,800+j*50+i])),
            answers: qs.map((question_id, j) => ({
              question_id,
              value: !n && i < 10 ? "a" : String((i + j) % 7),
            })),
          })),
        });
        await db.match.create({
          data: {
            drop_id: id,
            lane_id,
            drop_date: day,
            player_a_id: group[0]!,
            player_b_id: group[2]!,
            similarity_score: 0.1,
            is_provisional: true,
          },
        });
        const run = () =>
          PipelineWorker.executeMatchFinal({ publish: async () => 0 } as never, id, {
            chunkSize: 7,
            concurrency: 2,
          });
        await run();
        const where = { drop_id: id };
        expect((await db.submission.findMany({where})).every(s=>s.rhythm===null)).toBe(true);
        const pairs = await db.match.findMany({ where });
        expect(pairs.length).toBe(group.length / 2);
        expect(pairs.every((p) => p.is_mutual && !p.is_provisional && p.lane_id === lane_id)).toBe(
          true
        );
        expect(new Set(pairs.flatMap((p) => [p.player_a_id, p.player_b_id]))).toEqual(
          new Set(group)
        );
        expect(
          pairs.some((p) =>
            [p.player_a_id, p.player_b_id].every((x) => players.slice(0, 2).includes(x))
          )
        ).toBe(false);
        if (!n) {
          const identical = pairs.filter(
            (p) => ten.includes(p.player_a_id) && ten.includes(p.player_b_id)
          );
          expect(identical).toHaveLength(5);
          expect(identical.every((p) => p.similarity_score === 1 && p.tie_group_size >= 8)).toBe(
            true
          );
        }
        await run();
        expect(new Set((await db.match.findMany({ where })).map((p) => p.id))).toEqual(
          new Set(pairs.map((p) => p.id))
        );
      }
    } finally {
      const where = { drop_id: { in: drops } };
      await db.match.deleteMany({ where });
      await db.oddnessScore.deleteMany({ where: { submission: { player_id: { in: players } } } });
      await db.batchRun.deleteMany({ where });
      await db.submission.deleteMany({ where });
      await db.question.deleteMany({ where });
      await db.drop.deleteMany({ where: { id: { in: drops } } });
      await db.lane.deleteMany({ where: { id: { in: lanes } } });
      await db.player.deleteMany({ where: { id: { in: players } } });
    }
  },
  60000
);
