import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { prisma } from "../db/client.js";
import { randomUUID } from "node:crypto";
import { promptFingerprint } from "../db/coincidence-library.js";
import { safeChatText } from "./conversation.js";
import { searchConcepts, similarity } from "../db/coincidence-similarity.js";

const question = z.object({
  prompt: z.string().trim().min(5).max(80),
  a: z.string().trim().min(1).max(80),
  b: z.string().trim().min(1).max(80),
  reserve: z.boolean().default(false),
  language: z.enum(["en", "hi", "hinglish"]).default("en"),
  topic: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[\p{L}\p{N} -]+$/u)
    .default("general"),
});

async function inventoryHealth() {
  const [inventory] = await prisma.$queryRaw<
    { available: number; english: number; low: number; critical: number; projected: number }[]
  >`WITH ready AS (SELECT id,language FROM coincidence_questions WHERE status='approved' AND activated_at<=now()), total AS (SELECT count(*)::int AS n,count(*) FILTER (WHERE language='en')::int AS en,count(*) FILTER(WHERE language='hi')::int AS hi,count(*) FILTER(WHERE language='hinglish')::int AS hinglish FROM ready), coverage AS (SELECT e.account_id,t.en+CASE a.coincidence_language WHEN 'hi' THEN t.hi WHEN 'hinglish' THEN t.hinglish ELSE 0 END-count(r.id) FILTER (WHERE r.language='en' OR r.language=a.coincidence_language) AS remaining,count(*) FILTER (WHERE e.reserved_at>now()-interval '7 days') AS used_week FROM coincidence_exposures e JOIN accounts a ON a.id=e.account_id AND a.deleted_at IS NULL LEFT JOIN ready r ON r.id=e.question_id CROSS JOIN total t GROUP BY e.account_id,a.coincidence_language,t.en,t.hi,t.hinglish) SELECT (SELECT n FROM total) AS available,(SELECT en FROM total) AS english,count(*) FILTER (WHERE remaining<50)::int AS low,count(*) FILTER (WHERE remaining<10)::int AS critical,count(*) FILTER (WHERE used_week>0 AND remaining<=used_week)::int AS projected FROM coverage`;
  return inventory;
}

export const adminCoincidenceRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook("onRequest", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    if (
      !process.env.ADMIN_OPS_SECRET ||
      req.headers["x-admin-secret"] !== process.env.ADMIN_OPS_SECRET ||
      !["owner", "admin"].includes(String(req.headers["x-admin-role"])) ||
      !req.headers["x-admin-id"]
    ) {
      return reply.code(403).send({ error: "ADMIN_REQUIRED" });
    }
  });
  app.get("/v1/admin/coincidence", async (req, reply) => {
    const query = z
      .object({
        page: z.coerce.number().int().min(0).max(10000).default(0),
        status: z
          .enum(["all", "draft", "approved", "retired", "withdrawn", "seen", "unseen"])
          .default("all"),
        language: z.enum(["all", "en", "hi", "hinglish"]).default("all"),
        topic: z.string().max(40).default("all"),
      })
      .safeParse(req.query);
    if (!query.success) return reply.code(400).send({ error: "INVALID_PAGE" });
    const { page, status, language, topic } = query.data;
    const [questions, inventory, topics] = await Promise.all([
      prisma.$queryRaw`SELECT q.id,q.prompt,q.option_a,q.option_b,q.status,q.reserve,q.language,q.topic,count(e.seen_at)::int AS seen,count(e.account_id)::int AS reserved FROM (SELECT * FROM coincidence_questions item WHERE (${language}='all' OR item.language=${language}) AND (${topic}='all' OR item.topic=${topic}) AND (${status}='all' OR item.status=${status} OR (${status}='seen' AND EXISTS(SELECT 1 FROM coincidence_exposures x WHERE x.question_id=item.id AND x.seen_at IS NOT NULL)) OR (${status}='unseen' AND NOT EXISTS(SELECT 1 FROM coincidence_exposures x WHERE x.question_id=item.id))) ORDER BY created_at DESC,id LIMIT 1001 OFFSET ${page * 1000}) q LEFT JOIN coincidence_exposures e ON q.id=e.question_id GROUP BY q.id,q.prompt,q.option_a,q.option_b,q.status,q.reserve,q.created_at,q.language,q.topic ORDER BY q.created_at DESC,q.id`,
      inventoryHealth(),
      prisma.$queryRaw<
        { topic: string }[]
      >`SELECT DISTINCT topic FROM coincidence_questions ORDER BY topic LIMIT 200`,
    ]);
    const rows = questions as unknown[];
    return {
      questions: rows.slice(0, 1000),
      inventory,
      topics: topics.map((q) => q.topic),
      hasMore: rows.length > 1000,
    };
  });
  app.get("/v1/admin/coincidence/inventory", async () => inventoryHealth());
  app.get("/v1/admin/coincidence/similar/:id", async (req, reply) => {
    const { id } = req.params as { id: string };
    const [source] = await prisma.$queryRaw<
      { id: string; prompt: string; option_a: string; option_b: string; language: string }[]
    >`SELECT id,prompt,option_a,option_b,language FROM coincidence_questions WHERE id=${id}`;
    if (!source) return reply.code(404).send({ error: "QUESTION_UNAVAILABLE" });
    const tokens = searchConcepts(source);
    const candidates = await prisma.$queryRaw<
      (typeof source)[]
    >`SELECT id,prompt,option_a,option_b,language FROM coincidence_questions WHERE id<>${id} AND language=${source.language} AND concept_tokens && ${tokens}::text[] ORDER BY (SELECT count(*) FROM unnest(concept_tokens) token WHERE token=ANY(${tokens}::text[])) DESC,id LIMIT 200`;
    return {
      similar: candidates
        .map((q) => ({ ...q, score: similarity(source, q) }))
        .filter((q) => q.score >= 0.35)
        .sort((a, b) => b.score - a.score)
        .slice(0, 8),
    };
  });
  app.post("/v1/admin/coincidence/import", async (req, reply) => {
    const batch = z.array(question).min(1).max(1000).safeParse(req.body);
    if (!batch.success)
      return reply.code(400).send({ error: "INVALID_QUESTIONS", issues: batch.error.issues });
    const invalid = batch.data.flatMap((q, i) => {
      const a = q.a.normalize("NFKC").toLowerCase(),
        b = q.b.normalize("NFKC").toLowerCase();
      return a === b || ![q.prompt, q.a, q.b].every((v) => safeChatText(v)) ? [i + 1] : [];
    });
    if (invalid.length)
      return reply.code(400).send({ error: "REVIEW_UNSAFE_OR_DUPLICATE_OPTIONS", rows: invalid });
    const result = await prisma.$transaction(
      async (db) => {
        const previous = await db.$queryRaw<
          { prompt: string; option_a: string; option_b: string }[]
        >`SELECT prompt,option_a,option_b FROM coincidence_questions WHERE id LIKE 'legacy-%'`;
        const known = new Set(previous.map((q) => promptFingerprint(q.prompt)));
        const rows = batch.data
          .map((q) => ({
            id: randomUUID(),
            fingerprint: promptFingerprint(q.prompt),
            prompt: q.prompt,
            option_a: q.a,
            option_b: q.b,
            reserve: q.reserve,
            language: q.language,
            topic: q.topic,
            concept_tokens: searchConcepts({ prompt: q.prompt, option_a: q.a, option_b: q.b }),
          }))
          .filter((q) => !known.has(q.fingerprint));
        const added =
          await db.$executeRaw`INSERT INTO coincidence_questions(id,fingerprint,prompt,option_a,option_b,reserve,language,topic,concept_tokens) SELECT id,fingerprint,prompt,option_a,option_b,reserve,language,topic,concept_tokens FROM jsonb_to_recordset(${JSON.stringify(rows)}::jsonb) AS q(id text,fingerprint text,prompt text,option_a text,option_b text,reserve boolean,language text,topic text,concept_tokens text[]) ON CONFLICT(fingerprint) DO NOTHING`;
        await db.auditLog.create({
          data: {
            actor: String(req.headers["x-admin-id"]),
            action: "coincidence_import",
            target_type: "coincidence_library",
            target_id: "library",
            after_data: { added, duplicates: batch.data.length - added },
          },
        });
        return { added, duplicates: batch.data.length - added };
      },
      { timeout: 30000 }
    );
    return result;
  });
  app.post("/v1/admin/coincidence/status", async (req, reply) => {
    const input = z
      .object({
        ids: z.array(z.string().max(80)).min(1).max(1000),
        status: z.enum(["approved", "retired"]),
      })
      .safeParse(req.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_STATUS" });
    const { ids, status } = input.data;
    const changed = await prisma.$transaction(async (db) => {
      const count =
        await db.$executeRaw`UPDATE coincidence_questions SET status=${status},activated_at=CASE WHEN ${status}='approved' THEN now() ELSE activated_at END WHERE id=ANY(${ids}::text[]) AND status<>'withdrawn' AND status IS DISTINCT FROM ${status}`;
      await db.auditLog.create({
        data: {
          actor: String(req.headers["x-admin-id"]),
          action: "coincidence_" + status,
          target_type: "coincidence_library",
          target_id: "library",
          after_data: { ids, count },
        },
      });
      return count;
    });
    return { changed };
  });
  app.post("/v1/admin/coincidence/withdraw", async (req, reply) => {
    const input = z
      .object({ id: z.string().max(80), reason: z.string().trim().min(5).max(300) })
      .safeParse(req.body);
    if (!input.success) return reply.code(400).send({ error: "WITHDRAWAL_REASON_REQUIRED" });
    const { id, reason } = input.data;
    const changed = await prisma.$transaction(async (db) => {
      const n =
        await db.$executeRaw`UPDATE coincidence_questions SET status='withdrawn' WHERE id=${id} AND status<>'withdrawn'`;
      if (!n) return 0;
      await db.$executeRaw`INSERT INTO coincidence_withdrawals(orbit_id,question_id,reason) SELECT a.orbit_id,a.question_id,${reason} FROM coincidence_assignments a WHERE a.question_id=${id} AND (SELECT count(*) FROM discovery_plays p WHERE p.scope='final:'||a.orbit_id AND p.kind='final_coincidence')<2 ON CONFLICT DO NOTHING`;
      await db.$executeRaw`DELETE FROM discovery_plays p USING coincidence_withdrawals w,coincidence_assignments a WHERE w.question_id=${id} AND a.orbit_id=w.orbit_id AND a.question_id=w.question_id AND p.scope='final:'||w.orbit_id AND p.kind='final_coincidence'`;
      await db.$executeRaw`UPDATE orbit_chat_preferences p SET text_consent=false FROM coincidence_withdrawals w,coincidence_assignments a WHERE w.question_id=${id} AND a.orbit_id=w.orbit_id AND a.question_id=w.question_id AND p.orbit_id=w.orbit_id`;
      await db.$executeRaw`DELETE FROM coincidence_assignments a USING coincidence_withdrawals w WHERE a.orbit_id=w.orbit_id AND a.question_id=w.question_id AND w.question_id=${id}`;
      await db.auditLog.create({
        data: {
          actor: String(req.headers["x-admin-id"]),
          action: "coincidence_withdraw",
          target_type: "coincidence_question",
          target_id: id,
          after_data: { reason },
        },
      });
      return n;
    });
    return { changed };
  });
};
