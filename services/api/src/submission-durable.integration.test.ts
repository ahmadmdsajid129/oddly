import { validatorCompiler, serializerCompiler } from "fastify-type-provider-zod";
import fastify from "fastify";
import cookie from "@fastify/cookie";
import { randomUUID } from "node:crypto";
import { it, expect, vi } from "vitest";
import { prisma } from "./db/client.js";
import { redis } from "./lib/redis.js";
import { submissionsRoutes } from "./routes/submissions.js";
import { resultsRoutes } from "./routes/results.js";
it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "requires a committed submission under async mode even if Redis fails",
  async () => {
    const app = fastify()
      .setValidatorCompiler(validatorCompiler)
      .setSerializerCompiler(serializerCompiler);
    const id = randomUUID(),
      peer = randomUUID(),
      drop = randomUUID(),
      lane = randomUUID(),
      day = new Date("2026-12-28"),
      qs = Array.from({ length: 5 }, () => randomUUID());
    const old = process.env.PERSIST_MODE;
    process.env.PERSIST_MODE = "async";
    try {
      await app.register(cookie, { secret: "isolated-drop-test-signing-secret" });
      await app.register(submissionsRoutes);
      await app.register(resultsRoutes);
      await prisma.player.createMany({
        data: [id, peer].map((player) => ({
          id: player, did: player, region: "IN", age_band: "18-24", age_confirmed_at: new Date(),
        })),
      });
      await prisma.lane.create({
        data: { id: lane, slug: lane, name_key: "test", description_key: "test", accent_token: "mint", icon_key: "test" },
      });
      await prisma.drop.create({
        data: {
          id: drop,
          lane_id: lane,
          drop_date: day,
          status: "live",
          opens_at: new Date(Date.now() - 60000),
          closes_at: new Date(Date.now() + 60000),
          questions: {
            create: qs.map((q, i) => ({
              id: q,
              lane_id: lane,
              position: i + 1,
              type: "text",
              payload: { prompt: "QA" },
              render_variant: "meme",
            })),
          },
        },
      });
      const payload = {
        drop_id: drop,
        player_id: id,
        request_id: randomUUID(),
        answers: qs.map((question_id) => ({ question_id, type: "text", value: "A" })),
      };
      const headers = { cookie: `oddly_at=${encodeURIComponent(app.signCookie(id))}` };
      const submit = (body = payload) =>
        app.inject({ method: "POST", url: "/v1/submissions", payload: body, headers });
      const peerHeaders = { cookie: `oddly_at=${encodeURIComponent(app.signCookie(peer))}` };
      const result = (url = `/v1/results/${drop}`) => app.inject({ url, headers });
      vi.spyOn(redis, "set").mockRejectedValue(new Error("queue offline"));
      vi.spyOn(prisma, "$transaction").mockRejectedValueOnce(
        new Error("write failed")
      );
      expect((await submit()).statusCode).toBeGreaterThanOrEqual(500);
      expect(await prisma.submission.count({ where: { drop_id: drop } })).toBe(0);
      const r = await submit();
      expect(r.statusCode, r.body).toBe(200);
      expect((await prisma.submission.findFirst({ where: { drop_id: drop } }))?.answers).toEqual(
        qs.map((question_id) => ({ question_id, value: "A" }))
      );
      expect((await submit()).json().status).toBe("duplicate");
      expect(await prisma.submission.count({ where: { drop_id: drop } })).toBe(1);
      const submissionId = r.json().submission_id;
      expect(r.json()).toMatchObject({ match_status: "waiting", match: null, oddness: null });
      const altered = { ...payload, request_id: randomUUID(), answers: payload.answers.map((a) => ({ ...a, value: "B" })) };
      expect((await submit(altered)).json()).toMatchObject({ status: "duplicate", submission_id: submissionId });
      expect((await prisma.submission.findFirst({ where: { id: submissionId } }))?.answers).toEqual(
        qs.map((question_id) => ({ question_id, value: "A" })),
      );
      expect((await result()).json()).toMatchObject({ match_status: "waiting", match: null });
      expect((await result(`/v1/results/submission/${submissionId}`)).json()).toMatchObject({
        match_status: "waiting", match: null, oddness: null,
      });
      const peerSubmit = await app.inject({
        method: "POST",
        url: "/v1/submissions",
        headers: peerHeaders,
        payload: { ...payload, player_id: peer, request_id: randomUUID() },
      });
      expect(peerSubmit.statusCode, peerSubmit.body).toBe(200);
      const match = await prisma.match.create({
        data: {
          drop_id: drop, lane_id: lane, drop_date: day, player_a_id: id, player_b_id: peer,
          submission_a_id: submissionId, submission_b_id: peerSubmit.json().submission_id,
          similarity_score: 1, is_provisional: true, is_mutual: false,
        },
      });
      expect((await result()).json()).toMatchObject({ match_status: "waiting", match: null });
      expect((await app.inject({
        url: `/v1/submissions/status/${payload.request_id}`, headers: peerHeaders,
      })).statusCode).toBe(404);
      await prisma.drop.update({ where: { id: drop }, data: { closes_at: new Date(Date.now() - 1000) } });
      expect((await result()).json().match_status).toBe("waiting");
      await prisma.drop.update({ where: { id: drop }, data: { pairing_locked_at: new Date() } });
      expect((await result()).json()).toMatchObject({ match_status: "unmatched", match: null });
      await prisma.match.update({
        where: { id_drop_date: { id: match.id, drop_date: day } },
        data: { is_provisional: false, is_mutual: true, finalized_at: new Date() },
      });
      expect((await result()).json()).toMatchObject({
        match_status: "locked", match: { is_mutual: true, matched_picks: 5 },
      });
      expect((await app.inject({ url: `/v1/results/${drop}`, headers: peerHeaders })).json()).toMatchObject({
        match_status: "locked", match: { is_mutual: true, matched_picks: 5 },
      });
      await prisma.block.create({ data: { blocker_id: peer, blocked_id: id } });
      expect((await result()).json()).toMatchObject({ match_status: "unmatched", match: null });


    } finally {
      vi.restoreAllMocks();
      if (old === undefined) delete process.env.PERSIST_MODE;
      else process.env.PERSIST_MODE = old;
      await prisma.block.deleteMany({ where: { blocker_id: peer, blocked_id: id } });
      await prisma.match.deleteMany({ where: { drop_id: drop } });
      await prisma.oddnessScore.deleteMany({ where: { submission: { drop_id: drop } } });
      await prisma.answerStat.deleteMany({ where: { drop_id: drop } });
      await prisma.submission.deleteMany({ where: { drop_id: drop } });
      await prisma.question.deleteMany({ where: { drop_id: drop } });
      await prisma.drop.deleteMany({ where: { id: drop } });
      await prisma.lane.deleteMany({ where: { id: lane } });
      await prisma.player.deleteMany({ where: { id: { in: [id, peer] } } });
      await app.close();
    }
  }
);
