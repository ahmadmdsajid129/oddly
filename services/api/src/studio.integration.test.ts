import { SCENE, newRule, replay, type Scene } from "@oddly/shared";
import { FLOW, graphError, flowProof, solve, puzzle, type Graph } from "@oddly/shared";
import fastify from "fastify";
import { it, expect } from "vitest";
import {
  automatic,
  week,
  recipe,
  themes,
  monday,
  ticketDay,
  performancePoints,
} from "@oddly/shared";
import { pack, schedule, simulate, studioRoutes } from "./routes/studio.js";
import { prisma } from "./db/client.js";
it("simulates every mechanic at every difficulty and rotates weekly", () => {
  for (let level = 1; level <= 3; level++) {
    const games = themes.flatMap((_, kind) => (kind === 7 ? [] : [recipe(kind, 37, level)]));
    expect(simulate(games, 20000)).toEqual(games.map(() => 100));
  }
  for (let d = 20000; d < 20365; d += 7) {
    const first = pack.parse(automatic(d)),
      next = pack.parse(automatic(d + 7));
    expect(first.every((g) => !next.some((n) => n.kind === g.kind))).toBe(true);
  }
  expect(performancePoints(1, 0, false, 0)).toBe(100);
  expect(performancePoints(2, 1, true, 20)).toBeLessThan(80);
});
it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "schedules approved packs only, rejects stale edits, rolls back and audits",
  async () => {
    const app = fastify();
    const prev = process.env.ADMIN_OPS_SECRET;
    process.env.ADMIN_OPS_SECRET = "test-studio";
    const start = monday(ticketDay(Date.now())) + 350;
    const headers = {
      "x-admin-secret": "test-studio",
      "x-admin-id": "private-test",
      "x-admin-role": "owner",
    };
    const games = week(start);
    games[0] = { ...games[0]!, kind: FLOW, graph: example };
    games[1] = { ...games[1]!, ...sceneFixture() };
    const url = "/v1/admin/studio";
    const read = async () => (await app.inject({ url: url + "?week=" + start, headers })).json();
    const post = async (action: string, base: string, rows = games, day = start) =>
      (
        await app.inject({
          url,
          method: "POST",
          headers,
          payload: { monday: day, base, games: rows, action },
        })
      ).statusCode;
    try {
      await app.register(studioRoutes);
      expect((await app.inject({ url })).statusCode).toBe(403);
      expect(await post("draft", "", games, start - 350)).toBe(409);
      const data = await read();
      expect(data.history).toEqual([]);
      expect(await post("publish", "")).toBe(409);
      expect(await post("draft", "", Array(7).fill(games[0]))).toBe(400);
      expect(await post("draft", "")).toBe(200);
      expect(await post("draft", "")).toBe(409);
      const id = (await read()).history[0].id;
      expect(await post("approve", id, week(start, 1))).toBe(409);
      expect(await post("approve", id)).toBe(200);
      expect(await schedule(prisma, start)).toEqual(automatic(start));
      expect(await post("publish", (await read()).history[0].id)).toBe(200);
      expect(await schedule(prisma, start + 5)).toEqual(games);
      expect(await post("rollback", (await read()).history[0].id)).toBe(200);
      expect((await read()).history).toHaveLength(4);
    } finally {
      await prisma.$executeRaw`DELETE FROM ot_weeks WHERE monday=${start} AND actor='private-test'`;
      if (prev === undefined) delete process.env.ADMIN_OPS_SECRET;
      else process.env.ADMIN_OPS_SECRET = prev;
      await app.close();
    }
  }
);

const example: Graph = {
  version: 1,
  nodes: [
    { id: 0, x: 0, y: 0, op: "start", n: 1, next: 1 },
    { id: 1, x: 0, y: 0, op: "fork", n: 2, next: 2, alt: 4 },
    { id: 2, x: 0, y: 0, op: "shift", n: 3, next: 3 },
    { id: 3, x: 0, y: 0, op: "lights", n: 2, next: 6 },
    { id: 4, x: 0, y: 0, op: "echo", n: 3, next: 5 },
    { id: 5, x: 0, y: 0, op: "mirror", n: 1, next: 6 },
    { id: 6, x: 0, y: 0, op: "pick", n: 1, next: 7 },
    { id: 7, x: 0, y: 0, op: "end", n: 1 },
  ],
};
it("checks every branch and rejects partial, incorrect and extra inputs", () => {
  expect(graphError(example)).toBe("");
  const game = { ...recipe(0), kind: FLOW, graph: example };
  expect(simulate([game], 20000)).toEqual([100]);
  const p = { ...puzzle(20000, [1, 2, 3]), right: [0, 1, 2, 3, 4], game };
  expect(flowProof(p, 0)).toEqual([0, 3, 4, 3]);
  expect(flowProof(p, 1)).toEqual([1, 0, 4, 4]);
  for (let i = 0; i < 5; i++) {
    const v = flowProof(p, i);
    expect(solve(p, v)).toBe(i);
    for (const bad of [v.slice(0, -1), [...v, 0], [...v.slice(0, -1), 5], [-1], []])
      expect(solve(p, bad)).toBeNull();
  }
});
it("rejects unsafe, disconnected, incomplete and circular games", () => {
  for (const patch of [
    { id: 0, next: 7 },
    { id: 0, next: 20 },
    { id: 1, alt: 2 },
    { id: 5, next: 4 },
    { id: 1, n: 0 },
    { id: 2, op: "script" },
    { id: 3, next: 3 },
    { id: 1, next: 6 },
    { id: 4, x: 3000 },
    { id: 3, op: "echo" },
  ]) {
    const graph = {
      ...example,
      nodes: example.nodes.map((b) => (b.id === patch.id ? { ...b, ...patch } : b)),
    };
    const games = week(20000);
    expect(pack.safeParse([{ ...games[0], kind: FLOW, graph }, ...games.slice(1)]).success).toBe(
      false
    );
  }
});

function sceneFixture() {
  const scene: Scene = {
    version: 1,
    instructions: "Move and wait",
    objects: [{ name: "Token", shape: "\u2600", x: 0, y: 1 }],
    vars: [0, 0, 0],
    rules: [newRule, { ...newRule, event: "Wait", op: "Win", source: 0 }],
  };
  return {
    scene,
    kind: SCENE,
    proofs: Array.from({ length: 5 }, (_, i) => [...Array<number>(i).fill(1), 4]),
  };
}
it("replays scene wins, rejects extra moves, missing routes and unsafe scripts", () => {
  const games = week(20000),
    g = { ...games[0]!, ...sceneFixture() };
  games[0] = g;
  expect(pack.safeParse(games).success).toBe(true);
  expect(simulate([g], 20000)).toEqual([100]);
  for (const proof of [[0, 4], [1, 4, 4], [1, 11], [1, -1], [1, 1.5], Array(33).fill(1)])
    expect(replay(g.scene, 0, proof).outcome).toBeNull();
  for (const patch of [
    { proofs: g.proofs.slice(0, 4) },
    { seed: -1 },
    { proofs: Array(5).fill([4]) },
    { scene: { ...g.scene, rules: [{ ...newRule, op: "Script" }] } },
    { scene: { ...g.scene, rules: Array(25).fill(newRule) } },
  ])
    expect(pack.safeParse([{ ...g, ...patch }, ...games.slice(1)]).success).toBe(false);
  const s = { ...g.scene, rules: [{ ...newRule, op: "Random" as const, amount: 4, delay: 1 }] };
  const a = replay(s, 103, [1, 1]);
  expect(a).toEqual(replay(s, 103, [1, 1]));
  expect(a.trace).toContain("#1 Random");
});
