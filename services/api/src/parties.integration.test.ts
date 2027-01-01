import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma as db } from "./db/client.js";
import { migratePairing } from "./db/pairing-migration.js";
import { signAccessToken } from "./auth/tokens.js";
import { buildServer } from "./server.js";
import { partyHourDay, runPartyHour } from "./services/party-hour.js";
import { partyHourGames } from "@oddly/shared/party";
import { todayDropDate } from "@oddly/shared";
import { depthDelivery, ENGINE_VERSION, GameRuntime, type EngineInput } from "@oddly/shared/engine";

it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "runs one verified race for eight approved players and keeps the ninth out", async () => {
    const database = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(database)) throw Error("Isolated database required");
    await migratePairing(db, database);
    const app = await buildServer({ logger: false, underPressure: false });
    const accounts = Array.from({ length: 9 }, randomUUID), players = accounts.map(() => randomUUID());
    const project = randomUUID(), revision = randomUUID();
    const document = { ...depthDelivery(), partyRace: true };
    const runtime = new GameRuntime(document);
    const trace = (["forward", "forward", "forward", "right", "right", "right", "right", "right", "right", "right"] as const)
      .map((kind, index) => ({ kind, tick: index + 1 }));
    for (const event of trace) runtime.step([event]);
    const ticks = runtime.frame().result!.tick, inputs: EngineInput[] = trace.filter((event) => event.tick <= ticks);
    try {
      await db.account.createMany({ data: accounts.map((id) => ({ id, email_hash: id, google_sub: id, display_name: "Race QA" })) });
      await db.player.createMany({ data: players.map((id, index) => ({ id, did: id, account_id: accounts[index]!, age_confirmed_at: new Date(), region: "IN", age_band: "18-24" })) });
      await db.$executeRaw`INSERT INTO engine_projects(id) VALUES(${project})`;
      await db.$executeRaw`INSERT INTO engine_revisions(id,project_id,action,document,proofs,engine_version,actor)
        VALUES(${revision},${project},'publish',${JSON.stringify(document)}::jsonb,'[]'::jsonb,${ENGINE_VERSION},'party-qa')`;
      await db.$executeRaw`UPDATE engine_projects SET head=${revision} WHERE id=${project}`;
      await db.$executeRaw`INSERT INTO engine_publications(project_id,day,revision_id,active) VALUES(${project},${todayDropDate()}::date,${revision},true)`;
      const auth = await Promise.all(accounts.map((accountId) => signAccessToken({ accountId, emailHash: accountId, displayName: "QA" })));
      const call = (user: number, path = "", payload?: object) => app.inject({
        url: "/v1/parties" + path, headers: { authorization: `Bearer ${auth[user]}` },
        remoteAddress: `127.5.0.${user + 1}`, ...(payload ? { method: "POST", payload } : {}),
      });
      const created = await call(0, "", { action: "create", kind: "friends" });
      expect(created.statusCode, created.body).toBe(200);
      const { id, token } = created.json(), room = "/" + id;
      expect((await call(0, room)).json().capacity).toBe(8);
      for (let user = 1; user < 8; user++) {
        expect((await call(user, "", { action: "join", token })).statusCode).toBe(200);
        expect((await call(0, room, { action: "approve", seat: user + 1 })).statusCode).toBe(200);
      }
      expect((await call(8, "", { action: "join", token })).statusCode).toBe(409);
      expect((await call(0, "/races")).json().games).toContainEqual({ id: project, name: document.name });
      const ready = await Promise.all(accounts.slice(0, 8).map((_, user) => call(user, room, { action: "ready", enabled: true })));
      expect(ready.every((response) => response.statusCode === 200)).toBe(true);
      const start = await call(0, room, { action: "start", game: "race", project });
      expect(start.statusCode, start.body).toBe(200);
      expect(start.json().current.players).toBe(8);
      expect((await call(0, room + "/race")).statusCode).toBe(409);
      expect((await call(8, room + "/race")).statusCode).toBe(404);
      await db.$executeRaw`UPDATE party_rounds SET opens_at=clock_timestamp()-interval '3 seconds' WHERE room_id=${id}`;
      expect((await call(7, room + "/race")).json().document).toEqual(document);
      const finish = { action: "finish-race", match: 1, round: 1, ticks, inputs };
      expect((await call(0, room, { ...finish, inputs: [] })).statusCode).toBe(400);
      const winner = await call(7, room, finish);
      expect(winner.json().current.finishers).toMatchObject([{ seat: 8, place: 1 }]);
      expect((await call(0, room, { action: "skip" })).statusCode).toBe(409);
      expect((await call(7, room, finish)).json().current.finishers).toEqual(winner.json().current.finishers);
      const others = await Promise.all(accounts.slice(0, 7).map((_, user) => call(user, room, finish)));
      expect(others.every((response) => response.statusCode === 200)).toBe(true);
      const final = (await call(4, room)).json();
      expect(final.phase).toBe("reveal");
      expect(final.current.result.scores).toHaveLength(8);
      expect(final.current.result.scores[0]).toMatchObject({ seat: 8, place: 1, points: 100 });
    } finally {
      await db.account.deleteMany({ where: { id: { in: accounts } } });
      await db.$executeRaw`DELETE FROM engine_publications WHERE project_id=${project}`;
      await db.$executeRaw`DELETE FROM engine_revisions WHERE project_id=${project}`;
      await db.$executeRaw`DELETE FROM engine_projects WHERE id=${project}`;
      await app.close();
    }
  }, 60000,
);

it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "runs a private four-account party through approval, seals, co-op, handoff, blocks and expiry",
  async () => {
    const database = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(database)) throw Error("Isolated database required");
    await migratePairing(db, database);
    await migratePairing(db, database);
    const app = await buildServer({ logger: false, underPressure: false });
    const accounts = Array.from({ length: 5 }, randomUUID),
      players = accounts.map(() => randomUUID()),
      orbits = [randomUUID(), randomUUID(), randomUUID()];
    try {
      await db.account.createMany({
        data: accounts.map((id) => ({
          id,
          email_hash: id,
          google_sub: id,
          display_name: "Party QA",
        })),
      });
      await db.player.createMany({
        data: players.map((id, i) => ({
          id,
          did: id,
          account_id: accounts[i]!,
          age_confirmed_at: new Date(),
          region: "IN",
          age_band: "18-24",
        })),
      });
      await db.orbit.createMany({
        data: orbits.map((id, i) => ({
          id,
          player_a_id: [players[0]!, players[i + 1]!].sort()[0]!,
          player_b_id: [players[0]!, players[i + 1]!].sort()[1]!,
          started_on: new Date(),
        })),
      });
      const auth = await Promise.all(
        accounts.map((accountId) =>
          signAccessToken({ accountId, emailHash: accountId, displayName: "QA" })
        )
      );
      const prefix = "/v1/parties";
      const request = (user: number, path = "", payload?: object) =>
        app.inject({
          url: prefix + path,
          headers: { authorization: `Bearer ${auth[user]}` },
          remoteAddress: `127.4.0.${user + 1}`,
          ...(payload ? { method: "POST", payload } : {}),
        });
      expect((await app.inject({ url: prefix })).statusCode).toBe(401);
      const create = await request(0, "", { action: "create", kind: "twins" });
      expect(create.statusCode, create.body).toBe(200);
      const { id, token } = create.json(),
        room = "/" + id;
      expect((await request(4, "", { action: "join", token })).statusCode).toBe(404);
      for (const user of [1, 2, 3]) {
        const join = await request(user, "", { action: "join", token });
        expect(join.statusCode, join.body).toBe(200);
        expect((await request(user, room)).json()).toMatchObject({ waiting: true });
        expect((await request(user, room, { action: "start", game: "cohesion" })).statusCode).toBe(
          403
        );
        expect((await request(0, room, { action: "approve", seat: user + 1 })).statusCode).toBe(
          200
        );
      }
      expect((await request(4, room)).statusCode).toBe(404);
      expect((await request(0, room)).json().members).toHaveLength(4);
      async function start(host: number, game: string) {
        await Promise.all(
          [0, 1, 2, 3].map(async (user) => {
            const ready = await request(user, room, { action: "ready", enabled: true });
            expect(ready.statusCode, ready.body).toBe(200);
          })
        );
        const opened = await request(host, room, { action: "start", game });
        expect(opened.statusCode, opened.body).toBe(200);
        await db.$executeRaw`UPDATE party_rounds SET opens_at=clock_timestamp()-interval '4 seconds'
          WHERE room_id=${id} AND match_no=1 AND round_no=${opened.json().current.round}`;
        return opened.json().current.round as number;
      }
      const first = await start(0, "cohesion");
      expect(
        (await request(0, room, { action: "answer", match: 1, round: first, choice: 5 })).statusCode
      ).toBe(400);
      const sealed = await request(0, room, {
        action: "answer",
        match: 1,
        round: first,
        choice: 0,
      });
      expect(sealed.json().current.result).toBeNull();
      expect(sealed.json().current).not.toHaveProperty("picks");
      expect(sealed.body).not.toContain(accounts[1]);
      expect((await request(1, room)).json().current.result).toBeNull();
      await Promise.all(
        [1, 2, 3].map((user) =>
          request(user, room, {
            action: "answer",
            match: 1,
            round: first,
            choice: user === 3 ? 1 : 0,
          })
        )
      );
      const revealed = (await request(2, room)).json();
      expect(revealed.phase).toBe("reveal");
      expect(revealed.current.result).toMatchObject({ shared: 50, played: 4, counts: [3, 1, 0] });
      expect(
        (await request(0, room, { action: "answer", match: 1, round: first, choice: 1 })).json()
          .current.result.shared
      ).toBe(50);
      await db.$executeRaw`UPDATE party_members SET seen_at=clock_timestamp()-interval '1 minute' WHERE room_id=${id} AND account_id=${accounts[0]}`;
      expect((await request(1, room)).json().host).toBe(true);
      expect((await request(0, room, { action: "next" })).statusCode).toBe(403);
      expect((await request(1, room, { action: "next" })).statusCode).toBe(200);
      const second = await start(1, "axis");
      const commands = ["right", "right", "down", "down", "right", "right", "down", "down"];
      for (const [index, move] of commands.entries()) {
        const user = move === "right" ? 1 : 2;
        await db.$executeRaw`UPDATE party_rounds SET opens_at=clock_timestamp()-(${4500 + index * 180}*interval '1 millisecond') WHERE room_id=${id} AND round_no=${second}`;
        const moved = await request(user, room, {
          action: "move",
          match: 1,
          round: second,
          id: randomUUID(),
          move,
        });
        expect(moved.statusCode, moved.body).toBe(200);
      }
      const coop = (await request(1, room)).json();
      expect(coop.phase).toBe("reveal");
      expect(coop.current.result.played).toBe(2);
      expect(coop.current.result.shared).toBeGreaterThanOrEqual(90);
      expect((await request(1, room, { action: "next" })).statusCode).toBe(200);
      for (const game of ["crowd", "odd", "prediction", "visual", "memory"]) {
        const n = await start(1, game);
        for (const user of [0, 1, 2, 3]) {
          const reply = await request(user, room, {
            action: "answer",
            match: 1,
            round: n,
            choice: user % 2,
            ...(game === "crowd"
              ? { distribution: [40, 60, 0] }
              : ["odd", "prediction"].includes(game)
                ? { guess: 1 }
                : {}),
          });
          expect(reply.statusCode, reply.body).toBe(200);
        }
        expect((await request(1, room)).json().phase).toBe("reveal");
        expect((await request(1, room, { action: "next" })).statusCode).toBe(200);
      }
      await start(1, "navigator");
      const navigator = (await request(3, room)).json().current.live;
      const pilot = (await request(0, room)).json().current.live;
      expect(navigator.walls.length).toBeGreaterThan(0);
      expect(pilot.walls).toEqual([]);
      expect((await request(1, room, { action: "skip" })).json().current.result).toBeNull();
      const final = await request(1, room, { action: "finish" });
      expect(final.json().scorecard.rounds).toBe(7);
      for (const user of [0, 1, 2])
        expect(
          (await request(user, room, { action: "share", enabled: true })).json().shareReady
        ).toBe(false);
      expect((await request(3, room, { action: "share", enabled: true })).json().shareReady).toBe(
        true
      );
      for (const user of [0, 1, 2, 3])
        await request(user, room, { action: "rematch", enabled: true });
      const rematch = (await request(1, room)).json();
      expect(rematch).toMatchObject({ match: 2, phase: "lobby", shareReady: false });

      await db.block.create({ data: { blocker_id: players[2]!, blocked_id: players[3]! } });
      const filtered = (await request(0, room)).json();
      expect(filtered.members.map((m: { seat: number }) => m.seat)).toEqual([1, 2, 3]);
      expect((await request(3, room)).statusCode).toBe(404);
      expect((await request(3, "", { action: "join", token })).statusCode).toBe(404);
      const other = await request(4, "", { action: "create", kind: "friends" });
      const invite = other.json();
      expect(other.statusCode, other.body).toBe(200);
      expect((await request(1, "", { action: "join", token: invite.token })).statusCode).toBe(200);
      const rotating = await request(4, "/" + invite.id, { action: "rotate" });
      expect(rotating.json().token).not.toBe(invite.token);
      expect((await request(2, "", { action: "join", token: invite.token })).statusCode).toBe(404);
      expect((await request(1, "/" + invite.id)).statusCode).toBe(404);
      await db.$executeRaw`UPDATE party_rooms SET expires_at=clock_timestamp()-interval '1 second' WHERE id=${id}`;
      expect((await request(0, room)).statusCode).toBe(404);

      expect((await request(0, "", { action: "reminder", enabled: true })).json().reminder).toBe(
        true
      );
      const hour = (await request(0)).json().hour as number;
      const reminderAt = new Date(Date.UTC(2026, 11, 30, hour - 6, 35));
      expect(partyHourDay(reminderAt, hour)).toBe("2026-12-30");
      expect(partyHourDay(new Date(+reminderAt + 20 * 60000), hour)).toBeNull();
      await runPartyHour(db, reminderAt);
      await runPartyHour(db, reminderAt);
      const [note] = await db.$queryRaw<
        { n: number }[]
      >`SELECT count(*)::int n FROM ot_news WHERE kind='party_hour' AND recipient=${accounts[0]}`;
      expect(note?.n).toBe(1);
      expect((await request(0, "", { action: "reminder", enabled: false })).json().reminder).toBe(
        false
      );
      const scheduled = await request(4, "", { action: "create", kind: "friends", edition: true });
      const liveDay = partyHourDay(new Date(), hour);
      if (!liveDay) expect(scheduled.statusCode).toBe(409);
      const edition = liveDay
        ? scheduled.json()
        : (await request(4, "", { action: "create", kind: "friends" })).json();
      const date = liveDay ?? "2026-12-30";
      if (!liveDay)
        await db.$executeRaw`UPDATE party_rooms SET edition_day=${date}::date WHERE id=${edition.id}`;
      const editionRoom = "/" + edition.id;
      expect((await request(1, "", { action: "join", token: edition.token })).statusCode).toBe(200);
      expect((await request(4, editionRoom, { action: "approve", seat: 2 })).statusCode).toBe(200);
      for (const user of [4, 1])
        expect(
          (await request(user, editionRoom, { action: "ready", enabled: true })).statusCode
        ).toBe(200);
      const day = Math.floor(Date.parse(date) / 86_400_000),
        games = partyHourGames(day);
      const editionRound = await request(4, editionRoom, { action: "start", game: "echo" });
      expect(editionRound.statusCode, editionRound.body).toBe(200);
      expect(editionRound.json()).toMatchObject({ edition: day, current: { game: games[0] } });
    } finally {
      await app.close();
      await db.$executeRaw`DELETE FROM party_rooms WHERE creator=ANY(${accounts}::text[])`;
      await db.block.deleteMany({ where: { blocker_id: { in: players } } });
      await db.orbit.deleteMany({ where: { id: { in: orbits } } });
      await db.player.deleteMany({ where: { id: { in: players } } });
      await db.account.deleteMany({ where: { id: { in: accounts } } });
    }
  },
  90000
);
