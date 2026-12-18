import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { todayDropDate, offsetDate } from "@oddly/shared";
import { prisma } from "./db/client.js";
import { migratePairing } from "./db/pairing-migration.js";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";
import { displayAnswer, milestones } from "./db/journal.repo.js";

it("uses only known answer labels and repeat dates for milestone progress", () => {
  const q = {
    id: "q",
    type: "text",
    format: "pick1",
    payload: {
      prompt: "Pick tea",
      options: [
        { label: "Tea", value: "a" },
        { label: "Coffee", value: "b" },
      ],
    },
    options: null,
    answerOptions: [],
  };
  expect(displayAnswer(q, "a")?.label).toBe("Tea");
  expect(displayAnswer(q, "private typed text")).toBeNull();
  const row = {
    submission_id: "s",
    drop_id: "d",
    date: "2026-12-10",
    lane: "everyday",
    similarity: 1,
    peer: "p",
  };
  expect(
    milestones([row, { ...row, submission_id: "b" }], 1).find((m) => m.id === "reunion")?.value
  ).toBe(0);
  expect(
    milestones([row, { ...row, date: "2026-12-11" }], 2).find((m) => m.id === "reunion")?.value
  ).toBe(1);
});

it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "syncs memories, filters calendar dates, proves milestones, compares actual picks and hides blocked Twins",
  async () => {
    const database = new URL(process.env.DATABASE_URL!).pathname.slice(1);
    if (!/^oddly_pairing_qa(?:_\d+)?$/.test(database)) throw Error("Expected isolated QA database");
    await migratePairing(prisma, database);
    await migratePairing(prisma, database);
    const app = await buildServer({ logger: false, underPressure: false });
    const account = randomUUID(),
      peerAccount = randomUUID(),
      player = randomUUID(),
      peer = randomUUID(),
      other = randomUUID(),
      lane = randomUUID();
    const dropIds = [randomUUID(), randomUUID(), randomUUID()];
    const dates = [
      offsetDate(todayDropDate(), -7),
      offsetDate(todayDropDate(), -1),
      todayDropDate(),
    ];
    const ids = [randomUUID(), randomUUID(), randomUUID()];
    const prompt = "Tea or coffee?";
    try {
      await prisma.account.createMany({
        data: [account, peerAccount].map((id) => ({
          id,
          google_sub: id,
          email_hash: id,
          display_name: "QA",
        })),
      });
      await prisma.player.createMany({
        data: [
          { id: player, did: player, account_id: account, region: "IN", age_band: "25-34" },
          { id: peer, did: peer, account_id: peerAccount, region: "DE", age_band: "25-34" },
          { id: other, did: other, account_id: account, region: "IN", age_band: "25-34" },
        ],
      });
      await prisma.lane.create({
        data: {
          id: lane,
          slug: lane,
          name_key: "journal",
          description_key: "journal",
          status: "open",
          accent_token: "violet",
          icon_key: "sparkles",
          sort_order: 1,
        },
      });
      for (let i = 0; i < 3; i++) {
        const date = new Date(dates[i]!);
        await prisma.drop.create({
          data: {
            id: dropIds[i]!,
            lane_id: lane,
            drop_date: date,
            opens_at: date,
            closes_at: new Date(+date + 86400000),
            status: "closed",
          },
        });
        const q = randomUUID();
        await prisma.question.create({
          data: {
            id: q,
            drop_id: dropIds[i]!,
            lane_id: lane,
            position: 1,
            type: "text",
            format: "pick1",
            payload: {
              prompt,
              options: [
                { label: "Tea", value: "a" },
                { label: "Coffee", value: "b" },
              ],
            },
          },
        });
        await prisma.submission.create({
          data: {
            id: ids[i]!,
            player_id: i === 1 ? other : player,
            drop_id: dropIds[i]!,
            drop_date: date,
            lane_id: lane,
            request_id: ids[i]!,
            answers: [{ question_id: q, value: i === 0 ? "a" : "b" }],
          },
        });
        await prisma.match.create({
          data: {
            drop_id: dropIds[i]!,
            drop_date: date,
            lane_id: lane,
            player_a_id: i === 1 ? other : player,
            player_b_id: peer,
            similarity_score: i === 0 ? 1 : 0.8,
            is_provisional: i === 2,
            is_mutual: true,
          },
        });
      }
      const token = await signAccessToken({
        accountId: account,
        emailHash: account,
        displayName: "QA",
      });
      const stranger = await signAccessToken({
        accountId: peerAccount,
        emailHash: peerAccount,
        displayName: "QA",
      });
      const headers = { authorization: "Bearer " + token },
        alien = { authorization: "Bearer " + stranger };
      const get = (path: string, h = headers) =>
        app.inject({ method: "GET", url: path, headers: h });
      const save = (submission: string, date: string, stamp: string | null, h = headers) =>
        app.inject({
          method: "PUT",
          url: "/v1/history/scrapbook",
          headers: h,
          payload: { submission, date, stamp },
        });
      const month = dates[2]!.slice(0, 7);
      const path = "/v1/history/journal?month=" + month;
      const before = await get(path);
      expect(before.statusCode, before.body).toBe(200);
      const overview = before.json();
      expect(overview.calendar.some((d: { date: string }) => d.date === dates[2])).toBe(true);
      expect(overview.flashbacks).toContainEqual({ date: dates[0], label: "One week ago" });
      expect(overview.milestones.find((m: { id: string }) => m.id === "reunion").value).toBe(1);
      expect(overview.milestones.find((m: { id: string }) => m.id === "perfect").value).toBe(1);
      expect((await save(ids[2]!, dates[2]!, "spark")).statusCode).toBe(404);
      expect((await save(ids[0]!, dates[0]!, "spark", alien)).statusCode).toBe(404);
      expect((await save(ids[0]!, dates[0]!, "spark", {} as typeof headers)).statusCode).toBe(401);
      expect((await save(ids[0]!, dates[0]!, "spark")).statusCode).toBe(200);
      expect((await save(ids[0]!, dates[0]!, "remember")).statusCode).toBe(200);
      expect((await get(path)).json().scrapbook).toMatchObject([
        { submission_id: ids[0], stamp: "remember", similarity: 1 },
      ]);
      expect((await get(path, alien)).json().scrapbook).toEqual([]);
      const exported = await app.inject({ method: "POST", url: "/v1/me/export", headers });
      expect(exported.statusCode, exported.body).toBe(200);
      expect(exported.json().scrapbook).toMatchObject([
        { submission_id: ids[0], stamp: "remember" },
      ]);
      const historical = await get("/v1/history?date=" + dates[1]);
      expect(historical.json().items.map((r: { submissionId: string }) => r.submissionId)).toEqual([
        ids[1],
      ]);
      const picks = await get("/v1/history/answers?month=" + month);
      expect(picks.statusCode, picks.body).toBe(200);
      expect(picks.json().comparisons).toContainEqual(
        expect.objectContaining({ before: "Tea", after: "Coffee", changed: true })
      );
      await prisma.block.create({ data: { blocker_id: peer, blocked_id: player } });
      const blocked = (await get(path)).json();
      expect(blocked.scrapbook).toEqual([]);
      const blockedDate = await get("/v1/history?date=" + dates[1]);
      expect(blockedDate.json().items[0]).toMatchObject({ similarity: null, twinCity: "Hidden" });
      expect(blocked.milestones.find((m: { id: string }) => m.id === "first-twin").value).toBe(0);
      expect((await save(ids[0]!, dates[0]!, "spark")).statusCode).toBe(404);
      expect((await save(ids[0]!, dates[0]!, null)).statusCode).toBe(200);
      await prisma.block.deleteMany({ where: { blocker_id: peer } });
      expect((await save(ids[0]!, dates[0]!, "spark")).statusCode).toBe(200);
      await prisma.submission.deleteMany({ where: { id: ids[0], drop_date: new Date(dates[0]!) } });
      expect(
        await prisma.$queryRaw<unknown[]>`SELECT 1 FROM twin_scrapbook WHERE account_id=${account}`
      ).toEqual([]);
    } finally {
      await prisma.block.deleteMany({ where: { blocker_id: peer } });
      await prisma.match.deleteMany({ where: { drop_id: { in: dropIds } } });
      await prisma.submission.deleteMany({ where: { drop_id: { in: dropIds } } });
      await prisma.question.deleteMany({ where: { drop_id: { in: dropIds } } });
      await prisma.drop.deleteMany({ where: { id: { in: dropIds } } });
      await prisma.lane.deleteMany({ where: { id: lane } });
      await prisma.player.deleteMany({ where: { id: { in: [player, peer, other] } } });
      await prisma.account.deleteMany({ where: { id: { in: [account, peerAccount] } } });
      await app.close();
    }
  },
  60000
);
