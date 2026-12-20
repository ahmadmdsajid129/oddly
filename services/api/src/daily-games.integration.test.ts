import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma as db } from "./db/client.js";
import { migratePairing } from "./db/pairing-migration.js";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";
import { ghostSolution, perceptionBoard } from "@oddly/shared/daily-games";

it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "verifies ghost runs and seals asynchronous perception with mutual sharing",
  async () => {
    const name = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(name)) throw Error("Expected isolation");
    await migratePairing(db, name);
    await migratePairing(db, name);
    const app = await buildServer({ logger: false, underPressure: false });
    const accounts = Array.from({ length: 3 }, randomUUID),
      players = Array.from({ length: 3 }, randomUUID),
      orbit = randomUUID();
    const cohort = Array.from({ length: 199 }, randomUUID);
    let archiveDay: number | undefined;
    const headers = await Promise.all(
      accounts.map(async (accountId) => ({
        authorization:
          "Bearer " +
          (await signAccessToken({ accountId, emailHash: accountId, displayName: "QA" })),
      }))
    );
    const go = (side: number, game: string, payload?: object, shared = true) =>
      app.inject({
        url: `/v1/games/${game}${shared ? `?orbit=${orbit}` : ""}`,
        headers: headers[side],
        method: payload ? "POST" : "GET",
        payload,
      });
    try {
      await db.account.createMany({
        data: accounts.map((id) => ({
          id,
          google_sub: id,
          email_hash: id,
          display_name: "Game QA",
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
          started_on: new Date(),
          status: "active",
        },
      });
      expect((await go(2, "ghost")).statusCode).toBe(404);
      for (const game of ["ghost", "perception"]) {
        for (const side of [0, 1])
          expect((await go(side, game, { action: "share", enabled: true })).statusCode).toBe(200);
      }
      const start = async (side: number, game: string) => {
        const res = await go(side, game, { action: "start" });
        expect(res.statusCode, res.body).toBe(200);
        const attempt = res.json();
        await db.$executeRaw`UPDATE daily_game_attempts SET started_at=now()-interval '35 seconds' WHERE id=${attempt.id}`;
        return attempt;
      };
      const g = await start(0, "ghost"),
        trace = ghostSolution(g.seed);
      expect((await go(1, "ghost", { action: "ghost", id: g.id, trace })).statusCode).toBe(409);
      expect((await go(0, "ghost", { action: "ghost", id: g.id, trace })).json().score).toBe(1800);
      expect((await go(0, "ghost", { action: "ghost", id: g.id, trace })).json().score).toBe(1800);
      expect((await go(1, "ghost")).json().partner.best_input).toEqual(trace);
      const inbox = await app.inject({ url: "/v1/inbox", headers: headers[1] });
      expect(
        inbox
          .json()
          .items.some((item: { url: string }) =>
            item.url.includes(`/games/ghost-twin?orbit=${orbit}`)
          )
      ).toBe(true);
      archiveDay = g.day - 42;
      await db.account.createMany({
        data: cohort.map((id) => ({
          id,
          google_sub: id,
          email_hash: id,
          display_name: "Cohort QA",
        })),
      });
      await db.$executeRaw`INSERT INTO daily_game_records(account_id,game,day,version,first_score,best_score,best_input) SELECT a.id,'ghost',${archiveDay},1,CASE WHEN a.ordinal<=100 THEN 100 ELSE 200 END,200,'[[0,500]]'::jsonb FROM unnest(${cohort}::text[]) WITH ORDINALITY AS a(id,ordinal)`;
      await db.$executeRaw`INSERT INTO daily_game_records(account_id,game,day,version,first_score,best_score,best_input) VALUES(${accounts[0]},'ghost',${archiveDay},1,150,150,'[[0,500]]'::jsonb)`;
      const settled = await app.inject({
        url: `/v1/games/ghost?day=${archiveDay}`,
        headers: headers[0],
      });
      expect(settled.json().rarity).toBe(50);
      const second = await start(1, "ghost");
      expect((await go(1, "ghost", { action: "ghost", id: second.id, trace })).json().score).toBe(
        1800
      );
      const p = await start(0, "perception"),
        board = perceptionBoard(p.seed, p.hard),
        answers = board.targets.map((values) => ({ values, ms: 4000 }));
      expect(
        (await go(0, "perception", { action: "perception", id: p.id, answers })).json().score
      ).toBe(100);
      expect((await go(1, "perception")).json().sync).toBeNull();
      const q = await start(1, "perception");
      expect(
        (await go(1, "perception", { action: "perception", id: q.id, answers })).json().score
      ).toBe(100);
      expect((await go(0, "perception")).json().sync.score).toBe(100);
      expect((await go(0, "perception", { action: "start" })).statusCode).toBe(409);
      expect((await go(1, "ghost", { action: "share", enabled: false })).statusCode).toBe(200);
      expect((await go(0, "ghost")).json().partner).toBeNull();
      await db.block.create({ data: { blocker_id: players[0]!, blocked_id: players[1]! } });
      expect((await go(1, "perception")).statusCode).toBe(404);
      expect((await go(0, "ghost", undefined, false)).json().mine.best_score).toBe(1800);
    } finally {
      if (archiveDay !== undefined)
        await db.$executeRaw`DELETE FROM daily_game_aggregates WHERE game='ghost' AND day=${archiveDay}`;
      await db.account.deleteMany({ where: { id: { in: cohort } } });
      await db.$executeRaw`DELETE FROM ot_news WHERE recipient IN (${accounts[0]},${accounts[1]},${accounts[2]})`;
      await db.orbit.deleteMany({ where: { id: orbit } });
      await db.player.deleteMany({ where: { id: { in: players } } });
      await db.account.deleteMany({ where: { id: { in: accounts } } });
      await app.close();
    }
  },
  60000
);
