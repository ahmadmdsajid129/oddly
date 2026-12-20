import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { ticketDay } from "@oddly/shared";
import {
  defaultLevel,
  solveAuthoredGhost,
  perceptionBoard,
  type DailyLevel,
  type GhostLevel,
  type PerceptionLevel,
} from "@oddly/shared/daily-games";
import { prisma as db } from "./db/client.js";
import { migratePairing } from "./db/pairing-migration.js";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";
it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "authorizes and versions no-code levels; actual players get and score the published content",
  async () => {
    const dbName = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(dbName)) throw Error("Expected isolated QA database");
    await migratePairing(db, dbName);
    await migratePairing(db, dbName);
    const previous = process.env.ADMIN_OPS_SECRET;
    process.env.ADMIN_OPS_SECRET = "studio-level-test";
    const app = await buildServer({ logger: false, underPressure: false });
    const actor = randomUUID(),
      account = randomUUID(),
      player = randomUUID(),
      today = ticketDay(Date.now()),
      day = today + 343;
    const headers = {
      "x-admin-secret": "studio-level-test",
      "x-admin-role": "owner",
      "x-admin-id": actor,
    };
    const auth = {
      authorization:
        "Bearer " +
        (await signAccessToken({ accountId: account, emailHash: account, displayName: "Game QA" })),
    };
    const url = "/v1/admin/studio/daily";
    const go = (level: DailyLevel, action: string, base = "", date = day) =>
      app.inject({
        url,
        method: "POST",
        headers,
        payload: { game: level.game, day: date, base, action, level },
      });
    const get = (game: string, date = day) =>
      app.inject({ url: `${url}?game=${game}&day=${date}`, headers });
    const play = (game: string, payload?: object) =>
      app.inject({
        url: `/v1/games/${game}`,
        method: payload ? "POST" : "GET",
        headers: auth,
        payload,
      });
    try {
      expect((await app.inject({ url })).statusCode).toBe(403);
      expect(
        (await app.inject({ url, headers: { ...headers, "x-admin-role": "analyst" } })).statusCode
      ).toBe(403);
      const ghost: GhostLevel = {
        ...(defaultLevel("ghost", 12) as GhostLevel),
        title: "Hand-built course",
        gates: [
          { tick: 90, centre: 260, half: 110, duration: 10, drift: 2 },
          { tick: 420, centre: 740, half: 110, duration: 12, drift: -2 },
        ],
      };
      const perception: PerceptionLevel = {
        ...(defaultLevel("perception", 23) as PerceptionLevel),
        title: "Hand-built five",
        left: 80,
        mass: 2,
        counter: 4,
        echo: [0, 1, 2],
        echoMs: 450,
        thread: [
          [20, 20],
          [100, 20],
          [100, 100],
        ],
        shadow: { x: 160, y: 90, dx: 55, dy: 15 },
      };
      expect((await go(ghost, "draft", "", today)).statusCode).toBe(409);
      for (const level of [ghost, perception]) {
        expect((await get(level.game)).json().history).toEqual([]);
        expect((await go(level, "publish")).statusCode).toBe(409);
        const broken =
          level.game === "ghost"
            ? { ...level, gates: [{ tick: 25, centre: 70, half: 45, duration: 4, drift: 0 }] }
            : { ...level, mass: 6, counter: 1 };
        expect((await go(broken, "validate")).json().errors.length).toBeGreaterThan(0);
        expect((await go(broken, "draft")).statusCode).toBe(200);
        let base = (await get(level.game)).json().history[0].id;
        expect((await go(broken, "approve", base)).statusCode).toBe(400);
        const draft = await go(level, "draft", base);
        expect(draft.statusCode, draft.body).toBe(200);
        base = (await get(level.game)).json().history[0].id;
        expect((await go(level, "draft", "stale")).statusCode).toBe(409);
        expect(
          (await go({ ...level, title: "Changed after save" }, "approve", base)).statusCode
        ).toBe(409);
        expect((await go(level, "approve", base)).statusCode).toBe(200);
        base = (await get(level.game)).json().history[0].id;
        expect((await go(level, "publish", base)).statusCode).toBe(200);
        let published = (await get(level.game)).json().published;
        expect(published.level).toEqual(level);
        const changed = { ...level, title: "Second published revision" };
        expect((await go(changed, "draft", published.id)).statusCode).toBe(200);
        base = (await get(level.game)).json().history[0].id;
        expect((await go(changed, "approve", base)).statusCode).toBe(200);
        base = (await get(level.game)).json().history[0].id;
        expect((await go(changed, "publish", base)).statusCode).toBe(200);
        base = (await get(level.game)).json().history[0].id;
        expect((await go(level, "rollback", base)).statusCode).toBe(200);
        published = (await get(level.game)).json().published;
        expect(published.level).toEqual(level);
        // Isolated fixture simulates the next daily boundary; public writes can never do this.
        expect(
          (
            await db.$queryRaw<
              { id: string }[]
            >`SELECT id::text FROM daily_game_levels WHERE day=${today} AND game=${level.game} AND action IN ('publish','rollback')`
          ).length
        ).toBe(0);
        await db.$executeRaw`UPDATE daily_game_levels SET day=${today} WHERE id=${BigInt(published.id)} AND actor=${actor}`;
      }
      await db.account.create({
        data: { id: account, google_sub: account, email_hash: account, display_name: "Game QA" },
      });
      await db.player.create({
        data: {
          id: player,
          did: player,
          account_id: account,
          age_confirmed_at: new Date(),
          region: "IN",
          age_band: "18-24",
        },
      });
      for (const level of [ghost, perception]) {
        const view = (await play(level.game)).json();
        expect(view.level).toEqual(level);
        const start = (await play(level.game, { action: "start" })).json();
        expect(start.level).toEqual(level);
        expect(start.levelId).toBe(view.levelId);
        await db.$executeRaw`UPDATE daily_game_attempts SET started_at=now()-interval '40 seconds' WHERE id=${start.id}`;
        const input =
          level.game === "ghost"
            ? { action: "ghost", id: start.id, trace: solveAuthoredGhost(level).trace }
            : {
                action: "perception",
                id: start.id,
                answers: perceptionBoard(start.seed, level.hard, level).targets.map((values) => ({
                  values,
                  ms: 4000,
                })),
              };
        const result = await play(level.game, input);
        expect(result.statusCode, result.body).toBe(200);
        expect(result.json().score).toBe(level.game === "ghost" ? 1800 : 100);
        const [row] = await db.$queryRaw<
          { level_id: string }[]
        >`SELECT level_id::text FROM daily_game_records WHERE account_id=${account} AND game=${level.game}`;
        expect(row?.level_id).toBe(view.levelId);
      }
    } finally {
      await db.player.deleteMany({ where: { id: player } });
      await db.account.deleteMany({ where: { id: account } });
      await db.$executeRaw`DELETE FROM daily_game_levels WHERE actor=${actor}`;
      await app.close();
      if (previous === undefined) delete process.env.ADMIN_OPS_SECRET;
      else process.env.ADMIN_OPS_SECRET = previous;
    }
  },
  60000
);
