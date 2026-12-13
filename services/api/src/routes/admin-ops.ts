/**
 * @file admin-ops.ts
 * @package @oddly/api
 *
 * Phase D2 (D2.02 & D2.03): Minimal Mission Control Admin API:
 * - GET  /v1/admin/ops/overview
 * - POST /v1/admin/ops/lanes/:slug/status
 * - POST /v1/admin/ops/lanes/:slug/kill-switch
 * - POST /v1/admin/ops/reports/:id/review
 */

import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { prisma } from "../db/client.js";
import { getRedisClient, getTwinDay, importDropSchedule, RedisKeys, type DropScheduleInput } from "@oddly/shared";

const ALLOWED_ADMIN_ROLES = new Set(["owner", "admin", "approver", "editor", "moderator"]);

function resolveAdminActor(req: FastifyRequest): string | null {
  const role = String(req.headers["x-admin-role"] ?? "").toLowerCase();
  const actorId = String(req.headers["x-admin-id"] ?? "").trim();
  const secret = process.env.ADMIN_OPS_SECRET;
  const providedSecret = String(req.headers["x-admin-secret"] ?? "");

  if (secret && providedSecret === secret) {
    return actorId || "ops_secret_admin";
  }

  if (process.env.NODE_ENV !== "production" && ALLOWED_ADMIN_ROLES.has(role)) {
    return actorId || `admin_${role}`;
  }

  return null;
}

async function requireAdmin(req: FastifyRequest, reply: FastifyReply): Promise<string | null> {
  const actor = resolveAdminActor(req);
  if (!actor) {
    await reply.status(403).send({
      ok: false,
      error: "FORBIDDEN",
      message: "Admin authorization required",
    });
    return null;
  }
  return actor;
}

export const adminOpsRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/v1/admin/ops/overview",
    {
      schema: {
        tags: ["Admin"],
        summary: "Overview of lanes, 14-day Drop schedule, question library, and reports queue",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const todayStr = getTwinDay(new Date());
      const startDate = new Date(`${todayStr}T00:00:00.000Z`);
      const endDate = new Date(startDate.getTime() + 14 * 24 * 60 * 60 * 1000);

      const [lanes, drops14d, recentQuestions, reports, reviewLogs] = await Promise.all([
        prisma.lane.findMany({ orderBy: { sort_order: "asc" } }),
        prisma.drop.findMany({
          where: {
            drop_date: { gte: startDate, lte: endDate },
          },
          include: {
            lane: { select: { slug: true } },
            _count: { select: { questions: true } },
          },
          orderBy: [{ drop_date: "asc" }],
        }),
        prisma.question.findMany({
          take: 50,
          orderBy: { created_at: "desc" },
          include: {
            drop: { select: { drop_date: true, lane: { select: { slug: true } } } },
          },
        }),
        prisma.report.findMany({
          take: 50,
          orderBy: { created_at: "desc" },
        }),
        prisma.auditLog.findMany({
          where: { target_type: "report", action: "review_report" },
          orderBy: { created_at: "desc" },
          take: 200,
        }),
      ]);

      const queuedCountByLane = new Map<string, number>();
      for (const d of drops14d) {
        const slug = d.lane?.slug ?? "everyday";
        if (d.status === "live" || d.status === "pending") {
          queuedCountByLane.set(slug, (queuedCountByLane.get(slug) ?? 0) + 1);
        }
      }

      const reviewedReportMap = new Map<string, { decision: string; actor: string; reviewed_at: string }>();
      for (const log of reviewLogs) {
        if (!reviewedReportMap.has(log.target_id)) {
          const after = (log.after_data ?? {}) as Record<string, unknown>;
          reviewedReportMap.set(log.target_id, {
            decision: String(after.decision ?? "reviewed"),
            actor: log.actor,
            reviewed_at: log.created_at.toISOString(),
          });
        }
      }

      return reply.status(200).send({
        ok: true,
        today: todayStr,
        lanes: lanes.map((l) => {
          const queued = queuedCountByLane.get(l.slug) ?? 0;
          return {
            id: l.id,
            slug: l.slug,
            name_key: l.name_key,
            status: l.status,
            sort_order: l.sort_order,
            queued_drops_14d: queued,
            runway_low: l.status === "open" && queued < 7,
          };
        }),
        drops_next_14d: drops14d.map((d) => ({
          id: d.id,
          lane_slug: d.lane?.slug ?? "everyday",
          drop_date: d.drop_date.toISOString().slice(0, 10),
          status: d.status,
          question_count: d._count.questions,
        })),
        questions_library: recentQuestions.map((q) => {
          const payload = (q.payload ?? {}) as Record<string, unknown>;
          return {
            id: q.id,
            lane_slug: q.drop?.lane?.slug ?? "everyday",
            drop_date: q.drop?.drop_date?.toISOString().slice(0, 10) ?? "",
            position: q.position,
            format: q.format ?? q.type,
            render_variant: q.render_variant ?? "standard",
            prompt: String(payload.prompt ?? ""),
          };
        }),
        reports: reports.map((r) => ({
          id: r.id,
          reporter_id: r.reporter_id,
          drop_id: r.drop_id,
          submission_id: r.submission_id,
          reason: r.reason,
          note: r.note,
          created_at: r.created_at.toISOString(),
          review: reviewedReportMap.get(r.id) ?? null,
        })),
      });
    }
  );

  app.post<{
    Params: { slug: string };
    Body: { status: "open" | "resting" | "planned" | "preview" | "retired"; reason?: string };
  }>(
    "/v1/admin/ops/lanes/:slug/status",
    {
      schema: {
        tags: ["Admin"],
        summary: "Toggle a lane status (open/resting/planned/preview/retired) with AuditLog",
        params: z.object({ slug: z.string().min(1).max(64) }),
        body: z.object({
          status: z.enum(["open", "resting", "planned", "preview", "retired"]),
          reason: z.string().max(280).optional(),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { slug } = req.params;
      const { status, reason } = req.body;

      const existing = await prisma.lane.findUnique({ where: { slug } });
      if (!existing) {
        return reply.status(404).send({ ok: false, error: "NOT_FOUND", message: `Lane '${slug}' not found` });
      }

      const updated = await prisma.lane.update({
        where: { id: existing.id },
        data: { status },
      });

      const cache = getRedisClient("cache");
      await cache?.del(RedisKeys.cache.laneDrop(slug, getTwinDay(new Date()))).catch(() => {});

      const audit = await prisma.auditLog.create({
        data: {
          action: "lane_status_change",
          target_type: "lane",
          target_id: existing.id,
          actor,
          before_data: { slug, status: existing.status },
          after_data: { slug, status: updated.status, reason: reason ?? null },
        },
      });

      return reply.status(200).send({
        ok: true,
        lane: { id: updated.id, slug: updated.slug, status: updated.status },
        audit_id: audit.id,
      });
    }
  );

  app.post<{
    Params: { slug: string };
    Body: { killed: boolean; reason?: string };
  }>(
    "/v1/admin/ops/lanes/:slug/kill-switch",
    {
      schema: {
        tags: ["Admin"],
        summary: "Engage or release a lane kill-switch with AuditLog",
        params: z.object({ slug: z.string().min(1).max(64) }),
        body: z.object({
          killed: z.boolean(),
          reason: z.string().max(280).optional(),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { slug } = req.params;
      const { killed, reason } = req.body;

      const existing = await prisma.lane.findUnique({ where: { slug } });
      if (!existing) {
        return reply.status(404).send({ ok: false, error: "NOT_FOUND", message: `Lane '${slug}' not found` });
      }

      const nextStatus = killed ? "resting" : "open";
      const updated = await prisma.lane.update({
        where: { id: existing.id },
        data: { status: nextStatus },
      });

      const killKey = `kill_switch.lane.${slug}`;
      await prisma.appConfig.upsert({
        where: { key: killKey },
        update: { value: killed },
        create: { key: killKey, value: killed },
      });

      const cache = getRedisClient("cache");
      await cache?.del(RedisKeys.cache.laneDrop(slug, getTwinDay(new Date()))).catch(() => {});

      const audit = await prisma.auditLog.create({
        data: {
          action: "lane_kill_switch",
          target_type: "lane",
          target_id: existing.id,
          actor,
          before_data: { slug, status: existing.status, killed: !killed },
          after_data: { slug, status: updated.status, killed, reason: reason ?? null },
        },
      });

      return reply.status(200).send({
        ok: true,
        lane: { id: updated.id, slug: updated.slug, status: updated.status, killed },
        audit_id: audit.id,
      });
    }
  );

  app.post<{
    Params: { id: string };
    Body: { decision: "dismiss" | "flag_submission"; note?: string };
  }>(
    "/v1/admin/ops/reports/:id/review",
    {
      schema: {
        tags: ["Admin"],
        summary: "Review a player report (dismiss or flag submission) with AuditLog",
        params: z.object({ id: z.string().min(1) }),
        body: z.object({
          decision: z.enum(["dismiss", "flag_submission"]),
          note: z.string().max(280).optional(),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { id } = req.params;
      const { decision, note } = req.body;

      const report = await prisma.report.findUnique({ where: { id } });
      if (!report) {
        return reply.status(404).send({ ok: false, error: "NOT_FOUND", message: "Report not found" });
      }

      if (decision === "flag_submission") {
        await prisma.submission.updateMany({
          where: { id: report.submission_id, drop_id: report.drop_id },
          data: { is_bot_flagged: true },
        });
      }

      const audit = await prisma.auditLog.create({
        data: {
          action: "review_report",
          target_type: "report",
          target_id: report.id,
          actor,
          before_data: { reason: report.reason, submission_id: report.submission_id },
          after_data: { decision, note: note ?? null },
        },
      });

      return reply.status(200).send({
        ok: true,
        report_id: report.id,
        decision,
        audit_id: audit.id,
      });
    }
  );

  app.post<{
    Body: {
      drops: DropScheduleInput["drops"];
      dry_run?: boolean;
      status?: "pending" | "live";
      reason?: string;
    };
  }>(
    "/v1/admin/ops/drops/import",
    {
      schema: {
        tags: ["Admin"],
        summary: "Validate and import Drop schedule JSON with forbidden-topics & format checks (P11.03/P11.04)",
        body: z.object({
          drops: z.array(z.any()).min(1),
          dry_run: z.boolean().optional().default(false),
          status: z.enum(["pending", "live"]).optional().default("pending"),
          reason: z.string().max(280).optional(),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { drops, dry_run, status, reason } = req.body;
      const result = await importDropSchedule(
        prisma,
        { drops } as DropScheduleInput,
        { dryRun: dry_run, status }
      );

      if (!result.ok) {
        return reply.status(400).send({
          ok: false,
          error: "VALIDATION_FAILED",
          errors: result.errors,
        });
      }

      let auditId: string | null = null;
      if (!dry_run) {
        const audit = await prisma.auditLog.create({
          data: {
            action: "import_drop_schedule",
            target_type: "drop_batch",
            target_id: `batch_${drops.length}_${Date.now()}`,
            actor,
            after_data: {
              importedDrops: result.importedDrops,
              importedQuestions: result.importedQuestions,
              status,
              reason: reason ?? null,
            },
          },
        });
        auditId = audit.id;
      }

      return reply.status(200).send({
        ...result,
        audit_id: auditId,
      });
    }
  );
};

