import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { getTwinDay, offsetDate } from "@oddly/shared";
import { paperStudioTemplate, perceptionMechanics, type PaperItem } from "@oddly/shared/engine";
import { prisma as db } from "./db/client.js";
import { migratePairing } from "./db/pairing-migration.js";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";

it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "pins ranked and private editions, seals live and asynchronous runs, and enforces consent and blocks",
  async () => {
    const database = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(database)) throw Error("Isolated database required");
    await migratePairing(db, database);
    await migratePairing(db, database);
    const original = process.env.ADMIN_OPS_SECRET;
    process.env.ADMIN_OPS_SECRET = "paper-competition-qa";
    const app = await buildServer({ logger: false, underPressure: false });
    expect((await app.inject({ url: "/v1/game-health" })).json()).toMatchObject({
      schemaReady: true,
      schemaRevision: 57,
    });
    const [owner, friend, other] = Array.from({ length: 3 }, randomUUID) as [
      string,
      string,
      string,
    ];
    const users = [owner, friend, other];
    const players = users.map(() => randomUUID());
    const day = getTwinDay(new Date());
    const projectIds: string[] = [];
    let orbit: string | undefined;
    try {
      await db.account.createMany({
        data: users.map((id) => ({ id, google_sub: id, email_hash: id, display_name: "Paper QA" })),
      });
      await db.player.createMany({
        data: users.map((id, i) => ({
          id: players[i]!,
          did: randomUUID(),
          account_id: id,
          region: "IN",
          age_band: "18-24",
          age_confirmed_at: new Date(),
        })),
      });
      const headers = await Promise.all(
        users.map(async (accountId) => ({
          authorization:
            "Bearer " +
            (await signAccessToken({ accountId, emailHash: accountId, displayName: "Paper QA" })),
        }))
      );
      const base = "/v1/paper";
      const call = (path: string, user: number, body?: object) =>
        app.inject({
          url: base + path,
          headers: headers[user],
          ...(body ? { method: "POST", payload: body } : {}),
        });
      const practice = await call("/start", 0, {kind:"perception",mode:"practice"});
      expect(practice.statusCode,practice.body).toBe(200);
      const [practiceRun] = await db.$queryRaw<{items:PaperItem[]}[]>`
        SELECT items FROM paper_runs WHERE id=${practice.json().id}`;
      const catalog = new Set(perceptionMechanics.map(mechanic=>mechanic.id));
      expect(practiceRun?.items).toHaveLength(5);
      expect(practiceRun?.items.every(item=>item.mechanic && catalog.has(item.mechanic))).toBe(true);
      const studio = "/v1/admin/studio/engine";
      const admin = {
        "x-admin-id": "paper-qa",
        "x-admin-role": "owner",
        "x-admin-secret": "paper-competition-qa",
      };
      const studioPost = (url: string, payload: object) =>
        app.inject({ url, method: "POST", headers: admin, payload });
      const document = paperStudioTemplate("sprint", 17);
      const scene = document.scenes[0]!;
      const correctTap = scene.rules.find(
        (r) => r.actions[0]?.kind === "finish" && r.actions[0].win
      )!;
      const winning = scene.objects.find((o) => o.id === correctTap.target)!;
      const made = await studioPost(studio, {
        document,
        proofs: [
          { role: 0, ticks: 1, inputs: [{ kind: "tap", tick: 1, x: winning.x, y: winning.y }] },
        ],
      });
      expect(made.statusCode, made.body).toBe(200);
      const { id: projectId, head } = made.json();
      projectIds.push(projectId);
      const approved = await studioPost(`${studio}/${projectId}`, {
        action: "approve",
        base: head,
      });
      expect(approved.statusCode, approved.body).toBe(200);
      const release = await studioPost(`${studio}/${projectId}`, {
        action: "publish",
        base: approved.json().head,
        day: offsetDate(day, 1),
      });
      expect(release.statusCode, release.body).toBe(200);
      // Move the vetted revision onto the test day without waiting for 7 AM.
      await db.$executeRaw`UPDATE engine_publications SET day=${day}::date WHERE project_id=${projectId}`;
      await db.$executeRaw`DELETE FROM paper_editions WHERE kind='sprint' AND day=${day}::date`;
      expect(
        (await app.inject({ url: `/v1/engine/games/${projectId}`, headers: headers[0] })).statusCode
      ).toBe(404);

      const [dailyA, dailyB] = await Promise.all([
        call("/start", 0, { kind: "sprint", mode: "daily" }),
        call("/start", 1, { kind: "sprint", mode: "daily" }),
      ]);
      expect(dailyA.statusCode, dailyA.body).toBe(200);
      expect(dailyB.statusCode, dailyB.body).toBe(200);
      expect(dailyA.json().question).toEqual(dailyB.json().question);
      expect(dailyA.json().question.correct).toBeUndefined();
      expect((await call("/start", 0, { kind: "sprint", mode: "daily" })).json().id).toBe(
        dailyA.json().id
      );
      expect((await call(`/runs/${dailyA.json().id}`, 1)).statusCode).toBe(404);
      expect((await call(`/runs/${dailyA.json().id}`, 0, { index: 2, option: 1 })).statusCode).toBe(
        409
      );

      const asyncRoom = await call("/rooms", 0, { kind: "sprint", mode: "async" });
      expect(asyncRoom.statusCode, asyncRoom.body).toBe(200);
      const { id, token } = asyncRoom.json();
      const roomPath = `/rooms/${id}`;
      const firstRun = (await call(roomPath, 0, { action: "start" })).json().mine.id;
      const items = (
        await db.$queryRaw<{ items: PaperItem[] }[]>`SELECT items FROM paper_rooms WHERE id=${id}`
      )[0]!.items;

      async function finish(run: string, user: number, wrong = false) {
        for (const [index, item] of items.entries()) {
          if (item.flash) {
            expect(
              (await call(`/runs/${run}`, user, { index, option: item.correct })).statusCode
            ).toBe(409);
            await db.$executeRaw`UPDATE paper_runs SET round_at=clock_timestamp()-interval '4 seconds' WHERE id=${run}`;
          }
          const option =
            wrong && index === 1 ? (item.correct + 1) % item.options.length : item.correct;
          const result = await call(`/runs/${run}`, user, { index, option });
          expect(result.statusCode, result.body).toBe(200);
          expect(result.body).not.toContain('"correct":');
          if (index === 4) expect(result.json().complete).toBe(true);
        }
      }

      await finish(firstRun, 0);
      expect((await call(roomPath, 0)).json().result).toBeNull();
      await db.block.create({ data: { blocker_id: players[0]!, blocked_id: players[2]! } });
      const [claim, blocked] = await Promise.all([
        call("/join", 1, { token }),
        call("/join", 2, { token }),
      ]);
      expect(claim.statusCode, claim.body).toBe(200);
      expect(blocked.statusCode).toBe(404);
      const secondRun = (await call(roomPath, 1, { action: "start" })).json().mine.id;
      expect(secondRun).toBeTruthy();
      await finish(secondRun, 1, true);
      const result = (await call(roomPath, 0)).json().result;
      expect(result.mine.score).toBe(5);
      expect(result.peer.score).toBe(4);
      expect(result.winner).toBe(0);
      const repeat = await call(`/runs/${secondRun}`, 1, { index: 0, option: 1 });
      expect(repeat.json().complete).toBe(true);
      expect((await call(roomPath, 0, { action: "share" })).json().shareReady).toBe(false);
      expect((await call(roomPath, 1, { action: "share" })).json().shareReady).toBe(true);
      expect((await call(roomPath, 1, { action: "share", enabled: false })).json().shareReady).toBe(
        false
      );
      expect((await call(roomPath, 0, { action: "rematch" })).json().rematch).toBeNull();
      expect((await call(roomPath, 1, { action: "rematch" })).json().rematch).toBeTruthy();
      expect((await call(roomPath, 0, { action: "connect" })).json().friendOrbit).toBeNull();
      const connection = await call(roomPath, 1, { action: "connect" });
      expect(connection.statusCode, connection.body).toBe(200);
      orbit = connection.json().friendOrbit;
      expect(orbit).toBeTruthy();

      const live = await call("/rooms", 0, { kind: "sprint", mode: "live", orbit });
      expect(live.statusCode, live.body).toBe(200);
      const liveId = live.json().id;
      const livePath = `/rooms/${liveId}`;
      expect((await call(livePath, 0, { action: "start" })).json().mine).toBeNull();
      const ready = (await call(livePath, 1, { action: "start" })).json();
      const mine = (await call(livePath, 0)).json().mine;
      expect(ready.mine.starts).toBe(mine.starts);
      expect(mine.question).toBeNull();
      expect((await call(`/runs/${mine.id}`, 0, { index: 0, option: 0 })).statusCode).toBe(409);
      await db.$executeRaw`UPDATE paper_runs SET round_at=clock_timestamp()-interval '45 seconds' WHERE id=${mine.id}`;
      const timeout = await call(`/runs/${mine.id}`, 0, { index: 0, option: 0 });
      expect(timeout.json().index).toBe(1);
      const [sealed] = await db.$queryRaw<
        { answers: unknown[]; elapsed: number }[]
      >`SELECT answers,elapsed FROM paper_runs WHERE id=${mine.id}`;
      expect(sealed).toEqual({ answers: [null], elapsed: 30000 });
      const [liveEdition] = await db.$queryRaw<
        { items: PaperItem[] }[]
      >`SELECT items FROM paper_rooms WHERE id=${liveId}`;
      const liveItems = liveEdition!.items;
      for (const [user, attempt] of [mine.id, ready.mine.id].entries()) {
        for (let index = user === 0 ? 1 : 0; index < liveItems.length; index++) {
          await db.$executeRaw`UPDATE paper_runs SET round_at=clock_timestamp()-interval '4 seconds' WHERE id=${attempt}`;
          const answer = await call(`/runs/${attempt}`, user, {
            index,
            option: liveItems[index]!.correct,
          });
          expect(answer.statusCode, answer.body).toBe(200);
        }
      }
      expect((await call(livePath, 1)).json().result.winner).toBe(0);
      const alert = await db.$queryRaw<
        { kind: string }[]
      >`SELECT kind FROM ot_news WHERE ref=${`${liveId}:sprint`} AND recipient=${owner}`;
      expect(alert.some((note) => note.kind === "paper_result")).toBe(true);
      const prediction = await call("/rooms", 0, { kind: "sprint", mode: "predict", orbit });
      expect(prediction.statusCode, prediction.body).toBe(200);
      const predictionId = prediction.json().id,
        predictionPath = `/rooms/${predictionId}`;
      const [predictionEdition] = await db.$queryRaw<
        { items: PaperItem[] }[]
      >`SELECT items FROM paper_rooms WHERE id=${predictionId}`;
      const correct = predictionEdition!.items.map((item) => item.correct);
      for (const user of [0, 1]) {
        const attempt = (await call(predictionPath, user, { action: "start" })).json().mine.id;
        for (const [index, option] of correct.entries()) {
          await db.$executeRaw`UPDATE paper_runs SET round_at=clock_timestamp()-interval '4 seconds' WHERE id=${attempt}`;
          expect((await call(`/runs/${attempt}`, user, { index, option })).statusCode).toBe(200);
        }
      }
      const firstVote = await call(predictionPath + "/predict", 0, { guesses: correct });
      expect(firstVote.statusCode, firstVote.body).toBe(200);
      expect(firstVote.json().result).toBeNull();
      const secondVote = await call(predictionPath + "/predict", 1, { guesses: correct });
      expect(secondVote.statusCode, secondVote.body).toBe(200);
      expect(secondVote.json().result).toMatchObject({
        mine: { score: 5, elapsed: null },
        peer: { score: 5, elapsed: null },
        winner: null,
      });
      expect((await call("/compare", 0, { orbit, day, enabled: true })).json()).toEqual({
        mine: true,
        result: null,
      });
      await db.block.create({ data: { blocker_id: players[1]!, blocked_id: players[0]! } });
      expect((await call(livePath, 0)).statusCode).toBe(404);
      expect((await call(roomPath, 0)).statusCode).toBe(404);
      expect((await call("/compare", 0, { orbit, day })).statusCode).toBe(404);
    } finally {
      await app.close();
      await db.block.deleteMany({ where: { blocker_id: { in: players } } });
      await db.$executeRaw`DELETE FROM paper_editions WHERE kind='sprint' AND day=${day}::date`;
      if (orbit) await db.orbit.deleteMany({ where: { id: orbit } });
      for (const id of projectIds) {
        await db.$executeRaw`DELETE FROM engine_publications WHERE project_id=${id}`;
        await db.$executeRaw`DELETE FROM engine_revisions WHERE project_id=${id}`;
        await db.$executeRaw`DELETE FROM engine_projects WHERE id=${id}`;
      }
      await db.player.deleteMany({ where: { id: { in: players } } });
      await db.account.deleteMany({ where: { id: { in: users } } });
      if (original === undefined) delete process.env.ADMIN_OPS_SECRET;
      else process.env.ADMIN_OPS_SECRET = original;
    }
  },
  60_000
);

it.skipIf(!process.env.PAPER_LOAD || !process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "pins a Perception edition for 200 starts and synchronizes 100 live rooms",
  async () => {
    const name = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(name)) throw Error("Isolated database required");
    await migratePairing(db, name);
    const app = await buildServer({ logger: false, underPressure: false });
    const ids = Array.from({ length: 200 }, randomUUID);
    const playerIds = ids.map(() => randomUUID());
    const pairs = Array.from({ length: 100 }, (_, i) => ({
      id: randomUUID(),
      player_a_id: playerIds[i * 2]!,
      player_b_id: playerIds[i * 2 + 1]!,
      started_on: new Date(getTwinDay(new Date())),
    }));
    try {
      await db.account.createMany({
        data: ids.map((id) => ({ id, google_sub: id, email_hash: id, display_name: "Load QA" })),
      });
      await db.player.createMany({
        data: ids.map((id, i) => ({
          id: playerIds[i]!,
          did: id,
          account_id: id,
          age_confirmed_at: new Date(),
          region: "IN",
          age_band: "18-24",
        })),
      });
      const tokens = await Promise.all(
        ids.map((accountId) =>
          signAccessToken({ accountId, emailHash: accountId, displayName: "Load QA" })
        )
      );
      const before = process.memoryUsage().heapUsed;
      const replies = await Promise.all(
        tokens.map(async (jwt, i) => {
          const started = performance.now();
          const response = await app.inject({
            method: "POST",
            url: "/v1/paper/start",
            remoteAddress: `127.1.0.${i + 1}`,
            headers: { authorization: `Bearer ${jwt}` },
            payload: { kind: "perception", mode: "daily" },
          });
          return { response, ms: performance.now() - started };
        })
      );
      const times = replies.map((r) => r.ms).sort((a, b) => a - b);
      expect(replies.map((r) => r.response.statusCode).filter((code) => code !== 200)).toEqual([]);
      expect(new Set(replies.map((r) => r.response.json().id)).size).toBe(200);
      const [pinned] = await db.$queryRaw<
        { n: number }[]
      >`SELECT count(*)::int n FROM paper_editions WHERE kind='perception' AND day=${getTwinDay(new Date())}::date`;
      expect(pinned?.n).toBe(1);
      console.info(
        `Phase 4 daily starts: p50=${Math.round(times[99]!)}ms p95=${Math.round(times[189]!)}ms sampled heap delta=${Math.round((process.memoryUsage().heapUsed - before) / 1048576)}MiB`
      );
      await db.orbit.createMany({ data: pairs });
      const rooms = await Promise.all(
        pairs.map(async (pair, i) => {
          const response = await app.inject({
            method: "POST",
            url: "/v1/paper/rooms",
            remoteAddress: `127.1.0.${i * 2 + 1}`,
            headers: { authorization: `Bearer ${tokens[i * 2]}` },
            payload: { kind: "sprint", mode: "live", orbit: pair.id },
          });
          expect(response.statusCode, response.body).toBe(200);
          return response.json().id as string;
        })
      );
      const liveBefore = process.memoryUsage().heapUsed;
      const readyTimes = await Promise.all(
        tokens.map(async (jwt, i) => {
          const start = performance.now();
          const response = await app.inject({
            method: "POST",
            url: `/v1/paper/rooms/${rooms[Math.floor(i / 2)]}`,
            remoteAddress: `127.1.0.${i + 1}`,
            headers: { authorization: `Bearer ${jwt}` },
            payload: { action: "start" },
          });
          expect(response.statusCode, response.body).toBe(200);
          return performance.now() - start;
        })
      );
      readyTimes.sort((a, b) => a - b);
      const synchronized = await db.$queryRaw<{ room_id: string }[]>`
        SELECT room_id FROM paper_runs WHERE room_id=ANY(${rooms}::text[])
        GROUP BY room_id HAVING count(*)=2 AND count(DISTINCT round_at)=1`;
      expect(synchronized).toHaveLength(100);
      console.info(
        `Phase 4 live readiness: p50=${Math.round(readyTimes[99]!)}ms p95=${Math.round(readyTimes[189]!)}ms sampled heap delta=${Math.round((process.memoryUsage().heapUsed - liveBefore) / 1048576)}MiB`
      );
    } finally {
      await app.close();
      await db.orbit.deleteMany({ where: { id: { in: pairs.map((pair) => pair.id) } } });
      await db.player.deleteMany({ where: { account_id: { in: ids } } });
      await db.account.deleteMany({ where: { id: { in: ids } } });
    }
  },
  120_000
);
