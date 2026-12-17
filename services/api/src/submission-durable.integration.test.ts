import { validatorCompiler, serializerCompiler } from "fastify-type-provider-zod";
import fastify from "fastify";
import { randomUUID } from "node:crypto";
import { it, expect, vi } from "vitest";
import { prisma } from "./db/client.js";
import { redis } from "./lib/redis.js";
import { submissionsRoutes } from "./routes/submissions.js";
import { SubmissionsRepository } from "./db/submissions.repo.js";
it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "requires a committed submission under async mode even if Redis fails",
  async () => {
    const app = fastify()
      .setValidatorCompiler(validatorCompiler)
      .setSerializerCompiler(serializerCompiler);
    const id = randomUUID(),
      drop = randomUUID(),
      day = new Date("2042-03-28"),
      qs = Array.from({ length: 5 }, () => randomUUID());
    const old = process.env.PERSIST_MODE;
    process.env.PERSIST_MODE = "async";
    try {
      await app.register(submissionsRoutes);
      await prisma.player.create({
        data: { id, did: id, region: "IN", age_band: "18-24", age_confirmed_at: new Date() },
      });
      await prisma.drop.create({
        data: {
          id: drop,
          drop_date: day,
          status: "live",
          opens_at: new Date(Date.now() - 60000),
          closes_at: new Date(Date.now() + 60000),
          questions: {
            create: qs.map((q, i) => ({
              id: q,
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
      const submit = () => app.inject({ method: "POST", url: "/v1/submissions", payload });
      vi.spyOn(redis, "set").mockRejectedValue(new Error("queue offline"));
      vi.spyOn(SubmissionsRepository, "createSubmission").mockRejectedValueOnce(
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
    } finally {
      vi.restoreAllMocks();
      if (old === undefined) delete process.env.PERSIST_MODE;
      else process.env.PERSIST_MODE = old;
      await prisma.oddnessScore.deleteMany({ where: { submission: { drop_id: drop } } });
      await prisma.answerStat.deleteMany({ where: { drop_id: drop } });
      await prisma.submission.deleteMany({ where: { drop_id: drop } });
      await prisma.question.deleteMany({ where: { drop_id: drop } });
      await prisma.drop.deleteMany({ where: { id: drop } });
      await prisma.player.deleteMany({ where: { id } });
      await app.close();
    }
  }
);
