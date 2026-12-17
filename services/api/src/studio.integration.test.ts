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
