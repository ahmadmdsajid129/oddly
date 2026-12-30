import fastify from "fastify";
import cookie from "@fastify/cookie";
import { validatorCompiler } from "fastify-type-provider-zod";
import { it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { discoveryRoutes, correctedSync } from "./routes/discovery.js";
import { prisma as db } from "./db/client.js";

it("corrects agreement for chance only when the sample supports it", () => {
  expect(correctedSync(4, 2, 5)).toBe(67);
  expect(correctedSync(4, 4, 4)).toBeNull();
  expect(correctedSync(5, 5, 5)).toBeNull();
});
it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "keeps guesses private, locks first responses, checks membership and blocks on every read",
  async () => {
    const app = fastify();
    app.setValidatorCompiler(validatorCompiler);
    await app.register(cookie, { secret: randomUUID() });
    await app.register(discoveryRoutes);
    const a = randomUUID(),
      b = randomUUID(),
      lane = randomUUID(),
      drop = randomUUID(),
      orbit = randomUUID();
    const questions = Array.from({ length: 5 }, () => randomUUID());
    const guests = Array.from({ length: 18 }, () => randomUUID());
    const date = new Date("2026-12-12");
    const go = (id: string, player: string, kind?: string, choice = 0) =>
      app.inject({
        method: kind ? "POST" : "GET",
        url: "/v1/discovery/" + (id === orbit ? "orbit" : "drop") + "/" + id,
        cookies: { oddly_at: app.signCookie(player) },
        payload: kind ? { kind, choice } : undefined,
      });
    try {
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
      await db.player.createMany({
        data: [a, b, ...guests].map((id) => ({ id, did: id, region: "NP", age_band: "18-24" })),
      });
      await db.drop.create({
        data: {
          id: drop,
          lane_id: lane,
          drop_date: date,
          opens_at: date,
          closes_at: new Date(Date.now() + 86400000),
          status: "closed",
        },
      });
      await db.question.createMany({
        data: questions.map((id, i) => ({
          id,
          drop_id: drop,
          lane_id: lane,
          position: i + 1,
          type: "text" as const,
          format: "pick1",
          payload: { options: [{ value:"A", label:"Tea" }, { value:"B", label:"Coffee" }] },
        })),
      });
      await db.submission.createMany({
        data: [a, b, ...guests].map((player_id, i) => ({
          player_id,
          lane_id: lane,
          drop_id: drop,
          drop_date: date,
          answers: questions.map((question_id, j) => ({
            question_id,
            value: j === 0 && i % 2 ? "B" : "A",
          })),
          request_id: randomUUID(),
        })),
      });
      expect((await app.inject({ url: "/v1/discovery/drop/" + drop })).statusCode).toBe(401);
      expect((await go(drop, a, "sixth", 8)).statusCode).toBe(400);
      expect((await go(drop, a, "sixth")).json().games[0].result).toContain("Sealed");
      expect((await go(drop, a, "sixth", 1)).json().games[0].choice).toBe(0);
      await go(drop, b, "sixth", 1);
      expect((await go(drop, a)).json().games[0].result).toContain("Sealed");
      await db.match.create({
        data: {
          player_a_id: a,
          player_b_id: b,
          drop_id: drop,
          lane_id: lane,
          drop_date: date,
          similarity_score: 1,
          is_provisional: false,
          is_mutual: true,
        },
      });
      expect((await go(drop, a)).json().games[0].result).toContain("Their pick");
      expect((await go(drop, a, "why")).statusCode).toBe(200);
      await go(drop, b, "why", 1);
      expect((await go(drop, a, "reaction")).statusCode).toBe(200);
      expect((await go(drop, a, "crowd_guess")).statusCode).toBe(200);
      expect((await go(drop, a, "odd_pick")).statusCode).toBe(200);
      expect((await go(drop, a)).json().games.find((g:{kind:string})=>g.kind==="crowd_guess").result).toContain("Waiting");
      await db.answerStat.createMany({
        data: questions.flatMap((question_id, i) =>
          (i ? ["A"] : ["A", "B"]).map((value) => ({
            question_id,
            value,
            drop_id: drop,
            drop_date: date,
            count: i ? 20 : 10,
            probability: i ? 1 : 0.5,
          }))
        ),
      });
      await db.drop.update({ where: { id: drop }, data: { pairing_locked_at: new Date() } });
      expect((await go(drop, b, "crowd_guess")).statusCode).toBe(409);
      expect((await go(drop, b, "odd_pick")).statusCode).toBe(409);
      await go(drop, a, "crowd", 10);
      const rounds = (await go(drop, a, "mystery", 0)).json().games as {
        kind: string;
        result: string;
      }[];
      expect(rounds.find((g) => g.kind === "crowd")?.result).toContain("50%");
      expect(rounds.find((g) => g.kind === "crowd_guess")?.result).toContain("/100");
      expect(rounds.find((g) => g.kind === "odd_pick")?.result).toContain("Tied least-picked");
      expect(rounds.find((g) => g.kind === "mystery")?.result).toContain("Question 1");
      expect((await app.inject({ url: "/v1/discovery/weekend" })).statusCode).toBe(200);
      await db.orbit.create({
        data: { id: orbit, player_a_id: a, player_b_id: b, started_on: date, lane_id: lane },
      });
      expect((await go(orbit, randomUUID())).statusCode).toBe(404);
      await go(orbit, a, "duo");
      expect((await go(orbit, b, "duo")).json().flowers).toBe(1);
      for (const kind of ["blind", "word", "colour", "order", "memory", "build", "emoji"]) {
        expect((await go(orbit, a, kind)).statusCode).toBe(200);
        expect((await go(orbit, b, kind, 1)).statusCode).toBe(200);
      }
      const garden = (await go(orbit, a)).json();
      expect(garden.flowers).toBe(8);
      expect(garden.games.find((g: { kind: string }) => g.kind === "build").result).toContain(
        "ladder"
      );
      expect(
        garden.games.find((g: { kind: string }) => g.kind === "memory").preview
      ).toBeUndefined();
      await go(orbit, a, "capsule");
      expect((await go(orbit, b, "capsule", 1)).json().capsules[0].message).toBe("Sealed");
      await db.discoveryPlay.updateMany({
        where: { player_id: { in: [a, b] }, kind: "capsule" },
        data: { created_at: new Date(Date.now() - 8 * 86400000) },
      });
      expect((await go(orbit, a)).json().capsules[0].message).toContain("mountain trail");
      await db.block.create({ data: { blocker_id: b, blocked_id: a } });
      expect((await go(orbit, a)).statusCode).toBe(404);
      expect((await go(drop, a)).json().locked).toBe(false);
    } finally {
      await app.close();
      await db.orbit.deleteMany({ where: { id: orbit } });
      await db.match.deleteMany({ where: { drop_id: drop } });
      await db.submission.deleteMany({ where: { drop_id: drop } });
      await db.answerStat.deleteMany({ where: { drop_id: drop } });
      await db.question.deleteMany({ where: { drop_id: drop } });
      await db.drop.deleteMany({ where: { id: drop } });
      await db.lane.deleteMany({ where: { id: lane } });
      await db.player.deleteMany({ where: { id: { in: [a, b, ...guests] } } });
    }
  },
  30000
);
