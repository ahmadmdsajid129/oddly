import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { getTwinDay, offsetDate } from "@oddly/shared";
import {
  delayedMirror,
  mirrorProof,
  visualChoice,
  choiceProof,
  splitControl,
  splitProof,
  workshopCollection,
  workshopProofs,
  TICK_MS,
  type EngineProject,
  type EngineProof,
} from "@oddly/shared/engine";
import { studioGames } from "@oddly/shared/studio-games";
import { prisma as db } from "./db/client.js";
import { migratePairing } from "./db/pairing-migration.js";
import { publishWorkshopCollection } from "./db/workshop-collection.js";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";

it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "authors, validates, publishes, server-replays and seals a two-Twin game with access controls",
  async () => {
    const name = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(name)) throw Error("Isolated database required");
    await migratePairing(db, name);
    await migratePairing(db, name);
    const old = process.env.ADMIN_OPS_SECRET;
    process.env.ADMIN_OPS_SECRET = "engine-qa-secret";
    const app = await buildServer({ logger: false, underPressure: false });
    await app.ready();
    const admin = {
      "x-admin-id": "engine-qa",
      "x-admin-role": "owner",
      "x-admin-secret": "engine-qa-secret",
    };
    const accounts = Array.from({ length: 3 }, randomUUID),
      players = Array.from({ length: 3 }, randomUUID).sort(),
      orbit = randomUUID(),
      projects: string[] = [];
    const headers = await Promise.all(
      accounts.map(async (accountId) => ({
        authorization:
          "Bearer " +
          (await signAccessToken({ accountId, emailHash: accountId, displayName: "Engine QA" })),
      }))
    );
    const call = (url: string, header: Record<string, string> = admin, body?: object) =>
      app.inject({ url, headers: header, ...(body ? { method: "POST", payload: body } : {}) });
    const studio = "/v1/admin/studio/engine",
      day = getTwinDay(new Date());
    async function publish(document: EngineProject, proofs: EngineProof[]) {
      const made = await call(studio, admin, { document, proofs });
      expect(made.statusCode).toBe(200);
      const { id, head } = made.json();
      projects.push(id);
      expect(
        (await call(`${studio}/${id}`, admin, { action: "publish", base: head, day })).statusCode
      ).toBe(409);
      const approved = await call(`${studio}/${id}`, admin, { action: "approve", base: head });
      expect(approved.statusCode).toBe(200);
      const released = await call(`${studio}/${id}`, admin, {
        action: "publish",
        base: approved.json().head,
        day,
      });
      expect(released.statusCode).toBe(200);
      return { id, revision: released.json().head };
    }
    try {
      const invalidMedia = visualChoice();
      invalidMedia.assets.push({ kind: "audio", id: "clip", name: "Bad WAV", data: "data:audio/wav;base64,bm90LXdhdg==" });
      const mediaPayload = { document: invalidMedia, proofs: [] };
      expect((await call(studio + "/validate", admin, mediaPayload)).json().errors).toContain("Invalid or oversized media asset.");
      expect((await call(studio, admin, mediaPayload)).statusCode).toBe(400);
      await db.account.createMany({
        data: accounts.map((id) => ({
          id,
          google_sub: id,
          email_hash: id,
          display_name: "Engine QA",
        })),
      });
      await db.player.createMany({
        data: players.map((id, i) => ({
          id,
          did: randomUUID(),
          account_id: accounts[i],
          region: "IN",
          age_band: "18-24",
          age_confirmed_at: new Date(),
        })),
      });
      const lane = await db.lane.upsert({
        where: { slug: "everyday" }, update: {},
        create: { slug: "everyday", name_key: "everyday", description_key: "test", accent_token: "mint", icon_key: "everyday" },
      });
      await db.orbit.create({
        data: {
          id: orbit,
          player_a_id: players[0]!,
          player_b_id: players[1]!,
          lane_id: lane!.id,
          status: "active",
          started_on: new Date(),
          chat_state: "closed",
        },
      });
      expect((await call(studio, {})).statusCode).toBe(403);
      const invalid = await call(studio + "/validate", admin, {
        document: delayedMirror(),
        proofs: [],
      });
      expect(invalid.json().errors.length).toBeGreaterThan(0);
      const solo = await publish(delayedMirror(), [mirrorProof]);
      const listing = (await call("/v1/engine/games", {})).json();
      expect(listing.games.some((g: any) => g.id === solo.id)).toBe(true);
      const view = await call(`/v1/engine/games/${solo.id}`, {});
      expect(view.json().proofs).toBeUndefined();
      expect(view.json().revision).toBe(solo.revision);
      expect(
        (await call(`/v1/engine/games/${solo.id}/start`, {}, { requestId: randomUUID() }))
          .statusCode
      ).toBe(401);
      const key = randomUUID(),
        start = `/v1/engine/games/${solo.id}/start`;
      const started = await call(start, headers[0]!, { requestId: key });
      expect(started.statusCode).toBe(200);
      const attempt = started.json();
      expect((await call(start, headers[0]!, { requestId: key })).json().id).toBe(attempt.id);
      expect((await call(`/v1/engine/attempts/${attempt.id}`, headers[2]!)).statusCode).toBe(404);
      const finish = `/v1/engine/attempts/${attempt.id}/finish`;
      expect(
        (await call(finish, headers[0]!, { ticks: 1, inputs: [], score: 100 })).statusCode
      ).toBe(400);
      expect((await call(finish, headers[0]!, { ticks: 5, inputs: [] })).statusCode).toBe(400);
      const result = await call(finish, headers[0]!, {
        ticks: mirrorProof.ticks,
        inputs: mirrorProof.inputs,
      });
      expect(result.statusCode).toBe(200);
      expect(result.json().result).toMatchObject({ win: true, score: 95, outcome: 2 });
      expect((await call(finish, headers[0]!, { ticks: 1, inputs: [] })).json().result).toEqual(
        result.json().result
      );
      const rollback = await call(`${studio}/${solo.id}`, admin, {
        action: "rollback",
        base: solo.revision,
        revision: solo.revision,
        day: offsetDate(day, 1),
        note: "Restore original",
      });
      expect(rollback.statusCode).toBe(200);
      expect((await call(`/v1/engine/games/${solo.id}`, {})).json().revision).toBe(solo.revision);
      const ranked = await publish({ ...visualChoice(), ranked: true }, [choiceProof]);
      const rankedStart = "/v1/engine/games/" + ranked.id + "/start";
      const official = await call(rankedStart, headers[0]!, { requestId: randomUUID() });
      expect(official.statusCode, official.body).toBe(200);
      const officialId = official.json().id;
      expect((await call(rankedStart, headers[0]!, { requestId: randomUUID() })).json().id).toBe(
        officialId
      );
      const rival = (await call(rankedStart, headers[1]!, { requestId: randomUUID() })).json();
      for (const [i, id] of [officialId, rival.id].entries()) {
        const sealed = await call("/v1/engine/attempts/" + id + "/finish", headers[i]!, {
          ticks: 1,
          inputs: choiceProof.inputs,
        });
        expect(sealed.statusCode, sealed.body).toBe(200);
      }
      const rankUrl = "/v1/engine/attempts/" + officialId + "/rank";
      expect((await call(rankUrl, headers[0]!)).json()).toMatchObject({
        score: 100,
        place: 1,
        finishers: 2,
        settled: false,
      });
      expect((await call(rankUrl, headers[1]!)).statusCode).toBe(404);
      const duo = await publish({ ...visualChoice(), mode: "duo" }, [
        choiceProof,
        { ...choiceProof, role: 1 },
      ]);
      const duoStart = `/v1/engine/games/${duo.id}/start`;
      expect(
        (await call(duoStart, headers[2]!, { requestId: randomUUID(), orbit })).statusCode
      ).toBe(404);
      const a = (await call(duoStart, headers[0]!, { requestId: randomUUID(), orbit })).json(),
        b = (await call(duoStart, headers[1]!, { requestId: randomUUID(), orbit })).json();
      expect([a.role, b.role]).toEqual([0, 1]);
      expect(a.revision).toBe(b.revision);
      const first = await call(`/v1/engine/attempts/${a.id}/finish`, headers[0]!, {
        ticks: 1,
        inputs: choiceProof.inputs,
      });
      expect(first.json().shared).toMatchObject({ ready: false, peerScore: null, score: null });
      const second = await call(`/v1/engine/attempts/${b.id}/finish`, headers[1]!, {
        ticks: 1,
        inputs: choiceProof.inputs,
      });
      expect(second.json().shared).toMatchObject({
        ready: true,
        peerScore: 100,
        score: 100,
        bothWon: true,
      });
      const live = await publish(splitControl(), [splitProof]);
      const liveStart = "/v1/engine/games/" + live.id + "/start";
      const liveA = (await call(liveStart, headers[0]!, { requestId: randomUUID(), orbit })).json();
      const pathA = "/v1/engine/attempts/" + liveA.id + "/live";
      expect((await call(pathA, headers[0]!)).json().waiting).toBe(true);
      const liveB = (await call(liveStart, headers[1]!, { requestId: randomUUID(), orbit })).json();
      const pathB = "/v1/engine/attempts/" + liveB.id + "/live";
      expect((await call(pathB, headers[2]!)).statusCode).toBe(404);
      const ready = (await call(pathB, headers[1]!)).json();
      expect(ready.waiting).toBe(false);
      expect((await call(pathA, headers[0]!)).json().startsAt).toBe(ready.startsAt);
      await new Promise((resolve) => setTimeout(resolve, 2200));
      // Caller tries spoofing role and tick; the room assigns both.
      const eventId = randomUUID();
      const spoofed = { id: eventId, event: { kind: "left", tick: 1, actor: 1 } };
      expect((await call(pathA, headers[0]!, spoofed)).json().accepted).toBe(true);
      expect((await call(pathA, headers[0]!, spoofed)).json().accepted).toBe(true);
      expect(
        (
          await call(pathA, headers[0]!, { id: randomUUID(), event: { kind: "right", tick: 1 } })
        ).json().accepted
      ).toBe(true);
      await new Promise((resolve) => setTimeout(resolve, 160));
      const left = (await call(pathB, headers[1]!)).json();
      expect(left.frame.variables).toMatchObject({ leftready: 1, rightready: 0 });
      expect(
        (
          await call(pathB, headers[1]!, { id: randomUUID(), event: { kind: "left", tick: 1 } })
        ).json().accepted
      ).toBe(true);
      await new Promise((resolve) => setTimeout(resolve, 160));
      const won = (await call(pathA, headers[0]!)).json();
      expect(won.frame.result).toMatchObject({ win: true, score: 100 });
      expect((await call(pathB, headers[1]!)).json().frame.result).toEqual(won.frame.result);
      const ledger = await db.$queryRaw<
        { live_inputs: unknown[] }[]
      >`SELECT live_inputs FROM engine_rooms WHERE project_id=${live.id}`;
      expect(ledger[0]!.live_inputs).toHaveLength(3);
      const stock = [...workshopCollection, ...studioGames];
      expect(await publishWorkshopCollection(db, day)).toBe(stock.length);
      projects.push(...stock.map((game) => game.id));
      expect(await publishWorkshopCollection(db, day)).toBe(0);
      const [original, edited] = workshopCollection;
      const house = workshopCollection[2];
      const [launch] = await db.$queryRaw<{ head: string }[]>`SELECT head FROM engine_projects WHERE id=${original.id}`;
      const [editedHead] = await db.$queryRaw<{ head: string }[]>`SELECT head FROM engine_projects WHERE id=${edited.id}`;
      await db.$executeRaw`UPDATE engine_revisions SET note='OmeTwin original collection', document=document #- '{scenes,4}' #- '{scenes,3}' WHERE id=${launch!.head}`;
      await db.$executeRaw`UPDATE engine_revisions SET actor='engine-qa' WHERE id=${editedHead!.head}`;
      const [houseHead] = await db.$queryRaw<{ head: string }[]>`SELECT head FROM engine_projects WHERE id=${house.id}`;
      await db.$executeRaw`UPDATE engine_revisions SET note='OmeTwin Workshop five-level edition',document=document #- '{scenes,5}' WHERE id=${houseHead!.head}`;
      expect(await publishWorkshopCollection(db, day)).toBe(2);
      expect(await publishWorkshopCollection(db, day)).toBe(0);
      const [retained] = await db.$queryRaw<{ levels: number }[]>`SELECT jsonb_array_length(document->'scenes') levels FROM engine_revisions WHERE id=${launch!.head}`;
      expect(retained?.levels).toBe(3);
      const [unchanged] = await db.$queryRaw<{ head: string }[]>`SELECT head FROM engine_projects WHERE id=${edited.id}`;
      expect(unchanged?.head).toBe(editedHead!.head);
      const catalogue = (await call("/v1/engine/games", {})).json();
      expect(workshopCollection.some((game) => game.id === catalogue.featured.id)).toBe(true);
      for (const game of workshopCollection) {
        expect(catalogue.games.find((item: { id: string }) => item.id === game.id)).toMatchObject({
          levels: 5, soloPractice: true, shareReplay: true,
        });
        const saved = (await call(`${studio}/${game.id}`)).json();
        expect(saved.head.document.scenes).toHaveLength(game.create().scenes.length);
        expect(saved.head.proofs).toHaveLength(2);
      }
      const races = (await call("/v1/parties/races", headers[0]!)).json().games;
      for (const game of studioGames) {
        expect(catalogue.games).toContainEqual(expect.objectContaining({ id: game.id, levels: game.document.scenes.length }));
        expect(races).toContainEqual({ id: game.id, name: game.document.name });
        const saved = (await call(`${studio}/${game.id}`)).json();
        expect(saved.head.document).toEqual(game.document);
        expect(saved.head.proofs).toEqual(game.proofs);
      }
      const sample = workshopCollection[1];
      const [proofA, proofB] = workshopProofs(sample.create(), 1);
      const workshopStart = `/v1/engine/games/${sample.id}/start`;
      const firstRun = await call(workshopStart, headers[0]!, { requestId: randomUUID(), orbit });
      expect(firstRun.statusCode, firstRun.body).toBe(200);
      const firstId = firstRun.json().id;
      const reveal = `/v1/engine/attempts/${firstId}/replays`;
      async function seal(id: string, side: number, proof: EngineProof) {
        // Simulate elapsed play time in the isolated database.
        await db.$executeRaw`UPDATE engine_attempts SET started_at=clock_timestamp()-${proof.ticks * TICK_MS}*interval '1 millisecond' WHERE id=${id}`;
        const sealed = await call(`/v1/engine/attempts/${id}/finish`, headers[side]!, {
          ticks: proof.ticks, inputs: proof.inputs,
        });
        expect(sealed.statusCode, sealed.body).toBe(200);
        return sealed.json();
      }
      expect((await seal(firstId, 0, proofA!)).shared.ready).toBe(false);
      expect((await call(reveal, headers[0]!)).statusCode).toBe(409);
      await db.$executeRaw`UPDATE engine_rooms SET day=${offsetDate(day, -1)}::date WHERE project_id=${sample.id} AND orbit_id=${orbit}`;
      const secondRun = await call(workshopStart, headers[1]!, { requestId: randomUUID(), orbit });
      expect(secondRun.statusCode, secondRun.body).toBe(200);
      expect(secondRun.json().revision).toBe(firstRun.json().revision);
      expect((await seal(secondRun.json().id, 1, proofB!)).shared.ready).toBe(true);
      const comparison = await call(reveal, headers[0]!);
      expect(comparison.statusCode).toBe(200);
      expect(comparison.json().yours.marks).toHaveLength(12);
      expect(comparison.json().twin.inputs).toEqual(proofB!.inputs);
      expect((await call(reveal, headers[2]!)).statusCode).toBe(404);
      await db.block.create({ data: { blocker_id: players[0]!, blocked_id: players[1]! } });
      expect((await call(`/v1/engine/attempts/${a.id}`, headers[0]!)).statusCode).toBe(404);
      expect((await call(pathA, headers[0]!)).statusCode).toBe(404);
      expect((await call(reveal, headers[0]!)).statusCode).toBe(404);
      expect(
        (await call(duoStart, headers[1]!, { requestId: randomUUID(), orbit })).statusCode
      ).toBe(404);
    } finally {
      await db.$executeRaw`DELETE FROM engine_attempts WHERE account_id=ANY(${accounts}::text[])`;
      await db.$executeRaw`DELETE FROM engine_rooms WHERE orbit_id=${orbit}`;
      for (const id of projects) {
        await db.$executeRaw`DELETE FROM engine_publications WHERE project_id=${id}`;
        await db.$executeRaw`DELETE FROM engine_revisions WHERE project_id=${id}`;
        await db.$executeRaw`DELETE FROM engine_projects WHERE id=${id}`;
      }
      await db.block.deleteMany({ where: { blocker_id: { in: players } } });
      await db.orbit.deleteMany({ where: { id: orbit } });
      await db.player.deleteMany({ where: { id: { in: players } } });
      await db.account.deleteMany({ where: { id: { in: accounts } } });
      await app.close();
      if (old === undefined) delete process.env.ADMIN_OPS_SECRET;
      else process.env.ADMIN_OPS_SECRET = old;
    }
  },
  60000
);
