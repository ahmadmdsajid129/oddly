import { flushInbox } from "./routes/inbox.js";
import { ticketProof } from "./ticket-fixture.js";
import fastify from "fastify";
import cookie from "@fastify/cookie";
import { randomUUID } from "node:crypto";
import { it, expect } from "vitest";
import { signAccessToken } from "./auth/tokens.js";
import { prisma as db } from "./db/client.js";
import { performanceRank, secretPair, ticketRoutes, ticketSpeedRank } from "./routes/tickets.js";
import { solve, ticketDay, puzzle, rarity, streak, monday, type TicketState } from "@oddly/shared";
it("gives all five solutions equal reach across the week", () => {
  for (let day = 20000; day < 20007; day++)
    for (let seed = 0; seed < 120; seed++) {
      const p = puzzle(
        day,
        Array.from({ length: 24 }, (_, i) => (seed * 37 + i * 61 + i * seed) % 256)
      );
      for (let i = 0; i < 5; i++) {
        const v = ticketProof(p, i);
        expect(solve(p, v)).toBe(i);
        expect(solve(p, v.slice(0, -1))).toBeNull();
        expect(solve(p, [...v, 0])).toBeNull();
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
    const open = { action: "open" };
    const go = async (id: string, payload: Record<string, unknown>, code = 200) => {
      const r = await app.inject({
        method: "POST",
        url: "/v1/tickets",
        cookies: id
          ? { oddly_at: await signAccessToken({ accountId: id, emailHash: id, displayName: "QA" }) }
          : {},
        payload:
          payload === open && id
            ? {
                action: "open",
                day: ticketDay(Date.now()),
                deck: 5,
                pair: secretPair(id, ticketDay(Date.now()), 5),
              }
            : payload,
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

      await go("", open, 401);
      await go(a, { action: "open" }, 403);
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
      await go(a, { action: "move", day: day - 1, proof: [0] }, 409);
      await go(a, { action: "move", day, proof: [] }, 400);
      expect((await go(a, { action: "move", day, proof: [0] })).pages[0]!.route).toBeNull();
      for (const id of ids) {
        const board = (await go(id, open)).puzzle;
        const move = { action: "move", day, proof: ticketProof(board, 2) };
        const [u, v] = await Promise.all([go(id, move), go(id, move)]);
        expect(u.pages[0]!.route).toBe(2);
        expect(u.pages[0]!.elapsed).toBeGreaterThan(0);
        expect(v.pages[0]!.elapsed).toBe(u.pages[0]!.elapsed);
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
      await db.submission.createMany({
        data: ids.map((id) => ({
          drop_id: drop,
          drop_date: date,
          request_id: randomUUID(),
          player_id: id,
          answers: [],
        })),
      });
      await db.drop.update({ where: { id: drop }, data: { pairing_locked_at: new Date() } });
      expect(
        await db.$queryRaw`SELECT kind FROM ot_news WHERE recipient=${b} AND ref=${drop}`
      ).toEqual([{ kind: "recap" }]);
      const news = () =>
        db.$queryRaw<{ kind: string }[]>`SELECT kind FROM ot_visible WHERE recipient=${a}`;
      expect((await news()).map((n) => n.kind).sort()).toEqual([
        "half",
        "hidden",
        "orbit",
        "perfect",
      ]);
      await db.$executeRaw`INSERT INTO ot_devices(recipient,endpoint,keys) VALUES(${a},${"https://fcm.googleapis.com/" + a},'{}')`;
      const noon = new Date("2026-12-17T06:30:00Z");
      let sends = 0;
      await flushInbox(async () => {
        sends++;
        throw Error();
      }, noon);
      await db.$executeRaw`UPDATE ot_news SET due=CASE WHEN attempts>0 THEN now() END WHERE recipient=${a}`;
      await Promise.all([
        flushInbox(async () => {
          sends++;
        }, noon),
        flushInbox(async () => {
          sends++;
        }, noon),
      ]);
      expect(sends).toBe(2);
      await db.block.create({ data: { blocker_id: b, blocked_id: a } });
      for (const id of ids) {
        const r = await go(id, open);
        expect(r.coop).toHaveLength(0);
        expect(r.pages[0]!.paired).toBe(false);
      }
      expect(await news()).toEqual([]);
      await go(a, half, 403);
    } finally {
      await db.match.deleteMany({ where: { drop_id: drop } });
      await db.submission.deleteMany({ where: { drop_id: drop } });
      await db.drop.deleteMany({ where: { id: drop } });
      await db.orbit.deleteMany({ where: { id: orbit } });
      await db.player.deleteMany({ where: { id: { in: ids } } });
      await db.account.deleteMany({ where: { id: { in: ids } } });
      await app.close();
    }
  },
  30000
);

it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "limits speed to the same day and edition, splitting ties after 100 timed finishes",
  async () => {
    await db.$transaction(async (tx) => {
      await tx.$executeRaw`CREATE TEMP TABLE hidden_tickets(day integer, edition integer, elapsed integer) ON COMMIT DROP`;
      await tx.$executeRaw`INSERT INTO hidden_tickets SELECT 123,2,i FROM generate_series(1,99) i`;
      await tx.$executeRaw`INSERT INTO hidden_tickets VALUES (122,2,1),(123,1,1),(123,2,NULL)`;
      expect(await ticketSpeedRank(tx, 123, 10)).toBeNull();
      await tx.$executeRaw`INSERT INTO hidden_tickets VALUES (123,2,10)`;
      expect(await ticketSpeedRank(tx, 123, 10)).toBe(10);
      expect(await ticketSpeedRank(tx, 123, 1)).toBe(0.5);
      await tx.$executeRaw`ALTER TABLE hidden_tickets ADD COLUMN account serial`;
      await tx.$executeRaw`CREATE TEMP TABLE ot_runs ON COMMIT DROP AS SELECT account,day,1 AS attempts,0 AS misses,false AS hinted FROM hidden_tickets`;
      expect(await performanceRank(tx, 123, 101)).toBe(0);
      expect(await performanceRank(tx, 123, 0)).toBe(100);
      expect(await performanceRank(tx, 123, 85)).toBeCloseTo(50, 0);
    });
  }
);
