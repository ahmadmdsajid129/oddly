import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  activeRadarModels,
  getTwinDay,
  offsetDate,
  radarInventory,
  type Prisma,
} from "@oddly/shared";
import { prisma } from "../db/client.js";

const path = "/v1/admin/content-engagement/intelligence";
const mode = z.enum(["shadow", "paused", "curated", "model"]);
const reason = z.string().trim().min(5).max(160);
const kind = z.enum(["sprint", "perception"]);
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((d) => {
    const parsed = Date.parse(d);
    return Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === d;
  });
const input = z.discriminatedUnion("action", [
  z
    .object({ action: z.literal("policy"), mode, revision: z.number().int().positive(), reason })
    .strict(),
  z.object({ action: z.enum(["hold", "release", "rollback"]), kind, day, reason }).strict(),
]);
const fail = (status: number, message: string) => ({ status, message });

export const contentIntelligenceAdminRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook("onRequest", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    if (
      !process.env.ADMIN_OPS_SECRET ||
      req.headers["x-admin-secret"] !== process.env.ADMIN_OPS_SECRET ||
      !["owner", "admin"].includes(String(req.headers["x-admin-role"])) ||
      !req.headers["x-admin-id"]
    )
      return reply.code(403).send(fail(403, "Mission Control sign-in required."));
  });
  app.get(path, async () => {
    const today = getTwinDay(new Date());
    const [policy, registry, slots, alerts, inventory, active] = await Promise.all([
      prisma.$queryRaw<
        { mode: string; revision: number }[]
      >`SELECT mode,revision,updated_at FROM radar_policy WHERE singleton`,
      prisma.$queryRaw<
        {
          day: string;
          fingerprint: string;
          version: string;
          generated_at: Date;
          report: Prisma.JsonValue | null;
          metrics: Prisma.JsonValue;
        }[]
      >`
        SELECT r.day::text,r.fingerprint,r.version,r.generated_at,
          CASE WHEN r.day=(SELECT max(day) FROM radar_runs WHERE epoch=p.epoch) THEN r.report END AS report,
          (SELECT jsonb_object_agg(e.key,e.value-'weights') FROM jsonb_each(r.artifact) e) AS metrics
        FROM radar_runs r JOIN radar_privacy p ON p.epoch=r.epoch
        ORDER BY r.day DESC LIMIT 10`,
      prisma.$queryRaw`
        SELECT s.kind,s.day::text,s.status,s.reason,s.model_fingerprint,s.policy_version,
          r.document->>'name' AS title
        FROM radar_slots s LEFT JOIN engine_revisions r ON r.id=s.source_revision
        WHERE s.day BETWEEN ${offsetDate(today, -3)}::date AND ${offsetDate(today, 14)}::date ORDER BY s.day,s.kind`,
      prisma.$queryRaw`SELECT code,message,opened_at FROM radar_alerts WHERE resolved_at IS NULL ORDER BY opened_at DESC`,
      radarInventory(prisma, today),
      activeRadarModels(prisma, today),
    ]);
    return {
      today,
      policy: policy[0],
      registry,
      slots,
      alerts,
      inventory,
      candidateUsable:
        !!active && (active.artifact.start.healthy || active.artifact.complete.healthy),
      evaluatedModel: active?.fingerprint ?? null,
    };
  });
  app.post(
    path,
    { config: { rateLimit: { max: 12, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const parsed = input.safeParse(req.body);
      if (!parsed.success)
        return reply.code(400).send(fail(400, "Enter a valid action and a brief reason."));
      const cmd = parsed.data;
      const actor = String(req.headers["x-admin-id"]);
      const today = getTwinDay(new Date());
      const outcome = await prisma.$transaction(async (tx) => {
        if (cmd.action === "policy") {
          const [before] = await tx.$queryRaw<
            { mode: string; revision: number }[]
          >`SELECT mode,revision FROM radar_policy WHERE singleton FOR UPDATE`;
          if (before?.revision !== cmd.revision)
            return fail(409, "Policy changed. Refresh before saving.");
          if (cmd.mode === "model") {
            await tx.$queryRaw`SELECT epoch FROM radar_privacy WHERE singleton FOR SHARE`;
            const model = await activeRadarModels(tx, today);
            if (!model || !(model.artifact.start.healthy || model.artifact.complete.healthy))
              return fail(
                409,
                "Shadow evaluation needs more calibrated evidence. Curated scheduling is available."
              );
          }
          const [policy] = await tx.$queryRaw<{ mode: string; revision: number }[]>`
          UPDATE radar_policy SET mode=${cmd.mode},revision=revision+1,updated_at=clock_timestamp() WHERE singleton RETURNING mode,revision`;
          await tx.auditLog.create({
            data: {
              actor,
              action: "radar_policy",
              target_type: "content_policy",
              target_id: "content-radar",
              before_data: before,
              after_data: { mode: cmd.mode, revision: policy!.revision, reason: cmd.reason },
            },
          });
          return { policy };
        }
        if (cmd.day <= today || cmd.day > offsetDate(today, 14))
          return fail(409, "Choose an upcoming edition within 14 days.");
        await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext(${`paper-edition:${cmd.kind}`}),hashtext(${cmd.day}))`;
        const [pinned] = await tx.$queryRaw<
          { day: Date }[]
        >`SELECT day FROM paper_editions WHERE day=${cmd.day}::date AND kind=${cmd.kind}`;
        if (pinned || cmd.day <= getTwinDay(new Date()))
          return fail(409, "This edition is already pinned.");
        const [slot] = await tx.$queryRaw<
          { status: string; project_id: string | null; revision_id: string | null }[]
        >`
        SELECT status,project_id,revision_id FROM radar_slots WHERE kind=${cmd.kind} AND day=${cmd.day}::date FOR UPDATE`;
        const [policy] = await tx.$queryRaw<
          { revision: number }[]
        >`SELECT revision FROM radar_policy WHERE singleton`;
        if (cmd.action === "rollback") {
          if (slot?.status !== "published" || !slot.revision_id)
            return fail(409, "Only a scheduled Radar publication can be rolled back.");
          const count = await tx.$executeRaw`
          UPDATE engine_publications SET active=false WHERE project_id=${slot.project_id} AND day=${cmd.day}::date AND revision_id=${slot.revision_id} AND active`;
          if (!count) return fail(409, "Studio already changed this publication.");
          await tx.$executeRaw`UPDATE radar_slots SET status='rolled_back',reason=${cmd.reason},updated_at=clock_timestamp() WHERE kind=${cmd.kind} AND day=${cmd.day}::date`;
        } else if (cmd.action === "release") {
          if (!["override", "rolled_back"].includes(slot?.status ?? ""))
            return fail(409, "This slot is not on hold.");
          await tx.$executeRaw`DELETE FROM radar_slots WHERE kind=${cmd.kind} AND day=${cmd.day}::date`;
        } else {
          if (slot?.status === "published")
            return fail(409, "Roll back the scheduled revision first.");
          await tx.$executeRaw`INSERT INTO radar_slots(kind,day,status,policy_version,reason) VALUES(${cmd.kind},${cmd.day}::date,'override',${policy!.revision},${cmd.reason})
          ON CONFLICT(kind,day) DO UPDATE SET status='override',reason=excluded.reason,updated_at=clock_timestamp()`;
        }
        await tx.auditLog.create({
          data: {
            actor,
            action: `radar_${cmd.action}`,
            target_type: "engine_edition",
            target_id: `${cmd.kind}:${cmd.day}`,
            before_data: slot ?? {},
            after_data: { reason: cmd.reason, day: cmd.day, kind: cmd.kind },
          },
        });
        return { ok: true };
      });
      return "status" in outcome ? reply.code(outcome.status).send(outcome) : outcome;
    }
  );
};
