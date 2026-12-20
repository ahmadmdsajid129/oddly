import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma as db } from "./db/client.js";
import { migratePairing } from "./db/pairing-migration.js";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";
import { safeChatText, trustLevel } from "./routes/conversation.js";
import { TelepathyRepository } from "./db/telepathy.repo.js";
import { OrbitsRepository } from "./db/orbits.repo.js";

it("requires Final Coincidence and mutual consent; rejects contact details", () => {
  expect(trustLevel(false, true, true)).toBe(0);
  expect(trustLevel(true, true, false)).toBe(1);
  expect(trustLevel(true, false, true)).toBe(1);
  expect(trustLevel(true, true, true)).toBe(2);
  expect(safeChatText("I enjoyed that game!")).toBe("I enjoyed that game!");
  expect(safeChatText("Email me a@example.com")).toBeNull();
  expect(safeChatText("you are an idiot")).toBeNull();
});

it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "two signed accounts progress, read, report and block across real database conversations",
  async () => {
    const name = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(name)) throw Error("Expected isolated QA database");
    await migratePairing(db, name);
    await migratePairing(db, name);
    const app = await buildServer({ logger: false, underPressure: false });
    const accounts = [randomUUID(), randomUUID(), randomUUID()],
      players = [randomUUID(), randomUUID(), randomUUID()],
      orbit = randomUUID();
    const admins = { "x-admin-id": "qa-moderator", "x-admin-role": "moderator" };
    const flags = ["feature.say_it_text", "feature.orbit_free_text"];
    const old = await db.appConfig.findMany({ where: { key: { in: flags } } });
    try {
      await db.account.createMany({
        data: accounts.map((id) => ({
          id,
          google_sub: id,
          email_hash: id,
          display_name: "Chat QA",
        })),
      });
      await db.player.createMany({
        data: players.map((id, i) => ({
          id,
          did: id,
          account_id: accounts[i],
          age_confirmed_at: new Date(),
          region: "NP",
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
      const headers = await Promise.all(
        accounts.map(async (accountId) => ({
          authorization:
            "Bearer " +
            (await signAccessToken({ accountId, emailHash: accountId, displayName: "QA" })),
        }))
      );
      const url = "/v1/orbits/" + orbit + "/conversation";
      const get = (i: number) => app.inject({ url, headers: headers[i] });
      const post = (i: number, payload: object) =>
        app.inject({ url, method: "POST", headers: headers[i], payload });
      const send = (i: number, kind: string, value: string, requestId = randomUUID()) =>
        post(i, { action: "send", kind, value, requestId });
      expect((await get(2)).statusCode).toBe(404);
      expect((await get(0)).json().level).toBe(0);
      expect((await OrbitsRepository.listActiveOrbitsForPlayer(players[0]!))[0]?.chat_state).toBe("closed");
      expect((await send(0, "phrase", "hello")).statusCode).toBe(403);
      const requestId = randomUUID();
      expect((await send(0, "sticker", "wave", requestId)).statusCode).toBe(200);
      await send(0, "sticker", "wave", requestId);
      expect((await get(1)).json().unread).toBe(1);
      const first = (await get(1)).json().messages[0];
      expect((await post(1, { action: "read", through: first.sequence })).json().unread).toBe(0);
      for (const key of flags)
        await db.appConfig.upsert({
          where: { key },
          create: { key, value: key === "feature.orbit_free_text" },
          update: { value: key === "feature.orbit_free_text" },
        });
      expect((await send(0, "text", "Hello friend")).statusCode).toBe(403);
      expect((await post(0, { action: "consent", enabled: true })).statusCode).toBe(403);
      expect((await post(0, { action: "coincidence", answer: 0, guess: 1, consent: true })).json().coincidence.theirs).toBeNull();
      expect((await get(1)).json().coincidence.theirs).toBeNull();
      expect((await send(0, "text", "Hello friend")).statusCode).toBe(403);
      expect((await post(0, { action: "coincidence", answer: 1, guess: 1, consent: true })).statusCode).toBe(409);
      const second = await post(1, { action: "coincidence", answer: 0, guess: 1, consent: true });
      expect(second.json().coincidence.hits).toBe(0);
      expect((await get(0)).json().level).toBe(2);
      expect((await OrbitsRepository.listActiveOrbitsForPlayer(players[0]!))[0]?.chat_state).toBe("chat_ready");
      expect((await TelepathyRepository.getRoundState(orbit, players[0]!)).sync_summary?.total_rounds).toBe(1);
      expect((await get(0)).json().partner.region).toBe("NP");
      expect((await send(0, "phrase", "hello")).json().level).toBe(2);
      expect((await send(0, "text", "I enjoyed that game!")).statusCode).toBe(200);
      expect((await send(0, "text", "Email me at a@example.com")).statusCode).toBe(400);
      const messages = (await get(1)).json().messages;
      const last = messages[messages.length - 1];
      expect(last.body).toBe("I enjoyed that game!");
      expect(
        (await post(1, { action: "report", reason: "other", messageId: last.id })).statusCode
      ).toBe(200);
      const reports = await app.inject({ url: "/v1/admin/ops/chat-reports", headers: admins });
      expect(reports.statusCode).toBe(200);
      await post(1, { action: "consent", enabled: false });
      expect((await send(0, "text", "Good day")).statusCode).toBe(403);
      expect((await post(1, { action: "block" })).json().blocked).toBe(true);
      expect((await get(0)).statusCode).toBe(404);
    } finally {
      await db.discoveryPlay.deleteMany({ where: { player_id: { in: players } } });
      await db.block.deleteMany({ where: { blocker_id: { in: players } } });
      await db.orbit.deleteMany({ where: { id: orbit } });
      await db.player.deleteMany({ where: { id: { in: players } } });
      await db.account.deleteMany({ where: { id: { in: accounts } } });
      for (const key of flags) {
        const entry = old.find((f) => f.key === key);
        if (entry) await db.appConfig.update({ where: { key }, data: { value: entry.value! } });
        else await db.appConfig.deleteMany({ where: { key } });
      }
      await app.close();
    }
  },
  60000
);
