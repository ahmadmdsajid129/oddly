import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { todayDropDate, offsetDate } from "@oddly/shared";
import { prisma } from "./db/client.js";
import { buildServer } from "./server.js";
import { signAccessToken } from "./auth/tokens.js";
import { definition, validChoice, combined, weekStart } from "./routes/orbit-studio.js";

it("generates different weekly clues with exactly one valid answer on each side", () => {
  const days = ["2026-12-07", "2026-12-14", "2026-12-21"];
  for (const date of days)
    for (const side of [0, 1]) {
      const q = definition("weekly", date, side);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options.filter((_, i) => validChoice("weekly", date, side, i))).toHaveLength(1);
    }
  expect(definition("weekly", days[0]!, 0).prompt).not.toBe(
    definition("weekly", days[1]!, 0).prompt
  );
  expect(combined("handshake", days[0]!, 0, 0).score).toBe(3);
  expect(combined("handshake", days[0]!, 0, 124).score).toBe(0);
});
it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "keeps both halves private, combines all games asynchronously, pins memories and queues deduplicated notices",
  async () => {
    const app = await buildServer({ logger: false, underPressure: false });
    const accounts = [randomUUID(), randomUUID(), randomUUID()],
      players = [randomUUID(), randomUUID(), randomUUID()].sort(),
      orbit = randomUUID();
    const today = todayDropDate(),
      yesterday = offsetDate(today, -1),
      week = weekStart(today),
      oldWeek = offsetDate(week, -7);
    const scope = (kind: string, date: string) => "studio:" + orbit + ":" + kind + ":" + date;
    try {
      await prisma.account.createMany({
        data: accounts.map((id) => ({
          id,
          google_sub: id,
          email_hash: id,
          display_name: "Studio QA",
        })),
      });
      await prisma.player.createMany({
        data: players.map((id, i) => ({
          id,
          did: id,
          account_id: accounts[i],
          region: "IN",
          age_band: "25-34",
        })),
      });
      await prisma.orbit.create({
        data: {
          id: orbit,
          player_a_id: players[0]!,
          player_b_id: players[1]!,
          status: "active",
          started_on: new Date(offsetDate(today, -30)),
        },
      });
      const tokens = await Promise.all(
        accounts.map((accountId) =>
          signAccessToken({ accountId, emailHash: accountId, displayName: "Studio QA" })
        )
      );
      const url = "/v1/orbits/" + orbit + "/studio";
      const get = (i: number) =>
        app.inject({ url, headers: { authorization: "Bearer " + tokens[i] } });
      const post = (i: number, kind: string, date: string, choice: number) =>
        app.inject({
          method: "POST",
          url,
          headers: { authorization: "Bearer " + tokens[i] },
          payload: { action: "play", kind, date, choice },
        });
      const pin = (i: number, kind: string, date: string, pinned: boolean) =>
        app.inject({
          method: "POST",
          url,
          headers: { authorization: "Bearer " + tokens[i] },
          payload: { action: "pin", kind, date, pinned },
        });
      expect((await get(2)).statusCode).toBe(404);
      expect((await app.inject({ url })).statusCode).toBe(401);
      const start = await get(0);
      expect(start.statusCode, start.body).toBe(200);
      expect(start.json().current).toHaveLength(4);
      expect((await post(0, "postcard", offsetDate(today, -10), 1)).statusCode).toBe(400);
      expect((await post(0, "postcard", today, 99)).statusCode).toBe(400);
      expect((await post(0, "postcard", today, 1)).statusCode).toBe(200);
      expect((await post(0, "postcard", today, 1)).statusCode).toBe(200);
      expect((await post(0, "postcard", today, 2)).statusCode).toBe(409);
      const waiting = (await get(1))
        .json()
        .current.find((r: { kind: string }) => r.kind === "postcard");
      expect(waiting).toMatchObject({
        partnerReady: true,
        mine: null,
        result: null,
        complete: false,
      });
      expect(waiting).not.toHaveProperty("peer");
      expect((await pin(0, "postcard", today, true)).statusCode).toBe(400);
      expect((await post(1, "postcard", today, 0)).statusCode).toBe(200);
      // A yesterday half and a last-week half remain playable on a later visit.
      await prisma.discoveryPlay.create({
        data: {
          scope: scope("comic", yesterday),
          kind: "comic",
          choice: 2,
          player_id: players[0]!,
        },
      });
      const weekly0 = Array.from({ length: 4 }, (_, i) => i).find((i) =>
        validChoice("weekly", oldWeek, 0, i)
      )!;
      const weekly1 = Array.from({ length: 4 }, (_, i) => i).find((i) =>
        validChoice("weekly", oldWeek, 1, i)
      )!;
      await prisma.discoveryPlay.create({
        data: {
          scope: scope("weekly", oldWeek),
          kind: "weekly",
          choice: weekly0,
          player_id: players[0]!,
        },
      });
      expect((await get(1)).json().pending).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ kind: "comic", date: yesterday }),
          expect.objectContaining({ kind: "weekly", date: oldWeek }),
        ])
      );
      expect((await post(1, "comic", yesterday, 1)).statusCode).toBe(200);
      expect((await post(1, "weekly", oldWeek, (weekly1 + 1) % 4)).statusCode).toBe(400);
      expect((await post(1, "weekly", oldWeek, weekly1)).statusCode).toBe(200);
      const two = await Promise.all([
        post(0, "handshake", today, 1),
        post(1, "handshake", today, 1),
      ]);
      expect(two.map((r) => r.statusCode)).toEqual([200, 200]);
      const completed = (await get(0)).json();
      expect(completed.total).toBe(4);
      expect(
        completed.memories.find((r: { kind: string }) => r.kind === "handshake").result.score
      ).toBe(3);
      expect((await pin(0, "postcard", today, true)).statusCode).toBe(200);
      expect((await get(0)).json().memories[0]).toMatchObject({ kind: "postcard", pinned: true });
      expect(
        (await get(1)).json().memories.find((r: { kind: string }) => r.kind === "postcard").pinned
      ).toBe(false);
      expect((await pin(0, "postcard", today, false)).statusCode).toBe(200);
      const notices = await prisma.$queryRaw<
        { kind: string; ref: string }[]
      >`SELECT kind,ref FROM ot_news WHERE recipient=ANY(${accounts}::text[]) AND kind IN ('studio_half','studio_complete')`;
      expect(notices.filter((n) => n.ref === orbit + ":postcard:" + today)).toHaveLength(2);
      const inbox = await app.inject({
        url: "/v1/inbox",
        headers: { authorization: "Bearer " + tokens[1] },
      });
      expect(inbox.statusCode, inbox.body).toBe(200);
      expect(inbox.json().items).toContainEqual(
        expect.objectContaining({
          url: "/orbit/" + orbit + "#studio",
          body: "Your Twin left half a new activity.",
        })
      );
      await prisma.block.create({ data: { blocker_id: players[1]!, blocked_id: players[0]! } });
      expect((await get(0)).statusCode).toBe(404);
      expect((await post(0, "comic", today, 0)).statusCode).toBe(404);
      await prisma.block.deleteMany({ where: { blocker_id: players[1] } });
      await prisma.orbit.update({ where: { id: orbit }, data: { status: "ended" } });
      expect((await get(1)).statusCode).toBe(404);
      const endedInbox = await app.inject({
        url: "/v1/inbox",
        headers: { authorization: "Bearer " + tokens[1] },
      });
      expect(
        endedInbox.json().items.filter((n: { url: string }) => n.url.includes("#studio"))
      ).toEqual([]);
    } finally {
      await prisma.block.deleteMany({
        where: { OR: [{ blocker_id: { in: players } }, { blocked_id: { in: players } }] },
      });
      await prisma.discoveryPlay.deleteMany({ where: { player_id: { in: players } } });
      await prisma.orbit.deleteMany({ where: { id: orbit } });
      await prisma.player.deleteMany({ where: { id: { in: players } } });
      await prisma.account.deleteMany({ where: { id: { in: accounts } } });
      await app.close();
    }
  },
  60000
);
