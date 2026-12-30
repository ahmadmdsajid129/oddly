import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { dropOpensAt, getTwinDay, offsetDate } from "@oddly/shared";
import { signAccessToken } from "./auth/tokens.js";
import { prisma } from "./db/client.js";
import { migratePairing } from "./db/pairing-migration.js";
import { buildServer } from "./server.js";
import { competitionWindows, settleGameSeasons } from "./services/game-seasons.js";

it("aligns four-week seasons and weekly rankings to the Drop boundary", () => {
  expect(competitionWindows("2027-01-25")).toEqual({
    daily: { from: "2027-01-24", until: "2027-01-25" },
    weekly: { from: "2027-01-25", until: "2027-01-25" },
    season: { from: "2027-01-25", until: "2027-01-25", ends: "2027-02-22" },
  });
});

it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "ranks only opted-in official scores, respects privacy and grants private season stamps once",
  async () => {
    const database = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(database)) throw Error("Isolated database required");
    await migratePairing(prisma, database);
    await migratePairing(prisma, database);
    const app = await buildServer({ logger: false, underPressure: false });
    const users = Array.from({ length: 22 }, () => ({
      account: randomUUID(),
      player: randomUUID(),
    }));
    const ids = users.map((u) => u.account);
    const orbit = randomUUID();
    const today = getTwinDay(new Date());
    const day = offsetDate(today, -1);
    const season = competitionWindows(today).season;
    const start = dropOpensAt(day);
    const finish = new Date(+start + 30000);
    const url = "/v1/game-rankings?game=perception&period=daily";
    try {
      expect((await app.inject({ url })).statusCode).toBe(401);
      await prisma.account.createMany({
        data: ids.map((id) => ({
          id,
          email_hash: id,
          google_sub: id,
          display_name: "Never expose this",
        })),
      });
      await prisma.player.createMany({
        data: users.map((u, i) => ({
          id: u.player,
          did: u.player,
          account_id: u.account,
          age_confirmed_at: start,
          region: "IN",
          age_band: "18-24",
          is_synthetic: i === 21,
        })),
      });
      const access = await signAccessToken({
        accountId: ids[0]!,
        emailHash: ids[0]!,
        displayName: "QA",
      });
      const headers = { authorization: `Bearer ${access}` };
      const get = () => app.inject({ url, headers });
      const opt = (enabled: boolean) =>
        app.inject({ method: "POST", url: "/v1/game-rankings", headers, payload: { enabled } });
      expect((await opt(true)).json().optedIn).toBe(true);
      await prisma.$executeRaw`DELETE FROM game_ranking_opt_ins WHERE account_id=${ids[0]!}`;
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i]!;
        if (i !== 20)
          await prisma.$executeRaw`
          INSERT INTO game_ranking_opt_ins(account_id,alias_seed,enabled_at)
          VALUES(${id},${randomUUID()},${start})`;
        await prisma.$executeRaw`
          INSERT INTO paper_runs(id,account_id,kind,day,round_at,finish_by,score,finished_at)
          VALUES(${randomUUID()},${id},'perception',${day}::date,${start},${dropOpensAt(today)},${i < 2 ? 100 : 50},${finish})`;
      }
      const visible = await get();
      expect(visible.statusCode, visible.body).toBe(200);
      expect(visible.json()).toMatchObject({
        available: true,
        population: 20,
        own: { place: 1, points: 100 },
      });
      expect(
        visible
          .json()
          .entries.slice(0, 3)
          .map((r: { place: number }) => r.place)
      ).toEqual([1, 1, 3]);
      expect(visible.body).not.toContain(ids[0]);
      expect(visible.body).not.toContain("Never expose this");
      await prisma.orbit.create({
        data: {
          id: orbit,
          player_a_id: users[0]!.player,
          player_b_id: users[20]!.player,
          started_on: start,
          status: "active",
        },
      });
      const duoDay = Math.floor(Date.parse(day) / 86_400_000);
      await prisma.$executeRaw`
        INSERT INTO duo_challenges(id,orbit_id,day,round,version,kind,seed,account_a,account_b,result,completed_at,on_time)
        VALUES(${randomUUID()},${orbit},${duoDay},0,1,'words',12,${ids[0]!},${ids[20]!},'{"score":80}'::jsonb,${finish},true),
          (${randomUUID()},${orbit},${duoDay},1,1,'words',13,${ids[0]!},${ids[20]!},'{"score":100}'::jsonb,${finish},true)`;
      const duo = () => app.inject({ url: "/v1/game-rankings?game=duo&period=daily", headers });
      expect((await duo()).json().own).toBeNull();
      await prisma.$executeRaw`INSERT INTO game_ranking_opt_ins(account_id,alias_seed,enabled_at) VALUES(${ids[20]!},${randomUUID()},${start})`;
      expect((await duo()).json()).toMatchObject({
        available: false,
        own: { place: null, points: 80, attempts: 1 },
      });
      await prisma.$executeRaw`DELETE FROM game_ranking_opt_ins WHERE account_id=${ids[20]!}`;
      await prisma.block.create({
        data: { blocker_id: users[1]!.player, blocked_id: users[0]!.player },
      });
      const hidden = await get();
      expect(hidden.json()).toMatchObject({
        available: false,
        population: null,
        entries: [],
        own: { place: null, points: 100 },
      });
      expect((await opt(false)).json()).toEqual({ optedIn: false });
      expect((await get()).json().own).toBeNull();
      expect((await opt(true)).json().optedIn).toBe(true);
      expect((await get()).json().own).toBeNull();

      const winner = ids[2]!;
      await prisma.$executeRaw`UPDATE game_ranking_opt_ins SET enabled_at=${dropOpensAt(season.from)} WHERE account_id=${winner}`;
      for (const delta of [0, 2, 4, 14, 16, 18, 20]) {
        const stampDay = offsetDate(season.from, delta),
          opens = dropOpensAt(stampDay);
        await prisma.$executeRaw`
          INSERT INTO paper_runs(id,account_id,kind,day,round_at,finish_by,score,finished_at)
          VALUES(${randomUUID()},${winner},'sprint',${stampDay}::date,${opens},
            ${dropOpensAt(offsetDate(stampDay, 1))},${delta < 14 ? 2 : 4},${new Date(+opens + 30000)})`;
      }
      const settling = dropOpensAt(season.ends);
      await settleGameSeasons(prisma, settling);
      await settleGameSeasons(prisma, settling);
      const stamps = await prisma.$queryRaw<{ stamp: string }[]>`
        SELECT stamp FROM game_season_stamps WHERE account_id=${winner} ORDER BY stamp`;
      expect(stamps.map((row) => row.stamp)).toEqual(["personal_progress", "season_regular"]);
    } finally {
      await app.close();
      await prisma.block.deleteMany({ where: { blocker_id: { in: users.map((u) => u.player) } } });
      await prisma.orbit.deleteMany({ where: { id: orbit } });
      await prisma.player.deleteMany({ where: { id: { in: users.map((u) => u.player) } } });
      await prisma.account.deleteMany({ where: { id: { in: ids } } });
      await prisma.$executeRaw`DELETE FROM game_season_closures WHERE season_start=${season.from}::date`;
    }
  },
  90000
);
