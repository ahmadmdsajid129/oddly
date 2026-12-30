import { expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { prisma as db } from "./db/client.js";
import { migratePairing } from "./db/pairing-migration.js";
import { buildServer } from "./server.js";
import { signAccessToken, verifyAccessToken, verifyChatStreamToken } from "./auth/tokens.js";
import { safeChatText, trustLevel } from "./routes/conversation.js";
import { TelepathyRepository } from "./db/telepathy.repo.js";
import { OrbitsRepository } from "./db/orbits.repo.js";
import { flushChatInbox, type Device } from "./routes/inbox.js";
import type { ChatEvent } from "./realtime/chat-live.js";
import { redis } from "./lib/redis.js";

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
    const controllers: AbortController[] = [];
    const pushKeys = ["VAPID_SUBJECT", "VAPID_PRIVATE_KEY", "VAPID_PUBLIC_KEY"] as const;
    const oldPush = pushKeys.map((key) => process.env[key]);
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
      const base = await app.listen({ host: "127.0.0.1", port: 0 });
      const live = await Promise.all(
        headers.map(async (auth) => {
          const ticket = (await app.inject({ url: "/v1/chat/live-token", headers: auth })).json();
          expect(await verifyAccessToken(ticket.token)).toBeNull();
          expect(await verifyChatStreamToken(auth.authorization.replace("Bearer ", ""))).toBeNull();
          const abort = new AbortController();
          controllers.push(abort);
          const response = await fetch(base + "/v1/chat/live", {
            headers: {
              Authorization: `Bearer ${ticket.token}`,
              Origin: "https://oddly-snowy.vercel.app",
            },
            signal: abort.signal,
          });
          expect(response.status).toBe(200);
          expect(response.headers.get("access-control-allow-origin")).toBe(
            "https://oddly-snowy.vercel.app"
          );
          const events: (ChatEvent | { kind: "connected" })[] = [];
          const reader = response.body!.getReader(),
            decoder = new TextDecoder();
          void (async () => {
            let buffer = "";
            try {
              for (;;) {
                const chunk = await reader.read();
                if (chunk.done) break;
                buffer += decoder.decode(chunk.value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop()!;
                for (const line of lines)
                  if (line.startsWith("data: ")) events.push(JSON.parse(line.slice(6)));
              }
            } catch {
              /* Closed at test end. */
            }
          })();
          await vi.waitFor(() => expect(events[0]?.kind).toBe("connected"));
          return events;
        })
      );
      await redis.publish(
        "oddly:chat:live:v1",
        JSON.stringify({
          node: "another-api-instance",
          deliveries: [{ account: accounts[1], event: { kind: "change", orbitId: orbit } }],
        })
      );
      await vi.waitFor(() => expect(live[1]).toContainEqual({ kind: "change", orbitId: orbit }));
      expect(live[2]).toEqual([{ kind: "connected" }]);
      expect((await get(2)).statusCode).toBe(404);
      expect((await get(0)).json().level).toBe(0);
      expect((await OrbitsRepository.listActiveOrbitsForPlayer(players[0]!))[0]?.chat_state).toBe(
        "closed"
      );
      expect((await send(0, "phrase", "hello")).statusCode).toBe(403);
      const requestId = randomUUID();
      expect((await send(0, "sticker", "wave", requestId)).statusCode).toBe(200);
      await vi.waitFor(() => expect(live[1]).toContainEqual({ kind: "message", orbitId: orbit }));
      expect(live[2]).toEqual([{ kind: "connected" }]);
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
      const questionId=(await get(0)).json().questionId;
      expect(questionId).toBe((await get(1)).json().questionId);
      expect(
        (await post(0, { action: "coincidence", answer: 0, guess: 1, consent: true,questionId })).json()
          .coincidence.theirs
      ).toBeNull();
      expect((await get(1)).json().coincidence.theirs).toBeNull();
      expect((await send(0, "text", "Hello friend")).statusCode).toBe(403);
      expect(
        (await post(0, { action: "coincidence", answer: 1, guess: 1, consent: true,questionId })).statusCode
      ).toBe(409);
      const second = await post(1, { action: "coincidence", answer: 0, guess: 1, consent: true,questionId });
      expect(second.json().coincidence.hits).toBe(0);
      expect((await get(0)).json().level).toBe(2);
      expect((await OrbitsRepository.listActiveOrbitsForPlayer(players[0]!))[0]?.chat_state).toBe(
        "chat_ready"
      );
      expect(
        (await TelepathyRepository.getRoundState(orbit, players[0]!)).sync_summary?.total_rounds
      ).toBe(1);
      expect((await get(0)).json().partner.region).toBe("NP");
      expect((await send(0, "phrase", "hello")).json().level).toBe(2);
      expect((await send(0, "text", "I enjoyed that game!")).statusCode).toBe(200);
      // Explicit chat opt-in is independent of the daily setting and delivery budget.
      for (const key of pushKeys) if (!process.env[key]) process.env[key] = "test-notification-key";
      const endpoint = `https://fcm.googleapis.com/fcm/send/${randomUUID()}`;
      const preferences = (payload: object) =>
        app.inject({ url: "/v1/inbox", method: "POST", headers: headers[1], payload });
      const device = { endpoint, keys: { auth: "a".repeat(16), p256dh: "p".repeat(65) } };
      expect(
        (await preferences({ action: "enable", channel: "chat", ...device })).json()
      ).toMatchObject({ chatEnabled: true, dropEnabled: false });
      expect(
        (await preferences({ action: "enable", channel: "drop", ...device })).json()
      ).toMatchObject({ chatEnabled: true, dropEnabled: true });
      const legacy = await db.pushSubscription.create({
        data: { player_id: players[1]!, endpoint: `${endpoint}-legacy`, keys: device.keys },
      });
      expect((await preferences({ action: "off", channel: "drop" })).json()).toMatchObject({
        chatEnabled: true,
        dropEnabled: false,
      });
      expect((await db.pushSubscription.findUnique({ where: { id: legacy.id } }))?.is_active).toBe(
        false
      );
      await db.pushSubscription.delete({ where: { id: legacy.id } });
      await db.$executeRaw`INSERT INTO ot_news(recipient,peer,kind,ref,due,delivered) VALUES(${accounts[1]!},${accounts[0]!},'recap','budget-one',null,now()),(${accounts[1]!},${accounts[0]!},'recap','budget-two',null,now())`;
      await send(0, "text", "Another little note");
      await send(0, "text", "And one more");
      await db.$executeRaw`UPDATE ot_news SET due=now()-interval '10 seconds' WHERE recipient=${accounts[1]!} AND kind='chat_message' AND due IS NOT NULL`;
      const pushed = vi.fn(async (_device: Device, _id: string, _context?: unknown) => {});
      await Promise.all([flushChatInbox(pushed), flushChatInbox(pushed)]);
      const deliveries = pushed.mock.calls.filter((args) => args[0].endpoint === endpoint);
      expect(deliveries).toHaveLength(1);
      expect(deliveries[0]?.[2]).toEqual({ orbit, body: "2 new updates from your Twin." });
      expect((await preferences({ action: "off", channel: "chat" })).json()).toMatchObject({
        chatEnabled: false,
        dropEnabled: false,
      });
      const modelOnly="I will make your life miserable";
      expect((await send(0,"text",modelOnly)).statusCode).toBe(400);
      const [held]=await db.$queryRaw<{review_status:string;evidence:{model?:{version:string}}}[]>`SELECT review_status,evidence FROM account_chat_violations WHERE account_id=${accounts[0]!} AND category='contextual_risk' ORDER BY created_at DESC LIMIT 1`;
      expect(held?.review_status).toBe("pending");
      expect(held?.evidence.model?.version).toMatch(/^coincidence-moderation-/);
      expect((await get(1)).json().messages.some((m:{body:string})=>m.body===modelOnly)).toBe(false);
      expect((await get(0)).json().restricted).toBe(false);
      expect((await send(0, "text", "Email me at a@example.com")).statusCode).toBe(400);
      const messages = (await get(1)).json().messages;
      const reportable = messages.find((message:{body:string|null}) => message.body === "And one more");
      expect(reportable).toBeDefined();
      expect(
        (await post(1, { action: "report", reason: "other", messageId: reportable.id })).statusCode
      ).toBe(200);
      const reports = await app.inject({ url: "/v1/admin/ops/chat-reports", headers: admins });
      expect(reports.statusCode).toBe(200);
      await post(1, { action: "consent", enabled: false });
      expect((await send(0, "text", "Good day")).statusCode).toBe(403);
      expect((await post(1, { action: "block" })).json().blocked).toBe(true);
      expect((await get(0)).statusCode).toBe(404);
    } finally {
      controllers.forEach((controller) => controller.abort());
      pushKeys.forEach((key, i) => {
        if (oldPush[i] === undefined) delete process.env[key];
        else process.env[key] = oldPush[i];
      });
      await db.discoveryPlay.deleteMany({ where: { player_id: { in: players } } });
      await db.block.deleteMany({ where: { blocker_id: { in: players } } });
      await db.orbit.deleteMany({ where: { id: orbit } });
      await db.pushSubscription.deleteMany({ where: { player_id: { in: players } } });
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
