import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { ticketDay } from "@oddly/shared";
import { duoPuzzle, shortestCircuit, type DuoPuzzle, type DuoInput } from "@oddly/shared/duo";
import { prisma as db } from "./db/client.js";
import { migratePairing } from "./db/pairing-migration.js";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";
function perfect(puzzle: DuoPuzzle): [DuoInput, DuoInput] {
  switch (puzzle.kind) {
    case "circuit":
      return [shortestCircuit(puzzle.parts[0]), shortestCircuit(puzzle.parts[1])];
    case "mirror":
      return puzzle.targets;
    case "rule":
      return [[puzzle.targets[0]], [puzzle.targets[1]]];
    case "words":
      return [
        [0, 1, 2, 3, 4],
        [0, 1, 2, 3, 4],
      ];
  }
}
it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "verifies four daily Duo games, secrecy, archive, rematch, notifications and blockers",
  async () => {
    const name = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(name)) throw Error("Expected isolated database");
    await migratePairing(db, name);
    await migratePairing(db, name);
    const app = await buildServer({ logger: false, underPressure: false });
    const accounts = Array.from({ length: 3 }, randomUUID),
      players = Array.from({ length: 3 }, randomUUID),
      orbit = randomUUID(),
      today = ticketDay(Date.now());
    const headers = await Promise.all(
      accounts.map(async (accountId) => ({
        authorization:
          "Bearer " +
          (await signAccessToken({ accountId, emailHash: accountId, displayName: "Duo QA" })),
      }))
    );
    const path = `/v1/orbits/${orbit}/duo`;
    const get = (i: number, day = today, round = 0) =>
      app.inject({ url: `${path}?day=${day}&round=${round}`, headers: headers[i] });
    const post = (i: number, payload: object) =>
      app.inject({ url: path, method: "POST", headers: headers[i], payload });
    const inbox = (i: number) => app.inject({ url: "/v1/inbox", headers: headers[i] });
    try {
      await db.account.createMany({
        data: accounts.map((id) => ({
          id,
          google_sub: id,
          email_hash: id,
          display_name: "Duo QA",
        })),
      });
      await db.player.createMany({
        data: players.map((id, i) => ({
          id,
          did: id,
          account_id: accounts[i],
          age_confirmed_at: new Date(),
          region: "IN",
          age_band: "18-24",
        })),
      });
      const [a, b] = players.slice(0, 2).sort();
      await db.orbit.create({
        data: {
          id: orbit,
          player_a_id: a!,
          player_b_id: b!,
          started_on: new Date((today - 10) * 86400000),
          status: "active",
        },
      });
      expect((await app.inject({ url: path })).statusCode).toBe(401);
      expect((await get(2)).statusCode).toBe(404);
      expect((await get(0, today + 1)).statusCode).toBe(404);
      expect((await get(0, today - 11)).statusCode).toBe(404);
      for (let day = today; day > today - 4; day--) {
        const first = await get(0, day),
          second = await get(1, day);
        expect(first.statusCode, first.body).toBe(200);
        expect(second.statusCode).toBe(200);
        const v = first.json(),
          w = second.json();
        expect(v.id).toBe(w.id);
        expect(v.seed).toBeUndefined();
        expect(v.result).toBeNull();
        expect(v.partnerReady).toBe(false);
        expect(v.side).not.toBe(w.side);
        const [row] = await db.$queryRaw<
          { seed: bigint; kind: DuoPuzzle["kind"] }[]
        >`SELECT seed,kind FROM duo_challenges WHERE id=${v.id}`;
        const puzzle = duoPuzzle(row!.kind, Number(row!.seed)),
          picks = perfect(puzzle);
        expect(v.part).toEqual(puzzle.parts[v.side]);
        expect(w.part).toEqual(puzzle.parts[w.side]);
        expect((await post(0, { action: "submit", day, round: 0, input: [9999] })).statusCode).toBe(
          400
        );
        const submit = async (i: number, input: DuoInput) =>
          post(i, { action: "submit", day, round: 0, input });
        const one = await submit(0, picks[v.side]!);
        expect(one.statusCode, one.body).toBe(200);
        expect(one.json().result).toBeNull();
        const waiting = (await get(1, day)).json();
        expect(waiting.partnerReady).toBe(true);
        expect(waiting.mine).toBeNull();
        expect(waiting.result).toBeNull();
        expect(waiting.input_a).toBeUndefined();
        expect(
          (await inbox(1))
            .json()
            .items.some((n: { url: string }) =>
              n.url.includes(`/games/duo?orbit=${orbit}&day=${day}&round=0`)
            )
        ).toBe(true);
        const [two, repeat] = await Promise.all([
          submit(1, picks[w.side]!),
          submit(1, picks[w.side]!),
        ]);
        expect(two.statusCode, two.body).toBe(200);
        expect(repeat.statusCode).toBe(200);
        expect(two.json().result.score).toBe(100);
        expect((await get(0, day)).json().result.score).toBe(100);
        expect(two.json().onTime).toBe(day === today);
        expect((await submit(0, picks[v.side]!)).json().result.score).toBe(100);
      }
      const summary = (await get(0)).json();
      expect(summary.dailyFinishes).toBe(1);
      expect(summary.streak).toBe(1);
      expect((await post(0, { action: "feedback", day: today, rating: 5 })).json().feedback).toBe(5);
      expect((await get(1)).json().feedback).toBeNull();
      expect((await post(0, { action: "feedback", day: today, rating: null })).json().feedback).toBeNull();
      expect(summary.history.filter((r: { score: number }) => r.score === 100)).toHaveLength(4);
      expect(
        (await post(0, { action: "rematch", day: today, enabled: true })).json().rematch.mine
      ).toBe(true);
      expect((await get(1)).json().rematch.theirs).toBe(true);
      expect(
        (await post(0, { action: "rematch", day: today, enabled: false })).json().rematch.mine
      ).toBe(false);
      expect((await get(1)).json().rematch.theirs).toBe(false);
      await post(0, { action: "rematch", day: today, enabled: true });
      const [dedup] = await db.$queryRaw<
        { n: number; due: boolean }[]
      >`SELECT count(*)::int AS n,bool_or(due IS NOT NULL) AS due FROM ot_news WHERE recipient=${accounts[1]} AND kind='duo_rematch' AND ref=${`${orbit}:${today}:0`}`;
      expect(dedup).toEqual({ n: 1, due: false });
      const rematch = await post(1, { action: "rematch", day: today, enabled: true });
      expect(rematch.statusCode, rematch.body).toBe(200);
      expect(rematch.json().round).toBe(1);
      expect((await get(0)).json().rematch.ready).toBe(true);
      expect((await get(0, today, 1)).json().result).toBeNull();
      const rematchBoard = (await get(0, today, 1)).json();
      const [fresh] = await db.$queryRaw<
        { seed: bigint; kind: DuoPuzzle["kind"] }[]
      >`SELECT seed,kind FROM duo_challenges WHERE id=${rematchBoard.id}`;
      const freshPicks = perfect(duoPuzzle(fresh!.kind, Number(fresh!.seed)));
      expect(
        (
          await post(0, {
            action: "submit",
            day: today,
            round: 1,
            input: freshPicks[rematchBoard.side]!,
          })
        ).json().result
      ).toBeNull();
      const completedRematch = (
        await post(1, {
          action: "submit",
          day: today,
          round: 1,
          input: freshPicks[1 - rematchBoard.side]!,
        })
      ).json();
      expect(completedRematch.result.score).toBe(100);
      expect(completedRematch.onTime).toBe(false);
      expect(completedRematch.dailyFinishes).toBe(1);
      expect((await post(1, { action: "rematch", day: today, enabled: true })).json().round).toBe(
        1
      );
      expect(
        (
          await db.$queryRaw<
            { n: number }[]
          >`SELECT count(*)::int n FROM duo_challenges WHERE orbit_id=${orbit} AND round=1`
        )[0]!.n
      ).toBe(1);
      await db.$executeRaw`UPDATE duo_challenges SET completed_at=now()-interval '49 hours' WHERE orbit_id=${orbit} AND day=${today - 1} AND round=0`;
      expect((await post(0, { action: "rematch", day: today - 1, enabled: true })).statusCode).toBe(
        409
      );
      await db.block.create({ data: { blocker_id: players[0]!, blocked_id: players[1]! } });
      expect((await get(0)).statusCode).toBe(404);
      expect((await get(1)).statusCode).toBe(404);
      expect(
        (await inbox(0))
          .json()
          .items.some((n: { url: string }) => n.url.includes(`/games/duo?orbit=${orbit}`))
      ).toBe(false);
    } finally {
      await db.$executeRaw`DELETE FROM ot_news WHERE recipient IN (${accounts[0]},${accounts[1]},${accounts[2]})`;
      await db.orbit.deleteMany({ where: { id: orbit } });
      await db.player.deleteMany({ where: { id: { in: players } } });
      await db.account.deleteMany({ where: { id: { in: accounts } } });
      await app.close();
    }
  },
  60000
);
