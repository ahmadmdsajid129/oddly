import { expect, it } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { prisma as db } from "./db/client.js";
import { migratePairing } from "./db/pairing-migration.js";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";

it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "private invitations pin a Drop, seal answers, enforce membership and preserve public matching",
  async () => {
    const name = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(name)) throw Error("Expected isolated QA database");
    await migratePairing(db, name);
    await migratePairing(db, name);
    const app = await buildServer({ logger: false, underPressure: false });
    const accounts = Array.from({ length: 3 }, randomUUID),
      players = Array.from({ length: 3 }, randomUUID);
    const lane = randomUUID(),
      drop = randomUUID(),
      date = new Date("2026-12-12");
    const questions = Array.from({ length: 5 }, randomUUID);
    const picks = questions.map((question_id) => ({ question_id, type: "text", value: "a" }));
    const headers = await Promise.all(
      accounts.map(async (accountId) => ({
        authorization:
          "Bearer " +
          (await signAccessToken({ accountId, emailHash: accountId, displayName: "QA" })),
      }))
    );
    const path = "/v1/friends";
    const go = (side: number, suffix = "", payload?: object) =>
      app.inject({
        url: path + suffix,
        headers: headers[side],
        method: payload ? "POST" : "GET",
        payload,
      });
    const invite = async () => {
      const res = await go(0, "", { dropId: drop });
      expect(res.statusCode, res.body).toBe(200);
      return res.json();
    };
    try {
      await db.account.createMany({
        data: accounts.map((id) => ({
          id,
          google_sub: id,
          email_hash: id,
          display_name: "Friend QA",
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
      await db.lane.create({
        data: {
          id: lane,
          slug: lane,
          name_key: "test",
          description_key: "test",
          accent_token: "mint",
          icon_key: "test",
        },
      });
      await db.drop.create({
        data: {
          id: drop,
          lane_id: lane,
          drop_date: date,
          opens_at: date,
          closes_at: new Date(Date.now() + 60000),
          status: "live",
        },
      });
      await db.question.createMany({
        data: questions.map((id, i) => ({
          id,
          drop_id: drop,
          lane_id: lane,
          position: i + 1,
          type: "text",
          payload: {
            prompt: `Question ${i + 1}`,
            options: [
              { label: "Tea", value: "a" },
              { label: "Coffee", value: "b" },
            ],
          },
        })),
      });
      const save = (side: number, value: string) =>
        db.submission.create({
          data: {
            player_id: players[side]!,
            lane_id: lane,
            drop_id: drop,
            drop_date: date,
            answers: picks.map(({ question_id }) => ({ question_id, value })),
            request_id: randomUUID(),
          },
        });
      await save(0, "a");
      expect((await app.inject({ url: path })).statusCode).toBe(401);
      expect((await go(0)).json().drops[0].id).toBe(drop);
      const { id, token } = await invite();
      const [stored] = await db.$queryRaw<
        { token_hash: string }[]
      >`SELECT token_hash FROM friend_comparisons WHERE id=${id}`;
      expect(stored?.token_hash).toBe(createHash("sha256").update(token).digest("hex"));
      expect((await go(0, "/open", { token, accept: true })).statusCode).toBe(409);
      const preview = (await go(1, "/open", { token })).json();
      expect(preview.status).toBe("invited");
      expect(preview.questions).toBeUndefined();
      expect(preview.result).toBeUndefined();
      const joined = await go(1, "/open", { token, accept: true });
      expect(joined.statusCode, joined.body).toBe(200);
      expect(joined.json()).toMatchObject({ status: "playing", questions: [], saved: false, result: null });
      expect(joined.json().replay_after).toBeTruthy();
      const early = await go(1, `/${id}`, { action: "submit", answers: picks });
      expect(early.statusCode).toBe(409);
      expect(early.json().error).toBe("DROP_STILL_OPEN");
      await db.drop.update({ where: { id: drop }, data: { closes_at: new Date(Date.now() - 1000), status: "closed" } });
      expect((await go(1, `/${id}`)).json().questions).toHaveLength(5);
      expect((await go(2, "/open", { token, accept: true })).statusCode).toBe(404);
      expect((await go(2, `/${id}`)).statusCode).toBe(404);
      expect((await go(0, `/${id}`)).json().result).toBeNull();
      expect(
        (
          await go(1, `/${id}`, {
            action: "submit",
            answers: picks.map((p) => ({ ...p, value: "fake" })),
          })
        ).statusCode
      ).toBe(409);
      const result = await go(1, `/${id}`, { action: "submit", answers: picks });
      expect(result.statusCode, result.body).toBe(200);
      expect(result.json().result.score).toBe(100);
      expect((await go(0, `/${id}`)).json().result.exact).toBe(5);
      const [news] = await db.$queryRaw<
        { kind: string }[]
      >`SELECT kind FROM ot_visible WHERE recipient=${accounts[0]} AND ref=${id}`;
      expect(news?.kind).toBe("friend_compare_ready");
      expect(
        (await go(1, `/${id}`, { action: "submit", answers: picks })).json().result.score
      ).toBe(100);
      expect(await db.submission.count({ where: { drop_id: drop } })).toBe(1);
      expect(await db.match.count({ where: { drop_id: drop } })).toBe(0);
      expect((await go(0, "/" + id, { action: "revoke" })).statusCode).toBe(200);
      expect((await go(1, "/" + id)).statusCode).toBe(404);
      await save(1, "b");
      await db.drop.update({ where: { id: drop }, data: { closes_at: new Date(Date.now() + 60000), status: "live" } });
      const second = await invite();
      const rotated = await go(0, "/" + second.id, { action: "rotate" });
      expect(rotated.statusCode).toBe(200);
      expect((await go(1, "/open", { token: second.token })).statusCode).toBe(404);
      expect(
        (await go(1, "/open", { token: rotated.json().token, accept: true })).json().saved
      ).toBe(true);
      expect((await go(1, "/" + second.id, { action: "submit", answers: picks })).json().error).toBe("USE_SAVED_PICKS");
      const saved = await go(1, "/" + second.id, { action: "saved" });
      expect(saved.statusCode, saved.body).toBe(200);
      expect(saved.json().result.score).toBe(0);
      expect(saved.json().result.rows[0]).toMatchObject({ yours: "Coffee", theirs: "Tea" });
      await db.block.create({ data: { blocker_id: players[1]!, blocked_id: players[0]! } });
      expect((await go(0, "/" + second.id)).statusCode).toBe(404);
      expect((await go(1, "/" + second.id)).statusCode).toBe(404);
      const third = await invite();
      expect((await go(1, "/open", { token: third.token, accept: true })).statusCode).toBe(404);
      await db.$executeRaw`UPDATE friend_comparisons SET expires_at=now()-interval '1 day' WHERE id=${third.id}`;
      expect((await go(2, "/open", { token: third.token })).statusCode).toBe(404);
    } finally {
      await db.$executeRaw`DELETE FROM ot_news WHERE recipient IN (${accounts[0]},${accounts[1]},${accounts[2]})`;
      await db.$executeRaw`DELETE FROM friend_comparisons WHERE drop_id=${drop}`;
      await db.submission.deleteMany({ where: { drop_id: drop } });
      await db.question.deleteMany({ where: { drop_id: drop } });
      await db.drop.deleteMany({ where: { id: drop } });
      await db.lane.deleteMany({ where: { id: lane } });
      await db.player.deleteMany({ where: { id: { in: players } } });
      await db.account.deleteMany({ where: { id: { in: accounts } } });
      await app.close();
    }
  },
  60_000
);
