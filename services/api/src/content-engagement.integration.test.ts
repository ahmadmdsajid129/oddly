import { afterAll, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { getTwinDay, PrismaClient, rollupContentEngagement } from "@oddly/shared";
import { buildServer } from "./server.js";
import { migratePairing } from "./db/pairing-migration.js";

const url = process.env.DATABASE_URL;
const db = new PrismaClient();
const ids: string[] = [];
const day = getTwinDay(new Date());
const admin = {
  "x-admin-id": "phase2-test",
  "x-admin-role": "owner",
  "x-admin-secret": "phase2-test-secret",
};
let app: Awaited<ReturnType<typeof buildServer>> | undefined;
const previous = process.env.ADMIN_OPS_SECRET;

afterAll(async () => {
  if (ids.length) {
    await db.$executeRaw`DELETE FROM content_engagement_daily WHERE day=${day}::date AND surface='navigation'`;
    await db.player.deleteMany({ where: { id: { in: ids } } });
  }
  await app?.close();
  await db.$disconnect();
  if (previous === undefined) delete process.env.ADMIN_OPS_SECRET;
  else process.env.ADMIN_OPS_SECRET = previous;
});

it.skipIf(!url?.includes("oddly_pairing_qa"))(
  "consent, repeat requests, distinct cohort floors, owner dashboard, withdrawal and export",
  async () => {
    await migratePairing(db, new URL(url!).pathname.slice(1));
    await migratePairing(db, new URL(url!).pathname.slice(1));
    process.env.ADMIN_OPS_SECRET = admin["x-admin-secret"];
    app = await buildServer({ logger: false });
    await app.ready();
    const call = (player: string, body: object) =>
      app!.inject({
        method: "POST",
        url: "/v1/content-engagement",
        headers: { "x-player-id": player },
        payload: body,
      });
    const signal = { action: "navigation", page: "workshop" };
    async function player() {
      const p = await db.player.create({
        data: {
          did: "phase2-" + randomUUID(),
          region: "IN",
          age_band: "18-24",
          age_confirmed_at: new Date(),
        },
      });
      ids.push(p.id);
      return p.id;
    }
    async function consent(id: string, granted: boolean) {
      const r = await app!.inject({
        method: "PUT",
        url: "/v1/consents",
        headers: { "x-player-id": id },
        payload: { purpose: "analytics", granted },
      });
      expect(r.statusCode).toBe(200);
    }
    const first = await player();
    expect((await call(first, signal)).statusCode).toBe(202);
    expect(
      await db.$queryRaw`SELECT 1 FROM content_engagement e JOIN analytics_ids a USING(analytics_id) WHERE a.player_id=${first}`
    ).toEqual([]);
    await consent(first, true);
    await Promise.all(Array.from({ length: 4 }, () => call(first, signal)));
    expect((await call(first, { ...signal, page: "private data" })).statusCode).toBe(400);
    expect(
      await db.$queryRaw`SELECT 1 FROM content_engagement e JOIN analytics_ids a USING(analytics_id) WHERE a.player_id=${first}`
    ).toHaveLength(1);
    await rollupContentEngagement(db, day);
    const read = () =>
      app!.inject({
        method: "GET",
        url: `/v1/admin/content-engagement?day=${day}&detail=yes`,
        headers: admin,
      });
    expect(
      (await app.inject({ method: "GET", url: "/v1/admin/content-engagement" })).statusCode
    ).toBe(403);
    expect(
      (await read())
        .json()
        .rows.some((r: any) => r.surface === "navigation" && r.content_key === "workshop")
    ).toBe(false);
    for (let i = 1; i < 20; i++) {
      const id = await player();
      await consent(id, true);
      expect((await call(id, signal)).statusCode).toBe(202);
    }
    await rollupContentEngagement(db, day);
    const row = (await read())
      .json()
      .rows.find((r: any) => r.surface === "navigation" && r.content_key === "workshop");
    expect(row).toMatchObject({
      participants: 20,
      exposed: 20,
      started: null,
      completed: null,
      ratings: null,
    });
    const exported = await app.inject({
      method: "POST",
      url: "/v1/me/export",
      cookies: { oddly_at: app.signCookie(first) },
    });
    expect(exported.statusCode).toBe(200);
    expect(exported.json().content_engagement).toHaveLength(1);
    await consent(first, false);
    await call(first, signal);
    expect(
      await db.$queryRaw`SELECT 1 FROM content_engagement e JOIN analytics_ids a USING(analytics_id) WHERE a.player_id=${first}`
    ).toEqual([]);
    await rollupContentEngagement(db, day);
    expect(
      (await read())
        .json()
        .rows.some((r: any) => r.surface === "navigation" && r.content_key === "workshop")
    ).toBe(false);
  },
  60000
);
