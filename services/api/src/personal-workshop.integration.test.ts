import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { todayDropDate, offsetDate } from "@oddly/shared";
import { prisma } from "./db/client.js";
import { migratePairing } from "./db/pairing-migration.js";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";
import { weekStart } from "./routes/orbit-studio.js";

it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "persists private avatar, weekly replay, secret rewards and time capsules",
  async () => {
    const database = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(database)) throw Error("Expected isolated QA database");
    await migratePairing(prisma, database);
    await migratePairing(prisma, database);
    const app = await buildServer({ logger: false, underPressure: false });
    const account = randomUUID(),
      other = randomUUID(),
      player = randomUUID(),
      lane = randomUUID();
    const drops = [randomUUID(), randomUUID(), randomUUID()];
    const today = todayDropDate(),
      week = weekStart(today),
      old = offsetDate(today, -31);
    const token = async (id: string) =>
      signAccessToken({ accountId: id, emailHash: id, displayName: "Workshop QA" });
    const headers = { authorization: "Bearer " + (await token(account)) },
      otherHeaders = { authorization: "Bearer " + (await token(other)) };
    const url = "/v1/me/workshop";
    const get = () => app.inject({ url, headers });
    const post = (payload: object) => app.inject({ url, method: "POST", headers, payload });
    try {
      await prisma.account.createMany({
        data: [account, other].map((id) => ({
          id,
          google_sub: id,
          email_hash: id,
          display_name: "Workshop QA",
        })),
      });
      await prisma.player.create({
        data: { id: player, did: player, account_id: account, region: "IN", age_band: "25-34" },
      });
      await prisma.lane.create({
        data: {
          id: lane,
          slug: lane,
          name_key: "workshop",
          description_key: "workshop",
          status: "open",
          accent_token: "violet",
          icon_key: "sparkles",
          sort_order: 1,
        },
      });
      for (let i = 0; i < drops.length; i++) {
        const day = new Date(offsetDate(week, -1 - i)),
          q = randomUUID();
        await prisma.drop.create({
          data: {
            id: drops[i]!,
            lane_id: lane,
            drop_date: day,
            opens_at: day,
            closes_at: new Date(+day + 86400000),
            status: "closed",
          },
        });
        await prisma.question.create({
          data: {
            id: q,
            drop_id: drops[i]!,
            lane_id: lane,
            position: 1,
            type: "text",
            format: "pick1",
            payload: {
              prompt: "Tea or coffee?",
              options: [
                { label: "Tea", value: "a" },
                { label: "Coffee", value: "b" },
              ],
            },
          },
        });
        await prisma.submission.create({
          data: {
            player_id: player,
            drop_id: drops[i]!,
            drop_date: day,
            lane_id: lane,
            request_id: randomUUID(),
            answers: [{ question_id: q, type: "text", value: "a" }],
          },
        });
      }
      expect((await app.inject({ url })).statusCode).toBe(401);
      const initial = await get();
      expect(initial.statusCode, initial.body).toBe(200);
      const state = initial.json();
      expect(state.replay).toMatchObject({ guess: null, answer: null, options: ["Tea", "Coffee"] });
      expect(state.replay).not.toHaveProperty("source");
      expect(state.accessories).toContainEqual({ id: "crown", unlocked: true });
      expect(
        (
          await post({
            action: "avatar",
            avatar: { palette: "sun", face: "wink", accessory: "clock" },
          })
        ).statusCode
      ).toBe(403);
      expect(
        (
          await post({
            action: "avatar",
            avatar: { palette: "sun", face: "wink", accessory: "crown" },
          })
        ).statusCode
      ).toBe(200);
      expect((await get()).json().avatar).toEqual({
        palette: "sun",
        face: "wink",
        accessory: "crown",
      });
      const guessed = await post({ action: "guess", week, choice: 0 });
      expect(guessed.statusCode, guessed.body).toBe(200);
      expect(guessed.json().replay).toMatchObject({ guess: 0, answer: 0 });
      expect(guessed.json().accessories).toContainEqual({ id: "spark", unlocked: true });
      expect((await post({ action: "guess", week, choice: 1 })).statusCode).toBe(409);
      expect(
        (await post({ action: "guess", week: offsetDate(week, -7), choice: 0 })).statusCode
      ).toBe(400);
      const sealed = await post({ action: "seal", mood: "Curious", note: "A private thought" });
      expect(sealed.statusCode, sealed.body).toBe(200);
      expect(sealed.json().capsules[0]).toMatchObject({
        date: today,
        opens: offsetDate(today, 30),
        opened: false,
        ready: false,
      });
      expect(sealed.json().capsules[0]).not.toHaveProperty("note");
      expect((await post({ action: "seal", mood: "Calm", note: "Changed" })).statusCode).toBe(409);
      expect((await post({ action: "open", date: today })).statusCode).toBe(403);
      await prisma.$executeRaw`INSERT INTO personal_workshop(account_id,kind,scope,data) VALUES(${account},'capsule',${old},${JSON.stringify({ mood: "Hopeful", note: "Past thought" })}::jsonb)`;
      expect(
        (await get()).json().capsules.find((c: { date: string }) => c.date === old)
      ).not.toHaveProperty("note");
      const opened = await post({ action: "open", date: old });
      expect(opened.statusCode, opened.body).toBe(200);
      expect(opened.json().capsules.find((c: { date: string }) => c.date === old)).toMatchObject({
        opened: true,
        note: "Past thought",
      });
      expect(opened.json().accessories).toContainEqual({ id: "clock", unlocked: true });
      expect((await app.inject({ url, headers: otherHeaders })).json().totalCapsules).toBe(0);
      expect(
        (
          await app.inject({
            url,
            method: "POST",
            headers: otherHeaders,
            payload: { action: "open", date: old },
          })
        ).statusCode
      ).toBe(404);
      const exported = await app.inject({ method: "POST", url: "/v1/me/export", headers });
      expect(exported.statusCode, exported.body).toBe(200);
      expect(exported.json().personal_workshop).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            scope: today,
            kind: "capsule",
            data: expect.objectContaining({ note: "A private thought" }),
          }),
        ])
      );
      expect((await post({ action: "remove", date: old })).statusCode).toBe(200);
      const erased = await app.inject({ method: "DELETE", url: "/v1/me", headers });
      expect(erased.statusCode, erased.body).toBe(200);
      const [count] = await prisma.$queryRaw<
        { count: number }[]
      >`SELECT count(*)::int AS count FROM personal_workshop WHERE account_id=${account}`;
      expect(count?.count).toBe(0);
      expect((await get()).statusCode).toBe(401);
    } finally {
      await prisma.$executeRaw`DELETE FROM personal_workshop WHERE account_id IN (${account},${other})`;
      await prisma.submission.deleteMany({ where: { drop_id: { in: drops } } });
      await prisma.question.deleteMany({ where: { drop_id: { in: drops } } });
      await prisma.drop.deleteMany({ where: { id: { in: drops } } });
      await prisma.player.deleteMany({ where: { id: player } });
      await prisma.lane.deleteMany({ where: { id: lane } });
      await prisma.account.deleteMany({ where: { id: { in: [account, other] } } });
      await app.close();
    }
  },
  60000
);
