import fastify from "fastify";
import cookie from "@fastify/cookie";
import { randomUUID } from "node:crypto";
import { it, expect } from "vitest";
import { signAccessToken } from "./auth/tokens.js";
import { prisma as db } from "./db/client.js";
import { ticketRoutes } from "./routes/tickets.js";
import {
  targets,
  ticketDay,
  puzzle,
  nearest,
  rarity,
  streak,
  monday,
  type TicketState,
} from "@oddly/shared";
it("gives all five solutions equal reach across the week", () => {
  for (let day = 20000; day < 20007; day++)
    for (let seed = 0; seed < 120; seed++) {
      const p = puzzle(day, Array(8).fill(seed));
      expect(new Set(targets(p).map((t) => t.y)).size).toBe(5);
      for (const t of targets(p)) {
        const a = { x: 150 - t.x / 2, y: 150 - t.y / 2 },
          b = { x: 150 + t.x / 2, y: 150 + t.y / 2 };
        expect(nearest(p, a, b)).toMatchObject({ d: 0, mark: t.mark });
      }
    }
});
it("resets at 07:00 IST, preserves yesterday, handles weekly boundaries and thin samples", () => {
  const ms = Date.parse("2026-12-14T01:30:00Z"),
    d = ticketDay(ms);
  expect(ticketDay(ms - 1)).toBe(d - 1);
  expect(monday(d + 6)).toBe(d);
  expect(monday(d - 1)).toBe(d - 7);
  expect(streak([d - 1, d - 2, d - 4], d)).toBe(2);
  expect(streak([d - 2], d)).toBe(0);
  const p = {
    route: 0,
    day: d,
    moves: 1,
    solved: 99,
    found: 1000,
    paired: false,
    together: false,
    coincidence: false,
    counts: [12, 70, 6, 7, 4],
  };
  expect(rarity(p)).toBeNull();
  expect(rarity({ ...p, solved: 310 })?.tier).toBe("Epic");
});
it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "locks rewards, pairs mutually, validates both halves and hides blocked pairs",
  async () => {
    const app = fastify();
    await app.register(cookie, { secret: randomUUID() });
    await app.register(ticketRoutes);
    const a = randomUUID(),
      b = randomUUID(),
      orbit = randomUUID(),
      drop = randomUUID(),
      ids = [a, b];
    const go = async (id: string, payload: Record<string, unknown>, code = 200) => {
      const r = await app.inject({
        method: "POST",
        url: "/v1/tickets",
        cookies: id
          ? { oddly_at: await signAccessToken({ accountId: id, emailHash: id, displayName: "QA" }) }
          : {},
        payload,
      });
      expect(r.statusCode, r.body).toBe(code);
      return code === 200 ? r.json<TicketState>() : null!;
    };
    try {
      await db.account.createMany({
        data: ids.map((id) => ({ id, google_sub: id, email_hash: id, display_name: "QA" })),
      });
      await db.player.createMany({
        data: ids.map((id) => ({
          id,
          did: id,
          account_id: id,
          region: "IN",
          age_band: "18-24",
          age_confirmed_at: new Date(),
        })),
      });
      await db.orbit.create({
        data: { id: orbit, player_a_id: a, player_b_id: b, started_on: new Date() },
      });
      const open = { action: "open" };
      await go("", open, 401);
      const [one, two] = await Promise.all(ids.map((id) => go(id, open)));
      const day = one!.puzzle.day;
      // Choose unused historical QA days so current-day totals never need rewriting.
      const samples = await db.$queryRaw<
        { d: number }[]
      >`SELECT d FROM generate_series(10000,11000) d WHERE NOT EXISTS(SELECT 1 FROM ticket_totals WHERE day=d) ORDER BY d LIMIT 3`;
      const added: number[] = [];
      try {
        for (const [index, total] of [99, 100, 310].entries()) {
          const d = samples[index]!.d;
          await db.$executeRaw`INSERT INTO ticket_totals(day,found,solved,counts) VALUES(${d},${total},${total},ARRAY[${total - 12}::int,0,12,0,0])`;
          added.push(d);
          await db.$executeRaw`INSERT INTO hidden_tickets(day,account,route,moves) VALUES(${d},${a},2,1)`;
        }
        const history = (await go(a, open)).pages;
        const [small, boundary, large] = added.map((d) => history.find((p) => p.day === d)!);
        expect(rarity(small!)).toBeNull();
        expect(boundary!.counts).toEqual([0, 0, 12, 0, 0]);
        expect(rarity(boundary!)?.percent).toBeCloseTo(13.6);
        expect(rarity(large!)?.percent).toBeCloseTo(5.07);
        expect(rarity(large!)?.tier).toBe("Epic");
      } finally {
        await db.$executeRaw`DELETE FROM hidden_tickets WHERE account=${a} AND day=ANY(${added}::int[])`;
        await db.$executeRaw`DELETE FROM ticket_totals WHERE day=ANY(${added}::int[])`;
      }
      const date = new Date(day * 86400000);
      expect(one!.pages[0]!.counts).toEqual([0, 0, 0, 0, 0]);
      expect((await go(a, open)).puzzle).toEqual(one!.puzzle);
      await go(a, { action: "seek", day, enabled: true }, 403);
      await db.drop.create({
        data: {
          id: drop,
          drop_date: date,
          opens_at: date,
          closes_at: new Date(+date + 86400000),
          status: "closed",
        },
      });
      await db.match.create({
        data: {
          drop_id: drop,
          drop_date: date,
          player_a_id: a,
          player_b_id: b,
          similarity_score: 1,
          is_mutual: true,
          is_provisional: true,
        },
      });

      expect((await go(a, open)).pages[0]!.found).toBe(
        two!.pages[0]!.found > one!.pages[0]!.found ? two!.pages[0]!.found : one!.pages[0]!.found
      );
      await go(a, { action: "move", day: day - 1, points: one!.puzzle.start }, 409);
      await go(a, { action: "move", day, points: [] }, 400);
      expect(
        (await go(a, { action: "move", day, points: one!.puzzle.start })).pages[0]!.route
      ).toBeNull();
      for (const id of ids) {
        const board = (await go(id, open)).puzzle;
        const t = targets(board).find((t) => t.mark === 2)!;
        const move = {
          action: "move",
          day,
          points: [
            { x: 150 - t.x / 2, y: 150 - t.y / 2 },
            { x: 150 + t.x / 2, y: 150 + t.y / 2 },
          ],
        };
        const [u, v] = await Promise.all([go(id, move), go(id, move)]);
        expect(u.pages[0]!.route).toBe(2);
        expect(v.pages[0]!.moves).toBe(id === a ? 2 : 1);
      }
      await Promise.all(ids.map((id) => go(id, { action: "seek", day, enabled: true })));
      for (const id of ids) expect((await go(id, open)).pages[0]!.paired).toBe(true);
      expect((await go(a, open)).pages[0]!.coincidence).toBe(false);
      await db.match.updateMany({ where: { drop_id: drop }, data: { is_provisional: false } });
      expect((await go(a, open)).pages[0]!.coincidence).toBe(true);
      const half = { action: "half", day, orbit };
      await go(a, { ...half, orbit: randomUUID() }, 403);
      await go(a, half);
      await go(b, half);
      for (const id of ids) {
        const c = (await go(id, open)).coop[0]!;
        expect((await go(id, { ...half, answer: (c.received! + 1) % 5 })).coop[0]!.answered).toBe(
          false
        );
        await go(id, { ...half, answer: c.received });
      }
      expect((await go(a, open)).pages[0]!.together).toBe(true);
      await db.block.create({ data: { blocker_id: b, blocked_id: a } });
      for (const id of ids) {
        const r = await go(id, open);
        expect(r.coop).toHaveLength(0);
        expect(r.pages[0]!.paired).toBe(false);
      }
      await go(a, half, 403);
    } finally {
      await db.match.deleteMany({ where: { drop_id: drop } });
      await db.drop.deleteMany({ where: { id: drop } });
      await db.orbit.deleteMany({ where: { id: orbit } });
      await db.player.deleteMany({ where: { id: { in: ids } } });
      await db.account.deleteMany({ where: { id: { in: ids } } });
      await app.close();
    }
  },
  30000
);
