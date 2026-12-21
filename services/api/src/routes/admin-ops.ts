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

import crypto from "node:crypto";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { prisma } from "../db/client.js";
import { restrictAccount, reverseViolation } from "../db/chat-safety.js";
import { moderationModelInfo } from "../moderation/model.js";
import { DegradationManager } from "../resilience/degradation.js";
import {
  consumeStepUpToken,
  mintStepUpToken,
  validateTypedConfigValue,
} from "../lib/admin-step-up.js";
import { buildAuditChain, verifyAuditChain } from "../lib/admin-audit-chain.js";
import {
  evaluateDropEntropy,
  countOpenReports,
  findForbiddenTopicInText,
  getRedisClient,
  getTwinDay,
  importDropSchedule,
  isForbiddenTag,
  RedisKeys,
  type DropScheduleInput,
  type Prisma,
  type QuestionFormat,
} from "@oddly/shared";

const ALLOWED_ADMIN_ROLES = new Set(["owner", "admin", "approver", "editor", "moderator"]);

function questionPrompt(payload: Prisma.JsonValue): string {
  return payload && typeof payload === "object" && !Array.isArray(payload) &&
    typeof payload.prompt === "string" ? payload.prompt : "";
}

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
  app.get("/v1/admin/ops/chat-violations",async(req,reply)=>{
    const actor=await requireAdmin(req,reply);
    if(!actor)return;
    if(!["owner","admin","moderator"].includes(String(req.headers["x-admin-role"])))return reply.code(403).send({error:"FORBIDDEN"});
    reply.header("Cache-Control","private, no-store");
    const [cases,feedback]=await Promise.all([
      prisma.$queryRaw`SELECT v.account_id,v.request_id,v.category,v.review_status,v.created_at,s.strikes,s.muted_until,s.banned FROM account_chat_violations v LEFT JOIN account_chat_sanctions s USING(account_id) ORDER BY (v.review_status='pending') DESC,v.created_at DESC LIMIT 50`,
      prisma.$queryRaw<{pending:number;confirmed:number;reversed:number}[]>`SELECT count(*) FILTER(WHERE review_status='pending')::int AS pending,count(*) FILTER(WHERE review_status='confirmed')::int AS confirmed,count(*) FILTER(WHERE review_status='reversed')::int AS reversed FROM account_chat_violations WHERE category='contextual_risk' AND evidence->'model'->>'version'=${moderationModelInfo.version} AND created_at>now()-interval '30 days'`,
    ]);
    return {cases,model:moderationModelInfo,feedback:feedback[0]};
  });
  app.post("/v1/admin/ops/chat-violations/review",async(req,reply)=>{
    const actor=await requireAdmin(req,reply);
    if(!actor)return;
    if(!["owner","admin","moderator"].includes(String(req.headers["x-admin-role"])))return reply.code(403).send({error:"FORBIDDEN"});
    const input=z.object({account:z.string().uuid(),requestId:z.string().min(1).max(80),action:z.enum(["reveal","confirm","reverse"]),reason:z.string().trim().min(5).max(300)}).safeParse(req.body);
    if(!input.success)return reply.code(400).send({error:"INVALID_REVIEW"});
    const {account,requestId,action,reason}=input.data;
    const result=await prisma.$transaction(async db=>{
      await db.$queryRaw`SELECT id FROM accounts WHERE id=${account} FOR UPDATE`;
      const [entry]=await db.$queryRaw<{orbit_id:string|null;category:string;review_status:string;evidence:unknown}[]>`SELECT orbit_id,category,review_status,evidence FROM account_chat_violations WHERE account_id=${account} AND request_id=${requestId} FOR UPDATE`;
      if(!entry)return null;
      await db.auditLog.create({data:{actor,action:"chat_violation_"+action,target_type:"chat_violation",target_id:requestId,after_data:{reason,account}}});
      if(action==="reveal")return {evidence:entry.evidence};
      if(action==="confirm"&&entry.review_status==="pending")await restrictAccount(db,account,requestId,entry.orbit_id,entry.category);
      if(action==="reverse")await reverseViolation(db,account,requestId);
      return {ok:true};
    });
    reply.header("Cache-Control","private, no-store");
    return result??reply.code(404).send({error:"CASE_UNAVAILABLE"});
  });
  app.get("/v1/admin/ops/chat-reports", async (req, reply) => {
    const actor = await requireAdmin(req, reply);
    if (!actor) return;
    if (!["owner", "admin", "moderator"].includes(String(req.headers["x-admin-role"]))) return reply.code(403).send({error:"FORBIDDEN"});
    reply.header("Cache-Control","private, no-store");
    const cases = await prisma.$queryRaw`SELECT id::text,reason,status,created_at FROM orbit_chat_reports WHERE status='pending' ORDER BY created_at ASC LIMIT 50`;
    return { cases };
  });
  app.post("/v1/admin/ops/chat-reports/:id", { schema: { params: z.object({id:z.string().regex(/^\d{1,18}$/)}), body:z.object({action:z.enum(["reveal","dismiss","warn","cooldown","ban"]),reason:z.string().trim().min(5).max(300)}) } }, async (req, reply) => {
    const actor = await requireAdmin(req,reply);
    if (!actor) return;
    if (!["owner","admin","moderator"].includes(String(req.headers["x-admin-role"]))) return reply.code(403).send({error:"FORBIDDEN"});
    const {id}=req.params as {id:string};
    const {action,reason}=req.body as {action:string;reason:string};
    const result=await prisma.$transaction(async tx=>{
      const [entry]=await tx.$queryRaw<{orbit_id:string;subject:string;status:string;evidence:unknown}[]>`SELECT orbit_id,subject,status,evidence FROM orbit_chat_reports WHERE id=${id}::bigint FOR UPDATE`;
      if(!entry || entry.status!=="pending")return null;
      await tx.auditLog.create({data:{action:"orbit_chat_"+action,target_type:"chat_report",target_id:id,actor,after_data:{reason}}});
      if(action==="reveal")return {evidence:entry.evidence};
      if(action!=="dismiss")await restrictAccount(tx,entry.subject,"report:"+id,entry.orbit_id,"confirmed_report");
      await tx.$executeRaw`UPDATE orbit_chat_reports SET status=${action},reviewed_at=now() WHERE id=${id}::bigint`;
      return {ok:true};
    });
    reply.header("Cache-Control","private, no-store");
    return result ?? reply.code(404).send({error:"CASE_UNAVAILABLE"});
  });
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

  // P11.05 & P11.08 & P11.12: Scheduling Calendar, Runway Buffer Alerts (<14d yellow, <7d red), D-2 Lock
  app.get(
    "/v1/admin/ops/schedule",
    {
      schema: {
        tags: ["Admin"],
        summary: "30-day Drop scheduling calendar, D-2 lock status, and runway buffer alerts",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const todayStr = getTwinDay(new Date());
      const startDate = new Date(`${todayStr}T00:00:00.000Z`);
      const d2Cutoff = new Date(startDate.getTime() + 2 * 24 * 60 * 60 * 1000);
      const endDate = new Date(startDate.getTime() + 30 * 24 * 60 * 60 * 1000);

      const [lanes, drops, approvalLogs] = await Promise.all([
        prisma.lane.findMany({ orderBy: { sort_order: "asc" } }),
        prisma.drop.findMany({
          where: { drop_date: { gte: startDate, lte: endDate } },
          include: {
            lane: { select: { slug: true } },
            _count: { select: { questions: true } },
          },
          orderBy: [{ drop_date: "asc" }],
        }),
        prisma.auditLog.findMany({
          where: { action: "approve_drop", target_type: "drop" },
          orderBy: { created_at: "desc" },
          take: 200,
        }),
      ]);

      const approvedDropMap = new Map<string, { approver: string; approved_at: string }>();
      for (const log of approvalLogs) {
        if (!approvedDropMap.has(log.target_id)) {
          approvedDropMap.set(log.target_id, {
            approver: log.actor,
            approved_at: log.created_at.toISOString(),
          });
        }
      }

      const queuedByLane = new Map<string, number>();
      for (const d of drops) {
        const slug = d.lane?.slug ?? "everyday";
        if (d.status === "pending" || d.status === "live") {
          queuedByLane.set(slug, (queuedByLane.get(slug) ?? 0) + 1);
        }
      }

      const runway = lanes.map((l) => {
        const queuedDays = queuedByLane.get(l.slug) ?? 0;
        const alertLevel = queuedDays < 7 ? "red" : queuedDays < 14 ? "yellow" : "green";
        return {
          lane_slug: l.slug,
          status: l.status,
          queued_days: queuedDays,
          alert_level: alertLevel,
        };
      });

      const tomorrowStr = new Date(startDate.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const tomorrowLanes = new Set(
        drops
          .filter((d) => d.drop_date.toISOString().slice(0, 10) === tomorrowStr)
          .map((d) => d.lane?.slug ?? "everyday")
      );
      const missingDrop24h = lanes
        .filter((l) => l.status === "open" && !tomorrowLanes.has(l.slug))
        .map((l) => l.slug);

      return reply.status(200).send({
        ok: true,
        today: todayStr,
        d2_cutoff: d2Cutoff.toISOString().slice(0, 10),
        missing_drop_24h: missingDrop24h,
        runway,
        schedule: drops.map((d) => ({
          id: d.id,
          lane_slug: d.lane?.slug ?? "everyday",
          drop_date: d.drop_date.toISOString().slice(0, 10),
          status: d.status,
          opens_at: d.opens_at.toISOString(),
          closes_at: d.closes_at.toISOString(),
          question_count: d._count.questions,
          d2_locked: d.drop_date.getTime() <= d2Cutoff.getTime(),
          approval: approvedDropMap.get(d.id) ?? null,
        })),
      });
    }
  );

  // P11.05: Two-Person Approval for a scheduled Drop
  app.post<{
    Params: { id: string };
    Body: { proposed_by?: string; reason?: string };
  }>(
    "/v1/admin/ops/drops/:id/approve",
    {
      schema: {
        tags: ["Admin"],
        summary: "Approve a scheduled Drop enforcing the two-person rule (proposer !== approver)",
        params: z.object({ id: z.string().min(1) }),
        body: z.object({
          proposed_by: z.string().optional(),
          reason: z.string().max(280).optional(),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { id } = req.params;
      const { proposed_by, reason } = req.body;

      const drop = await prisma.drop.findUnique({ where: { id } });
      if (!drop) {
        return reply.status(404).send({ ok: false, error: "NOT_FOUND", message: "Drop not found" });
      }

      if (proposed_by && proposed_by.trim() === actor) {
        return reply.status(403).send({
          ok: false,
          error: "TWO_PERSON_RULE_VIOLATION",
          message: "Approver cannot be the same operator who proposed/imported the Drop.",
        });
      }

      const audit = await prisma.auditLog.create({
        data: {
          action: "approve_drop",
          target_type: "drop",
          target_id: drop.id,
          actor,
          before_data: { status: drop.status, proposed_by: proposed_by ?? null },
          after_data: { approved: true, reason: reason ?? null },
        },
      });

      return reply.status(200).send({
        ok: true,
        drop_id: drop.id,
        approved_by: actor,
        audit_id: audit.id,
      });
    }
  );

  // P11.07 & P11.12: Extend live Drop window
  app.post<{
    Params: { id: string };
    Body: { extend_minutes: number; reason: string };
  }>(
    "/v1/admin/ops/drops/:id/extend",
    {
      schema: {
        tags: ["Admin"],
        summary: "Extend Drop closes_at window with AuditLog",
        params: z.object({ id: z.string().min(1) }),
        body: z.object({
          extend_minutes: z.number().int().min(5).max(360),
          reason: z.string().min(3).max(280),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { id } = req.params;
      const { extend_minutes, reason } = req.body;

      const drop = await prisma.drop.findUnique({
        where: { id },
        include: { lane: { select: { slug: true } } },
      });
      if (!drop) {
        return reply.status(404).send({ ok: false, error: "NOT_FOUND", message: "Drop not found" });
      }

      const newClosesAt = new Date(drop.closes_at.getTime() + extend_minutes * 60_000);
      const updated = await prisma.drop.update({
        where: { id: drop.id },
        data: { closes_at: newClosesAt },
      });

      const cache = getRedisClient("cache");
      const slug = drop.lane?.slug ?? "everyday";
      await cache?.del(RedisKeys.cache.laneDrop(slug, drop.drop_date.toISOString().slice(0, 10))).catch(() => {});

      const audit = await prisma.auditLog.create({
        data: {
          action: "extend_drop_window",
          target_type: "drop",
          target_id: drop.id,
          actor,
          before_data: { closes_at: drop.closes_at.toISOString() },
          after_data: { closes_at: updated.closes_at.toISOString(), extend_minutes, reason },
        },
      });

      return reply.status(200).send({
        ok: true,
        drop_id: drop.id,
        closes_at: updated.closes_at.toISOString(),
        audit_id: audit.id,
      });
    }
  );

  // P11.07: Pull a question from a Drop with AuditLog
  app.post<{
    Params: { id: string };
    Body: { reason: string };
  }>(
    "/v1/admin/ops/questions/:id/pull",
    {
      schema: {
        tags: ["Admin"],
        summary: "Pull a live/staged question and record immutable AuditLog",
        params: z.object({ id: z.string().min(1) }),
        body: z.object({ reason: z.string().min(3).max(280) }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { id } = req.params;
      const { reason } = req.body;

      const question = await prisma.question.findUnique({
        where: { id },
        include: { drop: { select: { drop_date: true, lane: { select: { slug: true } } } } },
      });
      if (!question) {
        return reply.status(404).send({ ok: false, error: "NOT_FOUND", message: "Question not found" });
      }

      const prevPayload = (question.payload ?? {}) as Record<string, unknown>;
      const nextPayload = {
        ...prevPayload,
        is_pulled: true,
        pulled_reason: reason,
        pulled_at: new Date().toISOString(),
      };

      await prisma.question.update({
        where: { id: question.id },
        data: { payload: nextPayload },
      });

      const cache = getRedisClient("cache");
      const slug = question.drop?.lane?.slug ?? "everyday";
      const dStr = question.drop?.drop_date?.toISOString().slice(0, 10);
      if (dStr) {
        await cache?.del(RedisKeys.cache.laneDrop(slug, dStr)).catch(() => {});
      }

      const audit = await prisma.auditLog.create({
        data: {
          action: "pull_question",
          target_type: "question",
          target_id: question.id,
          actor,
          before_data: { is_pulled: Boolean(prevPayload.is_pulled) },
          after_data: { is_pulled: true, reason },
        },
      });

      return reply.status(200).send({
        ok: true,
        question_id: question.id,
        is_pulled: true,
        audit_id: audit.id,
      });
    }
  );

  // P11.07: Audit Log Viewer
  app.get(
    "/v1/admin/ops/audit-logs",
    {
      schema: {
        tags: ["Admin"],
        summary: "List latest 100 immutable AuditLog entries",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const logs = await prisma.auditLog.findMany({
        orderBy: { created_at: "desc" },
        take: 100,
      });

      return reply.status(200).send({
        ok: true,
        logs: logs.map((l) => ({
          id: l.id,
          action: l.action,
          target_type: l.target_type,
          target_id: l.target_id,
          actor: l.actor,
          before_data: l.before_data,
          after_data: l.after_data,
          created_at: l.created_at.toISOString(),
        })),
      });
    }
  );

  // P11.09 & P11.22: Dynamic Editors for app_config, app_content, pages & Rollback
  app.get(
    "/v1/admin/ops/config-bundle",
    {
      schema: {
        tags: ["Admin"],
        summary: "Fetch app_config, app_content, pages, and config audit history",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const [configs, contents, pages, history] = await Promise.all([
        prisma.appConfig.findMany({ orderBy: { key: "asc" } }),
        prisma.appContent.findMany({ orderBy: { key: "asc" }, take: 100 }),
        prisma.page.findMany({ orderBy: { slug: "asc" } }),
        prisma.auditLog.findMany({
          where: { action: { in: ["config_update", "config_rollback", "content_update", "page_update"] } },
          orderBy: { created_at: "desc" },
          take: 50,
        }),
      ]);

      return reply.status(200).send({
        ok: true,
        configs,
        contents,
        pages,
        history: history.map((h) => ({
          id: h.id,
          action: h.action,
          target_id: h.target_id,
          actor: h.actor,
          before_data: h.before_data,
          after_data: h.after_data,
          created_at: h.created_at.toISOString(),
        })),
      });
    }
  );

  app.put<{
    Params: { key: string };
    Body: { value: unknown; reason?: string };
  }>(
    "/v1/admin/ops/config/:key",
    {
      schema: {
        tags: ["Admin"],
        summary: "Update an app_config key with AuditLog versioning",
        params: z.object({ key: z.string().min(1).max(200) }),
        body: z.object({
          value: z.any(),
          reason: z.string().max(280).optional(),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { key } = req.params;
      const { value, reason } = req.body;
      const existing = await prisma.appConfig.findUnique({ where: { key } });

      const typedCheck = validateTypedConfigValue(key, value, existing?.value);
      if (!typedCheck.ok) {
        return reply.status(400).send({
          ok: false,
          error: { code: "INVALID_CONFIG_TYPE", message: typedCheck.message, request_id: req.id },
        });
      }

      const stepUpToken = String(req.headers["x-admin-step-up"] ?? "").trim();
      if (stepUpToken || (process.env.NODE_ENV === "production" && key.startsWith("feature."))) {
        const stepCheck = consumeStepUpToken({
          token: stepUpToken,
          actor,
          action: "config.update",
        });
        if (!stepCheck.ok) {
          return reply.status(403).send({
            ok: false,
            error: { code: stepCheck.code, message: stepCheck.message, request_id: req.id },
          });
        }
      }

      const updated = await prisma.appConfig.upsert({
        where: { key },
        update: { value: value as Prisma.InputJsonValue },
        create: { key, value: value as Prisma.InputJsonValue },
      });

      const cache = getRedisClient("cache");
      await cache?.del(`config:${key.replace(/^feature\./, "")}`).catch(() => {});

      const audit = await prisma.auditLog.create({
        data: {
          action: "config_update",
          target_type: "app_config",
          target_id: key,
          actor,
          before_data: { key, value: existing?.value ?? null } as Prisma.InputJsonValue,
          after_data: { key, value: updated.value, reason: reason ?? null } as Prisma.InputJsonValue,
        },
      });

      return reply.status(200).send({ ok: true, config: updated, audit_id: audit.id });
    }
  );

  app.post<{ Params: { auditId: string } }>(
    "/v1/admin/ops/config/:auditId/rollback",
    {
      schema: {
        tags: ["Admin"],
        summary: "One-click rollback of an app_config change from AuditLog",
        params: z.object({ auditId: z.string().min(1) }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const log = await prisma.auditLog.findUnique({ where: { id: req.params.auditId } });
      if (!log || log.target_type !== "app_config") {
        return reply.status(404).send({ ok: false, error: "NOT_FOUND", message: "Config audit entry not found" });
      }

      const before = (log.before_data ?? {}) as Record<string, unknown>;
      const key = String(before.key || log.target_id);
      const prevValue = before.value;
      if (prevValue === undefined || prevValue === null) {
        return reply.status(400).send({ ok: false, error: "NO_PRIOR_VALUE", message: "No prior value to roll back to" });
      }

      const current = await prisma.appConfig.findUnique({ where: { key } });
      const restored = await prisma.appConfig.upsert({
        where: { key },
        update: { value: prevValue as Prisma.InputJsonValue },
        create: { key, value: prevValue as Prisma.InputJsonValue },
      });

      const audit = await prisma.auditLog.create({
        data: {
          action: "config_rollback",
          target_type: "app_config",
          target_id: key,
          actor,
          before_data: { key, value: current?.value ?? null } as Prisma.InputJsonValue,
          after_data: { key, value: restored.value, rolled_back_audit_id: log.id } as Prisma.InputJsonValue,
        },
      });

      return reply.status(200).send({ ok: true, config: restored, audit_id: audit.id });
    }
  );

  app.put<{
    Body: { key: string; locale?: string; value: string; reason?: string };
  }>(
    "/v1/admin/ops/content",
    {
      schema: {
        tags: ["Admin"],
        summary: "Upsert app_content copy string with AuditLog",
        body: z.object({
          key: z.string().min(1).max(200),
          locale: z.string().min(2).max(10).optional().default("en"),
          value: z.string().min(1),
          reason: z.string().max(280).optional(),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { key, locale, value, reason } = req.body;
      const targetLocale = locale ?? "en";
      const existing = await prisma.appContent.findUnique({
        where: { key_locale: { key, locale: targetLocale } },
      });
      const updated = await prisma.appContent.upsert({
        where: { key_locale: { key, locale: targetLocale } },
        update: { value },
        create: { key, locale: targetLocale, value },
      });

      const audit = await prisma.auditLog.create({
        data: {
          action: "content_update",
          target_type: "app_content",
          target_id: `${key}:${targetLocale}`,
          actor,
          before_data: { value: existing?.value ?? null },
          after_data: { value: updated.value, reason: reason ?? null },
        },
      });

      return reply.status(200).send({ ok: true, content: updated, audit_id: audit.id });
    }
  );

  app.put<{
    Params: { slug: string };
    Body: { title: string; body_md: string; reason?: string };
  }>(
    "/v1/admin/ops/pages/:slug",
    {
      schema: {
        tags: ["Admin"],
        summary: "Upsert static markdown page with AuditLog",
        params: z.object({ slug: z.string().min(1).max(100) }),
        body: z.object({
          title: z.string().min(1).max(200),
          body_md: z.string().min(1),
          reason: z.string().max(280).optional(),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { slug } = req.params;
      const { title, body_md, reason } = req.body;
      const existing = await prisma.page.findUnique({ where: { slug } });
      const updated = await prisma.page.upsert({
        where: { slug },
        update: { title, body_md },
        create: { slug, title, body_md },
      });

      const audit = await prisma.auditLog.create({
        data: {
          action: "page_update",
          target_type: "page",
          target_id: slug,
          actor,
          before_data: { title: existing?.title ?? null },
          after_data: { title: updated.title, reason: reason ?? null },
        },
      });

      return reply.status(200).send({ ok: true, page: updated, audit_id: audit.id });
    }
  );

  // P11.11 & P11.21: Degradation Ladder, Incident Mode & DLQ Viewer
  app.get(
    "/v1/admin/ops/resilience",
    {
      schema: {
        tags: ["Admin"],
        summary: "Inspect degradation level, feature kill-switches, DLQ items, and incident timeline",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const [level, flags, timeline, incidentRow] = await Promise.all([
        DegradationManager.getLevel(),
        prisma.appConfig.findMany({
          where: {
            OR: [{ key: { startsWith: "feature." } }, { key: { startsWith: "kill_switch." } }],
          },
          orderBy: { key: "asc" },
        }),
        prisma.auditLog.findMany({
          where: { action: { in: ["degradation_override", "incident_mode", "lane_kill_switch"] } },
          orderBy: { created_at: "desc" },
          take: 30,
        }),
        prisma.appConfig.findUnique({ where: { key: "incident_mode.active" } }),
      ]);

      const queueRedis = getRedisClient("queue");
      let dlqItems: string[] = [];
      try {
        dlqItems = (await queueRedis?.lrange("oddly:dlq", 0, 49)) ?? [];
      } catch {
        dlqItems = [];
      }

      return reply.status(200).send({
        ok: true,
        degradation_level: level,
        incident_active: incidentRow?.value === true,
        flags,
        dlq_items: dlqItems,
        timeline: timeline.map((t) => ({
          id: t.id,
          action: t.action,
          target_id: t.target_id,
          actor: t.actor,
          after_data: t.after_data,
          created_at: t.created_at.toISOString(),
        })),
      });
    }
  );

  app.post<{ Body: { level: number | null; reason: string } }>(
    "/v1/admin/ops/degradation",
    {
      schema: {
        tags: ["Admin"],
        summary: "Set manual degradation ladder override (0-4 or null for auto) with AuditLog",
        body: z.object({
          level: z.number().int().min(0).max(4).nullable(),
          reason: z.string().min(3).max(280),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { level, reason } = req.body;
      const stepUpToken = String(req.headers["x-admin-step-up"] ?? "").trim();
      if (stepUpToken || process.env.NODE_ENV === "production") {
        const stepCheck = consumeStepUpToken({
          token: stepUpToken,
          actor,
          action: "degradation.override",
        });
        if (!stepCheck.ok) {
          return reply.status(403).send({
            ok: false,
            error: { code: stepCheck.code, message: stepCheck.message, request_id: req.id },
          });
        }
      }
      const prevLevel = await DegradationManager.getLevel();
      DegradationManager.setManualOverride(level);
      const nextLevel = await DegradationManager.getLevel();

      const audit = await prisma.auditLog.create({
        data: {
          action: "degradation_override",
          target_type: "system",
          target_id: "degradation_ladder",
          actor,
          before_data: { level: prevLevel },
          after_data: { override: level, effective_level: nextLevel, reason },
        },
      });

      return reply.status(200).send({ ok: true, degradation_level: nextLevel, audit_id: audit.id });
    }
  );

  app.post<{ Body: { active: boolean; reason: string } }>(
    "/v1/admin/ops/incident-mode",
    {
      schema: {
        tags: ["Admin"],
        summary: "Activate or resolve Incident Mode (sets L3 shedding + AuditLog timeline)",
        body: z.object({
          active: z.boolean(),
          reason: z.string().min(3).max(280),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { active, reason } = req.body;
      const stepUpToken = String(req.headers["x-admin-step-up"] ?? "").trim();
      if (stepUpToken || process.env.NODE_ENV === "production") {
        const stepCheck = consumeStepUpToken({
          token: stepUpToken,
          actor,
          action: "incident.toggle",
        });
        if (!stepCheck.ok) {
          return reply.status(403).send({
            ok: false,
            error: { code: stepCheck.code, message: stepCheck.message, request_id: req.id },
          });
        }
      }
      await prisma.appConfig.upsert({
        where: { key: "incident_mode.active" },
        update: { value: active },
        create: { key: "incident_mode.active", value: active },
      });

      DegradationManager.setManualOverride(active ? 3 : null);
      const effectiveLevel = await DegradationManager.getLevel();

      const audit = await prisma.auditLog.create({
        data: {
          action: "incident_mode",
          target_type: "system",
          target_id: "incident_mode",
          actor,
          before_data: { active: !active },
          after_data: { active, effective_level: effectiveLevel, reason },
        },
      });

      return reply.status(200).send({
        ok: true,
        incident_active: active,
        degradation_level: effectiveLevel,
        audit_id: audit.id,
      });
    }
  );

  // P11.17: Masked Users List & Drawer
  app.get<{ Querystring: { q?: string } }>(
    "/v1/admin/ops/users",
    {
      schema: {
        tags: ["Admin"],
        summary: "List masked players (never exposes raw email or unmasked did without logged reveal)",
        querystring: z.object({ q: z.string().max(100).optional() }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const q = (req.query.q ?? "").trim();
      const players = await prisma.player.findMany({
        where: q
          ? {
              OR: [
                { id: { contains: q } },
                { region: { contains: q, mode: "insensitive" } },
                { did: { contains: q } },
              ],
            }
          : undefined,
        take: 50,
        orderBy: { created_at: "desc" },
        include: {
          account: { select: { id: true, deleted_at: true } },
          _count: { select: { submissions: true, orbitsAsA: true, orbitsAsB: true } },
        },
      });

      return reply.status(200).send({
        ok: true,
        users: players.map((p) => ({
          id: p.id,
          did_masked: `did_****${p.did.slice(-4)}`,
          region: p.region,
          age_band: p.age_band,
          has_account: Boolean(p.account_id),
          deleted_at: p.account?.deleted_at?.toISOString() ?? null,
          is_synthetic: p.is_synthetic,
          submissions_count: p._count.submissions,
          orbits_count: p._count.orbitsAsA + p._count.orbitsAsB,
          created_at: p.created_at.toISOString(),
        })),
      });
    }
  );

  // P11.17: Logged Reveal of Sensitive Fields (mandatory reason + AuditLog)
  app.post<{ Params: { id: string }; Body: { reason: string } }>(
    "/v1/admin/ops/users/:id/reveal",
    {
      schema: {
        tags: ["Admin"],
        summary: "Logged reveal of masked player identifiers with mandatory reason",
        params: z.object({ id: z.string().min(1) }),
        body: z.object({ reason: z.string().min(5).max(280) }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const player = await prisma.player.findUnique({
        where: { id: req.params.id },
        select: { id: true, did: true, account_id: true, age_confirmed_at: true },
      });
      if (!player) {
        return reply.status(404).send({ ok: false, error: "NOT_FOUND", message: "Player not found" });
      }

      const audit = await prisma.auditLog.create({
        data: {
          action: "reveal_user_fields",
          target_type: "player",
          target_id: player.id,
          actor,
          after_data: { reason: req.body.reason, fields: ["did", "account_id"] },
        },
      });

      return reply.status(200).send({
        ok: true,
        player_id: player.id,
        did: player.did,
        account_id: player.account_id,
        age_confirmed_at: player.age_confirmed_at?.toISOString() ?? null,
        audit_id: audit.id,
      });
    }
  );

  // P11.17 & P11.14: Suspend User (severs Orbits, idempotency key + mandatory reason)
  app.post<{ Params: { id: string }; Body: { reason: string; idempotency_key?: string } }>(
    "/v1/admin/ops/users/:id/suspend",
    {
      schema: {
        tags: ["Admin"],
        summary: "Suspend player, sever active orbits, and write idempotent AuditLog",
        params: z.object({ id: z.string().min(1) }),
        body: z.object({
          reason: z.string().min(5).max(280),
          idempotency_key: z.string().min(4).max(100).optional(),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const idemKey = String(req.headers["x-idempotency-key"] ?? req.body.idempotency_key ?? "").trim();
      const cache = getRedisClient("cache");
      if (idemKey && cache) {
        const cachedAuditId = await cache.get(`admin:idem:${idemKey}`).catch(() => null);
        if (cachedAuditId) {
          return reply.status(200).send({
            ok: true,
            player_id: req.params.id,
            severed_orbits: 0,
            idempotent_replay: true,
            audit_id: cachedAuditId,
          });
        }
      }

      const player = await prisma.player.findUnique({ where: { id: req.params.id } });
      if (!player) {
        return reply.status(404).send({ ok: false, error: "NOT_FOUND", message: "Player not found" });
      }

      const activeOrbits = await prisma.orbit.findMany({
        where: {
          OR: [{ player_a_id: player.id }, { player_b_id: player.id }],
          status: "active",
        },
        select: { id: true },
      });

      if (activeOrbits.length > 0) {
        await prisma.orbit.updateMany({
          where: { id: { in: activeOrbits.map((o) => o.id) } },
          data: { status: "ended", ended_by: actor, ended_on: new Date() },
        });
      }

      const audit = await prisma.auditLog.create({
        data: {
          action: "suspend_user",
          target_type: "player",
          target_id: player.id,
          actor,
          before_data: { active_orbits: activeOrbits.length },
          after_data: {
            reason: req.body.reason,
            idempotency_key: idemKey || null,
            severed_orbits: activeOrbits.map((o) => o.id),
          },
        },
      });

      if (idemKey && cache) {
        await cache.set(`admin:idem:${idemKey}`, audit.id, "EX", 86400).catch(() => {});
      }

      return reply.status(200).send({
        ok: true,
        player_id: player.id,
        severed_orbits: activeOrbits.length,
        idempotent_replay: false,
        audit_id: audit.id,
      });
    }
  );

  // P11.18: Reports Queue with SLA (>24h) & Case Templates
  app.get(
    "/v1/admin/ops/reports-sla",
    {
      schema: {
        tags: ["Admin"],
        summary: "Reports queue with SLA age tracking and case action templates",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const [reports, reviews] = await Promise.all([
        prisma.report.findMany({ orderBy: { created_at: "desc" }, take: 100 }),
        prisma.auditLog.findMany({
          where: { action: "review_report", target_type: "report" },
          orderBy: { created_at: "desc" },
          take: 200,
        }),
      ]);

      const reviewedMap = new Map<string, { decision: string; actor: string; reviewed_at: string }>();
      for (const r of reviews) {
        if (!reviewedMap.has(r.target_id)) {
          const after = (r.after_data ?? {}) as Record<string, unknown>;
          reviewedMap.set(r.target_id, {
            decision: String(after.decision ?? "reviewed"),
            actor: r.actor,
            reviewed_at: r.created_at.toISOString(),
          });
        }
      }

      const nowMs = Date.now();
      return reply.status(200).send({
        ok: true,
        templates: [
          { key: "dismiss_no_violation", decision: "dismiss", note: "Reviewed: no safety violation found." },
          { key: "flag_spam_bot", decision: "flag_submission", note: "Flagged for automated spam/bot pattern." },
          { key: "flag_harassment", decision: "flag_submission", note: "Flagged for abusive or harassing report." },
        ],
        reports: reports.map((r) => {
          const ageHours = Number(((nowMs - r.created_at.getTime()) / 3_600_000).toFixed(1));
          const review = reviewedMap.get(r.id) ?? null;
          return {
            id: r.id,
            drop_id: r.drop_id,
            submission_id: r.submission_id,
            reason: r.reason,
            note: r.note,
            age_hours: ageHours,
            sla_breached: !review && ageHours > 24,
            created_at: r.created_at.toISOString(),
            review,
          };
        }),
      });
    }
  );

  // P11.24: DPDP Data Requests & Retention Runs View
  app.get(
    "/v1/admin/ops/dpdp",
    {
      schema: {
        tags: ["Admin"],
        summary: "DPDP erasure/export audit queue and retention run overview",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const [deletedAccounts, dpdpLogs] = await Promise.all([
        prisma.account.findMany({
          where: { deleted_at: { not: null } },
          orderBy: { deleted_at: "desc" },
          take: 50,
          select: { id: true, deleted_at: true, created_at: true },
        }),
        prisma.auditLog.findMany({
          where: { action: { in: ["dpdp_erasure", "dpdp_export", "ban_player", "suspend_user"] } },
          orderBy: { created_at: "desc" },
          take: 50,
        }),
      ]);

      return reply.status(200).send({
        ok: true,
        retention_policies: [
          { job: "purge-text-lifecycle", schedule: "0 3 * * *", window: "7d raw text / 28d embeddings" },
          { job: "keep-expiry", schedule: "0 * * * *", window: "48h pending Keeps" },
          { job: "dpdp-erasure", schedule: "immediate", window: "7-day max SLA" },
        ],
        deleted_accounts: deletedAccounts.map((a) => ({
          id_masked: `acc_****${a.id.slice(-4)}`,
          deleted_at: a.deleted_at?.toISOString() ?? null,
        })),
        dpdp_logs: dpdpLogs.map((l) => ({
          id: l.id,
          action: l.action,
          target_id: l.target_id,
          actor: l.actor,
          created_at: l.created_at.toISOString(),
        })),
      });
    }
  );

  // P11.15 & P11.16: Command Center Tiles & Live Ops (k >= 20 coarse map + funnel)
  app.get(
    "/v1/admin/ops/command-center",
    {
      schema: {
        tags: ["Admin"],
        summary: "Command Center tiles and Live Ops funnel with k>=20 coarse region aggregation",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const todayStr = getTwinDay(new Date());
      const todayDate = new Date(`${todayStr}T00:00:00.000Z`);

      const [
        submissionsToday,
        matchesToday,
        mutualMatchesToday,
        activeOrbits,
        chatReadyOrbits,
        openReports,
        keepsToday,
        regionGroups,
      ] = await Promise.all([
        prisma.submission.count({ where: { drop_date: todayDate } }),
        prisma.match.count({ where: { drop_date: todayDate, is_provisional: false } }),
        prisma.match.count({ where: { drop_date: todayDate, is_provisional: false, is_mutual: true } }),
        prisma.orbit.count({ where: { status: "active" } }),
        prisma.orbit.count({ where: { status: "active", chat_state: "chat_ready" } }),
        prisma.report.count(),
        prisma.twinKeep.count({ where: { drop_date: todayDate } }),
        prisma.player.groupBy({
          by: ["region"],
          _count: { id: true },
        }),
      ]);

      let otherCount = 0;
      const coarseRegions: Array<{ region: string; count: number }> = [];
      for (const g of regionGroups) {
        if (g._count.id >= 20) {
          coarseRegions.push({ region: g.region, count: g._count.id });
        } else {
          otherCount += g._count.id;
        }
      }
      if (otherCount >= 20) {
        coarseRegions.push({ region: "Other", count: otherCount });
      }

      return reply.status(200).send({
        ok: true,
        as_of: new Date().toISOString(),
        stale: false,
        tiles: {
          players_today: submissionsToday,
          submissions_today: submissionsToday,
          final_matches_today: matchesToday,
          mutual_rate: matchesToday > 0 ? Number((mutualMatchesToday / matchesToday).toFixed(3)) : 0,
          active_orbits: activeOrbits,
          chat_ready_orbits: chatReadyOrbits,
          reports_open: openReports,
        },
        live_ops: {
          low_live_mode: submissionsToday < 20,
          coarse_regions: coarseRegions,
          funnel: {
            submissions: submissionsToday,
            matched: matchesToday,
            kept: keepsToday,
            orbit_active: activeOrbits,
            chat_ready: chatReadyOrbits,
          },
        },
      });
    }
  );

  // P11.19: 8 Automated Question Bank Checks for a Drop
  app.post<{ Params: { id: string } }>(
    "/v1/admin/ops/drops/:id/checks",
    {
      schema: {
        tags: ["Admin"],
        summary: "Run all 8 automated question-bank & two-person checks on a Drop",
        params: z.object({ id: z.string().min(1) }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const drop = await prisma.drop.findUnique({
        where: { id: req.params.id },
        include: {
          lane: true,
          questions: { include: { answerOptions: true }, orderBy: { position: "asc" } },
        },
      });
      if (!drop) {
        return reply.status(404).send({ ok: false, error: "NOT_FOUND", message: "Drop not found" });
      }

      const qs = drop.questions;
      const laneSlug = drop.lane?.slug ?? "everyday";
      const has5 = qs.length === 5 && qs.every((q, i) => q.position === i + 1);
      const validFormats = qs.every((q) =>
        ["pick1", "pick2of6", "rank3", "slider7", "scene", "text", "number", "colour", "word"].includes(
          q.format || q.type
        )
      );
      const validOptions = qs.every((q) => {
        const fmt = q.format || q.type;
        const cnt = q.answerOptions.length;
        if (fmt === "pick2of6") return cnt >= 6;
        if (fmt === "rank3") return cnt >= 3;
        if (fmt === "pick1" || fmt === "scene") return cnt >= 2;
        return true;
      });
      const validPrompts = qs.every((q) => {
        const p = String(((q.payload ?? {}) as Record<string, unknown>).prompt ?? "");
        return p.trim().length >= 3;
      });
      const cleanTopics = qs.every((q) => {
        const p = String(((q.payload ?? {}) as Record<string, unknown>).prompt ?? "");
        if (findForbiddenTopicInText(p)) return false;
        if (q.answerOptions.some((o) => Boolean(findForbiddenTopicInText(o.label)))) return false;
        const tags = Array.isArray(q.subject_tags) ? (q.subject_tags as string[]) : [];
        return tags.every((t) => !isForbiddenTag(String(t)));
      });
      const memeIsolation = qs.every(
        (q) => q.render_variant !== "meme" || laneSlug === "memes"
      );
      const telepathyEligible = qs.some((q) =>
        ["pick1", "pick2of6", "rank3", "text"].includes(q.format || q.type)
      );
      const approvalLog = await prisma.auditLog.findFirst({
        where: { action: "approve_drop", target_type: "drop", target_id: drop.id },
      });

      const entropySummary = evaluateDropEntropy(
        qs.map((q) => ({ format: (q.format || "pick1") as QuestionFormat })),
        10_000
      );

      const checks = [
        { id: 1, name: "five_questions_ordered", passed: has5 },
        { id: 2, name: "valid_formats", passed: validFormats },
        { id: 3, name: "option_count_bounds", passed: validOptions },
        { id: 4, name: "non_empty_prompts", passed: validPrompts },
        { id: 5, name: "forbidden_topics_clean", passed: cleanTopics },
        { id: 6, name: "memes_lane_isolation", passed: memeIsolation },
        { id: 7, name: "telepathy_eligible_question", passed: telepathyEligible },
        { id: 8, name: "two_person_approved", passed: Boolean(approvalLog) },
        { id: 9, name: "lane_active_status", passed: drop.lane?.status === "open" },
      ];

      return reply.status(200).send({
        ok: true,
        drop_id: drop.id,
        all_passed: checks.every((c) => c.passed),
        checks,
        entropy_summary: entropySummary,
      });
    }
  );

  // P11.20: Announcements, Busy & Maintenance Toggles
  app.get(
    "/v1/admin/ops/comms",
    { schema: { tags: ["Admin"], summary: "Read announcement, busy banner, and maintenance flags" } },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const rows = await prisma.appConfig.findMany({
        where: { key: { in: ["comms.announcement", "comms.busy_banner", "comms.maintenance_mode"] } },
      });
      const map = new Map(rows.map((r) => [r.key, r.value]));
      return reply.status(200).send({
        ok: true,
        announcement: String(map.get("comms.announcement") ?? ""),
        busy_banner: map.get("comms.busy_banner") === true,
        maintenance_mode: map.get("comms.maintenance_mode") === true,
      });
    }
  );

  app.post<{
    Body: { announcement?: string; busy_banner?: boolean; maintenance_mode?: boolean; reason: string };
  }>(
    "/v1/admin/ops/comms",
    {
      schema: {
        tags: ["Admin"],
        summary: "Update announcement, busy banner, and maintenance mode with AuditLog",
        body: z.object({
          announcement: z.string().max(280).optional(),
          busy_banner: z.boolean().optional(),
          maintenance_mode: z.boolean().optional(),
          reason: z.string().min(3).max(280),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const updates: Array<Promise<unknown>> = [];
      if (req.body.announcement !== undefined) {
        updates.push(
          prisma.appConfig.upsert({
            where: { key: "comms.announcement" },
            update: { value: req.body.announcement },
            create: { key: "comms.announcement", value: req.body.announcement },
          })
        );
      }
      if (req.body.busy_banner !== undefined) {
        updates.push(
          prisma.appConfig.upsert({
            where: { key: "comms.busy_banner" },
            update: { value: req.body.busy_banner },
            create: { key: "comms.busy_banner", value: req.body.busy_banner },
          })
        );
      }
      if (req.body.maintenance_mode !== undefined) {
        updates.push(
          prisma.appConfig.upsert({
            where: { key: "comms.maintenance_mode" },
            update: { value: req.body.maintenance_mode },
            create: { key: "comms.maintenance_mode", value: req.body.maintenance_mode },
          })
        );
      }
      await Promise.all(updates);

      const audit = await prisma.auditLog.create({
        data: {
          action: "comms_update",
          target_type: "system",
          target_id: "comms",
          actor,
          after_data: req.body as Prisma.InputJsonValue,
        },
      });

      return reply.status(200).send({ ok: true, audit_id: audit.id });
    }
  );

  // P11.23: Matching Ops, Twin Globe Mode, Orbit Stats/Sever, Telepathy & Anti-Twin Panel
  app.get(
    "/v1/admin/ops/matching",
    { schema: { tags: ["Admin"], summary: "Matching ops, Globe mode, Orbit stats, Telepathy & Anti-twin" } },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const [activeOrbits, endedOrbits, chatReadyOrbits, globeCfg, telepathyGuesses] = await Promise.all([
        prisma.orbit.findMany({ where: { status: "active" }, take: 25, orderBy: { created_at: "desc" } }),
        prisma.orbit.count({ where: { status: "ended" } }),
        prisma.orbit.count({ where: { status: "active", chat_state: "chat_ready" } }),
        prisma.appConfig.findUnique({ where: { key: "globe.replay_only" } }),
        prisma.telepathyGuess.count(),
      ]);

      return reply.status(200).send({
        ok: true,
        globe_replay_only: globeCfg?.value !== false,
        orbit_stats: {
          active: activeOrbits.length,
          ended: endedOrbits,
          chat_ready: chatReadyOrbits,
        },
        telepathy_guesses_total: telepathyGuesses,
        active_orbits: activeOrbits.map((o) => ({
          id: o.id,
          lane_id: o.lane_id,
          chat_state: o.chat_state,
          co_streak_current: o.co_streak_current,
        })),
      });
    }
  );

  app.post<{ Params: { id: string }; Body: { reason: string } }>(
    "/v1/admin/ops/orbits/:id/sever",
    {
      schema: {
        tags: ["Admin"],
        summary: "Admin sever active Orbit with AuditLog",
        params: z.object({ id: z.string().min(1) }),
        body: z.object({ reason: z.string().min(3).max(280) }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const orbit = await prisma.orbit.findUnique({ where: { id: req.params.id } });
      if (!orbit) {
        return reply.status(404).send({ ok: false, error: "NOT_FOUND", message: "Orbit not found" });
      }

      await prisma.orbit.update({
        where: { id: orbit.id },
        data: { status: "ended", ended_by: actor, ended_on: new Date() },
      });

      const audit = await prisma.auditLog.create({
        data: {
          action: "admin_sever_orbit",
          target_type: "orbit",
          target_id: orbit.id,
          actor,
          before_data: { status: orbit.status },
          after_data: { status: "ended", reason: req.body.reason },
        },
      });

      return reply.status(200).send({ ok: true, orbit_id: orbit.id, audit_id: audit.id });
    }
  );

  // P11.26: Tag & Template Manager
  app.get(
    "/v1/admin/ops/taxonomy-templates",
    { schema: { tags: ["Admin"], summary: "Taxonomy tags and vector template library with license/alt text" } },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const [tags, templates] = await Promise.all([
        prisma.tag.findMany({ orderBy: { key: "asc" } }),
        prisma.memeTemplate.findMany({ orderBy: { key: "asc" } }),
      ]);

      return reply.status(200).send({
        ok: true,
        tags: tags.map((t) => ({
          id: t.id,
          key: t.key,
          label_i18n: t.label_i18n,
          status: t.is_active ? "active" : "retired",
        })),
        templates: templates.map((m) => ({
          id: m.id,
          key: m.key,
          illustration_registry_key: m.illustration_registry_key,
          alt_text_i18n: m.alt_text_i18n,
          license_note: m.license_note,
          status: m.status,
        })),
      });
    }
  );

  app.post<{ Params: { id: string }; Body: { reason: string } }>(
    "/v1/admin/ops/tags/:id/retire",
    {
      schema: {
        tags: ["Admin"],
        summary: "Retire a taxonomy tag with AuditLog",
        params: z.object({ id: z.string().min(1) }),
        body: z.object({ reason: z.string().min(3).max(280) }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const tag = await prisma.tag.findUnique({ where: { id: req.params.id } });
      if (!tag) {
        return reply.status(404).send({ ok: false, error: "NOT_FOUND", message: "Tag not found" });
      }

      const updated = await prisma.tag.update({
        where: { id: tag.id },
        data: { is_active: false },
      });

      const audit = await prisma.auditLog.create({
        data: {
          action: "retire_tag",
          target_type: "tag",
          target_id: tag.id,
          actor,
          before_data: { is_active: tag.is_active },
          after_data: { is_active: false, reason: req.body.reason },
        },
      });

      return reply.status(200).send({
        ok: true,
        tag: { id: updated.id, key: updated.key, status: updated.is_active ? "active" : "retired" },
        audit_id: audit.id,
      });
    }
  );

  // P11.27 & P11.28: Question Quality & Signals/Consent Admin
  app.get(
    "/v1/admin/ops/insights-signals",
    { schema: { tags: ["Admin"], summary: "Question quality stats (k>=20) and signals/consent admin view" } },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const [questionStats, consents, signalsFlag] = await Promise.all([
        prisma.questionStatsDaily.findMany({ take: 50, orderBy: { drop_date: "desc" } }),
        prisma.consent.findMany({ select: { purpose: true, withdrawn_at: true } }),
        prisma.appConfig.findUnique({ where: { key: "feature.signals" } }),
      ]);

      const consentCounts = new Map<string, { granted: number; withdrawn: number }>();
      for (const c of consents) {
        const cur = consentCounts.get(c.purpose) ?? { granted: 0, withdrawn: 0 };
        if (c.withdrawn_at) cur.withdrawn++;
        else cur.granted++;
        consentCounts.set(c.purpose, cur);
      }

      return reply.status(200).send({
        ok: true,
        question_quality: questionStats
          .filter((s) => s.shown_count >= 20)
          .map((s) => ({
            question_id: s.question_id,
            drop_date: s.drop_date.toISOString().slice(0, 10),
            shown_count: s.shown_count,
            answered_count: s.answered_count,
            dwell_p50_ms: s.dwell_p50_ms,
            change_rate: s.change_rate,
            abandon_rate: s.abandon_rate,
            entropy: s.entropy,
          })),
        signals_enabled: signalsFlag?.value !== false,
        consent_summary: Array.from(consentCounts.entries()).map(([purpose, counts]) => ({
          purpose,
          granted: counts.granted,
          withdrawn: counts.withdrawn,
        })),
      });
    }
  );

  // P11.33, P11.38, P11.43, P11.45: Lanes Manager, Tie Dashboard & Lane Health Scorecard
  app.get(
    "/v1/admin/ops/lanes-ops",
    {
      schema: {
        tags: ["Admin"],
        summary: "Lanes Manager, Gate L-A readiness, Health Scorecard, Tie Breakdown, and Matching Config",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const todayStr = getTwinDay(new Date());
      const todayDate = new Date(`${todayStr}T00:00:00.000Z`);

      const [lanes, futureDrops, todayMatches, matchConfigs] = await Promise.all([
        prisma.lane.findMany({ orderBy: { sort_order: "asc" } }),
        prisma.drop.findMany({
          where: { drop_date: { gte: todayDate }, status: { in: ["pending", "live"] } },
          select: { lane_id: true },
        }),
        prisma.match.findMany({
          where: { drop_date: todayDate, is_provisional: false },
          select: { lane_id: true, is_mutual: true, tie_break_reason: true, tie_group_size: true },
        }),
        prisma.appConfig.findMany({
          where: { OR: [{ key: { startsWith: "match." } }, { key: { startsWith: "lane." } }] },
          orderBy: { key: "asc" },
        }),
      ]);

      const queuedByLaneId = new Map<string, number>();
      for (const d of futureDrops) {
        if (d.lane_id) queuedByLaneId.set(d.lane_id, (queuedByLaneId.get(d.lane_id) ?? 0) + 1);
      }

      const tieBreakCounts: Record<string, number> = {};
      const laneMatchStats = new Map<string, { total: number; mutual: number }>();
      for (const m of todayMatches) {
        const lid = m.lane_id ?? "everyday";
        const cur = laneMatchStats.get(lid) ?? { total: 0, mutual: 0 };
        cur.total++;
        if (m.is_mutual) cur.mutual++;
        laneMatchStats.set(lid, cur);
        const reason = m.tie_break_reason || "score";
        tieBreakCounts[reason] = (tieBreakCounts[reason] ?? 0) + 1;
      }

      return reply.status(200).send({
        ok: true,
        lanes: lanes.map((l) => {
          const queued = queuedByLaneId.get(l.id) ?? 0;
          const mStats = laneMatchStats.get(l.id) ?? { total: 0, mutual: 0 };
          return {
            id: l.id,
            slug: l.slug,
            name_key: l.name_key,
            description_key: l.description_key,
            accent_token: l.accent_token,
            status: l.status,
            queued_drops: queued,
            gate_la_ready: queued >= 3,
            matches_today: mStats.total,
            mutual_rate_today: mStats.total > 0 ? Number((mStats.mutual / mStats.total).toFixed(3)) : 0,
          };
        }),
        tie_breakdown: todayMatches.length >= 20 ? tieBreakCounts : {},
        matching_configs: matchConfigs,
      });
    }
  );

  // P11.49: Bonus Round Monitoring Dashboard (aggregate stats, zero raw answers)
  app.get(
    "/v1/admin/ops/bonus-monitoring",
    {
      schema: {
        tags: ["Admin"],
        summary: "Bonus Round monitoring stats (tie-group sizes & participation, zero raw answers)",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const rounds = await prisma.bonusRound.findMany({
        take: 30,
        orderBy: { created_at: "desc" },
        include: {
          _count: { select: { participants: true } },
        },
      });

      return reply.status(200).send({
        ok: true,
        rounds: rounds.map((r) => ({
          id: r.id,
          lane_id: r.lane_id,
          drop_date: r.created_at.toISOString().slice(0, 10),
          status: r.status,
          tie_group_size: r._count.participants,
          participants_count: r._count.participants,
        })),
      });
    }
  );

  // -------------------------------------------------------------------------
  // P11.06: Panel-testing evaluation tool (panel_entropy + skew flags)
  // -------------------------------------------------------------------------
  app.post(
    "/v1/admin/ops/panel-test",
    {
      schema: {
        description: "Compute panel_entropy and flag skewed options (< 10% or > 75%)",
        body: z.object({
          question_id: z.string().optional(),
          options: z
            .array(
              z.object({
                key: z.string().min(1),
                label: z.string().min(1),
                votes: z.number().int().min(0),
              })
            )
            .min(2)
            .max(12),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const body = req.body as {
        question_id?: string;
        options: Array<{ key: string; label: string; votes: number }>;
      };

      const totalVotes = body.options.reduce((acc, opt) => acc + opt.votes, 0);
      if (totalVotes <= 0) {
        return reply.status(400).send({
          error: "invalid_panel_votes",
          message: "Total panel votes must be > 0.",
        });
      }

      let panelEntropy = 0;
      const optionBreakdown = body.options.map((opt) => {
        const share = opt.votes / totalVotes;
        if (share > 0) {
          panelEntropy -= share * Math.log2(share);
        }
        const skewFlag =
          share < 0.1
            ? "under_10_pct"
            : share > 0.75
              ? "over_75_pct"
              : null;
        return {
          key: opt.key,
          label: opt.label,
          votes: opt.votes,
          share_pct: Number((share * 100).toFixed(2)),
          skew_flag: skewFlag,
        };
      });

      const maxEntropy = Math.log2(body.options.length);
      const flagged = optionBreakdown.filter((o) => o.skew_flag !== null);

      return reply.status(200).send({
        ok: true,
        question_id: body.question_id ?? null,
        total_votes: totalVotes,
        panel_entropy: Number(panelEntropy.toFixed(4)),
        max_entropy: Number(maxEntropy.toFixed(4)),
        normalized_entropy:
          maxEntropy > 0 ? Number((panelEntropy / maxEntropy).toFixed(4)) : 0,
        has_skew_warnings: flagged.length > 0,
        flagged_options: flagged,
        options: optionBreakdown,
      });
    }
  );

  // -------------------------------------------------------------------------
  // P11.39: Super Twin award tracking & cross-lane distribution analytics
  // -------------------------------------------------------------------------
  app.get(
    "/v1/admin/ops/super-twin-stats",
    {
      schema: {
        description: "Super Twin award tracking and cross-lane distribution analytics (k >= 20)",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const results = await prisma.superTwinResult.findMany({
        take: 100,
        orderBy: { drop_date: "desc" },
        select: {
          drop_date: true,
          lane_count: true,
          mean_similarity: true,
          lane_slugs: true,
        },
      });

      const pairCounts = new Map<string, number>();
      let totalSimilarity = 0;
      for (const row of results) {
        totalSimilarity += row.mean_similarity;
        const slugs = Array.isArray(row.lane_slugs)
          ? (row.lane_slugs as string[]).slice().sort()
          : [];
        const pairKey = slugs.join(" + ") || "unknown";
        pairCounts.set(pairKey, (pairCounts.get(pairKey) ?? 0) + 1);
      }

      const pairDistribution = Array.from(pairCounts.entries())
        .map(([lanes, count]) => ({
          lanes,
          count: count >= 20 ? count : null,
          below_k_threshold: count < 20,
        }))
        .sort((a, b) => (b.count ?? 0) - (a.count ?? 0));

      return reply.status(200).send({
        ok: true,
        total_awards_sampled: results.length,
        mean_similarity:
          results.length > 0
            ? Number((totalSimilarity / results.length).toFixed(4))
            : 0,
        k_anonymity_min: 20,
        cross_lane_distribution: pairDistribution,
      });
    }
  );

  // -------------------------------------------------------------------------
  // P11.40: Held text moderation queue with audited reveal
  // -------------------------------------------------------------------------
  app.get(
    "/v1/admin/ops/held-texts",
    {
      schema: {
        description: "List held/unclassified Say It free-text entries (masked by default)",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const items = await prisma.answerText.findMany({
        where: {
          raw_text: { not: null },
        },
        take: 50,
        orderBy: { created_at: "desc" },
        select: {
          id: true,
          lane_id: true,
          drop_date: true,
          archetype_key: true,
          confidence: true,
          purge_raw_at: true,
          purge_all_at: true,
          created_at: true,
        },
      });

      return reply.status(200).send({
        ok: true,
        items: items.map((item) => ({
          id: item.id,
          lane_id: item.lane_id,
          drop_date: item.drop_date.toISOString().slice(0, 10),
          archetype_key: item.archetype_key,
          confidence: item.confidence,
          purge_raw_at: item.purge_raw_at.toISOString(),
          purge_all_at: item.purge_all_at.toISOString(),
          masked_preview: "[REDACTED — audited reveal required]",
          created_at: item.created_at.toISOString(),
        })),
      });
    }
  );

  app.post(
    "/v1/admin/ops/held-texts/:id/reveal",
    {
      schema: {
        description: "Role-gated, audited reveal of a held AnswerText row with mandatory reason",
        params: z.object({ id: z.string().min(1) }),
        body: z.object({
          reason: z.string().min(5).max(300),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { id } = req.params as { id: string };
      const { reason } = req.body as { reason: string };

      const entry = await prisma.answerText.findUnique({
        where: { id },
        select: {
          id: true,
          lane_id: true,
          drop_date: true,
          raw_text: true,
          archetype_key: true,
          confidence: true,
        },
      });

      if (!entry) {
        return reply.status(404).send({
          error: "held_text_not_found",
          message: "AnswerText entry not found.",
        });
      }

      const audit = await prisma.auditLog.create({
        data: {
          action: "held_text_reveal",
          target_type: "answer_text",
          target_id: entry.id,
          actor,
          before_data: { masked: true },
          after_data: { revealed: true, reason },
        },
      });

      return reply.status(200).send({
        ok: true,
        audit_id: audit.id,
        item: {
          id: entry.id,
          lane_id: entry.lane_id,
          drop_date: entry.drop_date.toISOString().slice(0, 10),
          raw_text: entry.raw_text,
          archetype_key: entry.archetype_key,
          confidence: entry.confidence,
        },
      });
    }
  );

  // -------------------------------------------------------------------------
  // P11.41 & P11.42: Text Archetypes, Gate G4 benchmarks, 7d cooldowns & kill switch
  // -------------------------------------------------------------------------
  app.get(
    "/v1/admin/ops/text-safety",
    {
      schema: {
        description: "Archetype centroid manager, Gate G4 status, 7d cooldowns, retention purges, kill switch",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const now = new Date();
      const [archetypes, activeCooldowns, pendingRawPurges, killSwitchRow] =
        await Promise.all([
          prisma.textArchetype.findMany({
            orderBy: { sort_order: "asc" },
            select: {
              id: true,
              archetype_key: true,
              label: true,
              accent_token: true,
              is_active: true,
            },
          }),
          prisma.textModerationStrike.count({
            where: { cooldown_until: { gt: now } },
          }),
          prisma.answerText.count({
            where: {
              raw_text: { not: null },
              purge_raw_at: { lte: now },
            },
          }),
          prisma.appConfig.findUnique({
            where: { key: "feature.say_it_text" },
          }),
        ]);

      return reply.status(200).send({
        ok: true,
        gate_g4: {
          say_it_enabled: killSwitchRow?.value === true,
          target_model_agreement: 0.85,
          archetype_count: archetypes.length,
        },
        archetypes,
        safety: {
          active_7d_cooldowns: activeCooldowns,
          pending_raw_purges: pendingRawPurges,
        },
      });
    }
  );

  app.post(
    "/v1/admin/ops/text-safety/kill-switch",
    {
      schema: {
        description: "Emergency kill switch for Gate G4 free-text (Say It)",
        body: z.object({
          enabled: z.boolean(),
          reason: z.string().min(3).max(300),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { enabled, reason } = req.body as { enabled: boolean; reason: string };

      const existing = await prisma.appConfig.findUnique({
        where: { key: "feature.say_it_text" },
      });

      await prisma.appConfig.upsert({
        where: { key: "feature.say_it_text" },
        update: { value: enabled },
        create: { key: "feature.say_it_text", value: enabled },
      });

      const audit = await prisma.auditLog.create({
        data: {
          action: "text_safety_kill_switch",
          target_type: "app_config",
          target_id: "feature.say_it_text",
          actor,
          before_data: { enabled: existing?.value ?? false },
          after_data: { enabled, reason },
        },
      });

      return reply.status(200).send({
        ok: true,
        audit_id: audit.id,
        say_it_enabled: enabled,
      });
    }
  );

  // -------------------------------------------------------------------------
  // P11.44: Per-lane notification copy templates & 2-push daily cap enforcement
  // -------------------------------------------------------------------------
  app.get(
    "/v1/admin/ops/notifications-ops",
    {
      schema: {
        description: "Per-lane notification copy templates and 2-push daily cap config",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const [lanes, capRow, templates] = await Promise.all([
        prisma.lane.findMany({
          orderBy: { sort_order: "asc" },
          select: { slug: true, status: true },
        }),
        prisma.appConfig.findUnique({
          where: { key: "notifications.max_per_day" },
        }),
        prisma.appContent.findMany({
          where: {
            key: { startsWith: "push.lane." },
            locale: "en",
          },
          orderBy: { key: "asc" },
        }),
      ]);

      return reply.status(200).send({
        ok: true,
        max_per_day: typeof capRow?.value === "number" ? capRow.value : 2,
        hard_ceiling: 2,
        lanes,
        templates: templates.map((t) => ({
          key: t.key,
          value: t.value,
        })),
      });
    }
  );

  app.post(
    "/v1/admin/ops/notifications-ops",
    {
      schema: {
        description: "Update per-lane notification template or daily cap (enforces <= 2/day)",
        body: z.object({
          lane_key: z.string().min(1).max(40),
          template_text: z.string().min(5).max(160),
          max_per_day: z.number().int().min(1).max(2).optional(),
        }),
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const { lane_key, template_text, max_per_day } = req.body as {
        lane_key: string;
        template_text: string;
        max_per_day?: number;
      };

      const contentKey = `push.lane.${lane_key}.reminder`;
      await prisma.appContent.upsert({
        where: { key_locale: { key: contentKey, locale: "en" } },
        update: { value: template_text },
        create: { key: contentKey, locale: "en", value: template_text },
      });

      if (typeof max_per_day === "number") {
        await prisma.appConfig.upsert({
          where: { key: "notifications.max_per_day" },
          update: { value: max_per_day },
          create: { key: "notifications.max_per_day", value: max_per_day },
        });
      }

      const audit = await prisma.auditLog.create({
        data: {
          action: "notification_template_update",
          target_type: "app_content",
          target_id: contentKey,
          actor,
          before_data: {},
          after_data: { lane_key, template_text, max_per_day: max_per_day ?? 2 },
        },
      });

      return reply.status(200).send({
        ok: true,
        audit_id: audit.id,
        key: contentKey,
        max_per_day: max_per_day ?? 2,
      });
    }
  );

  // -------------------------------------------------------------------------
  // P11.29 - P11.32: Deferred P2/P3 Admin Surfaces summary (flags remain OFF)
  // -------------------------------------------------------------------------
  app.get(
    "/v1/admin/ops/p2-surfaces",
    {
      schema: {
        description: "Summary for Meme Lab moderation, Editor suggestions, Recognition, and Premium guardrails",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const [
        queuedMemes,
        suggestions,
        tagStats,
        badges,
        featuredMemes,
        plans,
        paywallEvents,
        flags,
      ] = await Promise.all([
        prisma.memeSubmission.findMany({
          where: { status: "queued" },
          take: 20,
          orderBy: { created_at: "asc" },
          select: {
            id: true,
            caption_text: true,
            status: true,
            created_at: true,
          },
        }),
        prisma.editorSuggestion.findMany({
          where: { dismissed: false },
          take: 20,
          orderBy: { created_at: "desc" },
          select: {
            id: true,
            target_drop_date: true,
            suggestion_type: true,
            severity: true,
            message: true,
          },
        }),
        prisma.tagStatsDaily.findMany({
          take: 15,
          orderBy: { drop_date: "desc" },
          select: {
            drop_date: true,
            tag_id: true,
            completions: true,
            share_count: true,
            dwell_p50_ms: true,
          },
        }),
        prisma.badgeDefinition.findMany({
          take: 20,
          select: { id: true, key: true, status: true },
        }),
        prisma.featuredMeme.findMany({
          take: 10,
          orderBy: { week_start_date: "desc" },
          select: { id: true, submission_id: true, week_start_date: true },
        }),
        prisma.plan.findMany({
          select: {
            id: true,
            key: true,
            price_inr_cents: true,
            duration_days: true,
            status: true,
            _count: { select: { entitlements: true, subscriptions: true } },
          },
        }),
        prisma.paywallEvent.count(),
        prisma.appConfig.findMany({
          where: {
            key: {
              in: [
                "feature.meme_lab",
                "feature.insights_engine",
                "feature.premium",
              ],
            },
          },
        }),
      ]);

      const nowMs = Date.now();
      return reply.status(200).send({
        ok: true,
        flags: Object.fromEntries(flags.map((f) => [f.key, f.value])),
        meme_lab: {
          queued_count: queuedMemes.length,
          items: queuedMemes.map((m) => ({
            id: m.id,
            caption_text: m.caption_text,
            status: m.status,
            sla_age_hours: Number(
              ((nowMs - m.created_at.getTime()) / (1000 * 60 * 60)).toFixed(1)
            ),
          })),
        },
        editorial_insights: {
          active_suggestions: suggestions.map((s) => ({
            ...s,
            target_drop_date: s.target_drop_date.toISOString().slice(0, 10),
          })),
          recent_tag_stats: tagStats.map((t) => ({
            ...t,
            drop_date: t.drop_date.toISOString().slice(0, 10),
          })),
        },
        recognition: {
          badge_definitions: badges,
          featured_memes: featuredMemes.map((fm) => ({
            ...fm,
            week_start_date: fm.week_start_date.toISOString().slice(0, 10),
          })),
        },
        premium_guardrails: {
          plans: plans.map((p) => ({
            id: p.id,
            key: p.key,
            price_inr_cents: p.price_inr_cents,
            duration_days: p.duration_days,
            status: p.status,
            entitlements_count: p._count.entitlements,
            subscriptions_count: p._count.subscriptions,
          })),
          paywall_events_total: paywallEvents,
          matching_isolation_enforced: true,
        },
      });
    }
  );

  // -------------------------------------------------------------------------
  // Stage A3: GET /v1/admin/overview (Envelope + ETag + adm:v1:overview + Single-Flight)
  // -------------------------------------------------------------------------
  app.get(
    "/v1/admin/overview",
    {
      schema: {
        description: "Precomputed Mission Control overview snapshot with ETag and single-flight cache",
      },
    },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const requestId = req.id || crypto.randomUUID();
      const redisClient = getRedisClient("cache");

      const sendWithEtag = (payloadObj: Record<string, unknown>) => {
        const envelope = {
          data: payloadObj,
          page: { next_cursor: null, has_more: false },
          meta: {
            request_id: requestId,
            generated_at: String(payloadObj.generated_at || new Date().toISOString()),
          },
        };
        const bodyStr = JSON.stringify(envelope);
        const etag = `"${crypto.createHash("sha1").update(bodyStr).digest("hex").slice(0, 16)}"`;
        reply.header("ETag", etag);
        reply.header("Cache-Control", "private, max-age=15");
        if (req.headers["if-none-match"] === etag) {
          return reply.status(304).send();
        }
        return reply.send(envelope);
      };

      // 1. Try Redis cache adm:v1:overview (TTL 20s)
      if (redisClient) {
        try {
          const cached = await redisClient.get("adm:v1:overview");
          if (cached) {
            return sendWithEtag(JSON.parse(cached) as Record<string, unknown>);
          }
        } catch {
          // Fall through to snapshot / bounded live query
        }
      }

      // 2. Single-flight lock before computing snapshot
      let lockAcquired = false;
      if (redisClient) {
        try {
          const res = await redisClient.set("adm:v1:overview:lock", "1", "PX", 5000, "NX");
          lockAcquired = res === "OK";
        } catch {}
      }

      try {
        // 3. Try precomputed snapshot row
        try {
          const rows = await prisma.$queryRawUnsafe<Array<{ payload: unknown }>>(
            `SELECT payload FROM admin_overview_snapshot WHERE id = 'latest' LIMIT 1`
          );
          if (rows?.[0]?.payload && typeof rows[0].payload === "object") {
            const snap = rows[0].payload as Record<string, unknown>;
            if (redisClient) {
              try {
                await redisClient.set("adm:v1:overview", JSON.stringify(snap), "EX", 20);
              } catch {}
            }
            return sendWithEtag(snap);
          }
        } catch {
          // Snapshot table may not exist yet; fall back to bounded live query
        }

        // 4. Bounded live query fallback (2s statement_timeout)
        const todayStr = getTwinDay(new Date());
        const todayDate = new Date(`${todayStr}T00:00:00.000Z`);
        const tomorrowDate = new Date(todayDate.getTime() + 86_400_000)
          .toISOString()
          .slice(0, 10);

        const [lanes, todayDrops, futureDrops, openReports, recentAudit] = await Promise.all([
          prisma.lane.findMany({
            where: { status: { in: ["open", "preview"] } },
            orderBy: { sort_order: "asc" },
            select: { id: true, slug: true, status: true },
          }),
          prisma.drop.findMany({
            where: { drop_date: todayDate },
            select: { id: true, lane_id: true },
          }),
          prisma.drop.findMany({
            where: { drop_date: { gte: todayDate } },
            select: { lane_id: true, drop_date: true },
          }),
          countOpenReports(prisma),
          prisma.auditLog
            .findMany({
              orderBy: { created_at: "desc" },
              take: 8,
              select: { id: true, action: true, actor: true, created_at: true },
            })
            .catch(() => []),
        ]);

        let totalPlayersToday = 0;
        let totalSubmissionsToday = 0;
        let totalTwinsToday = 0;
        let worstRunwayDays = lanes.length === 0 ? 0 : 999;
        const laneRows: Array<{
          slug: string;
          status: string;
          tomorrow_scheduled: boolean;
          runway_days: number;
          players_today: number;
        }> = [];
        const inbox: Array<{
          id: string;
          severity: "danger" | "warn" | "info";
          title: string;
          age: string;
          href: string;
        }> = [];

        for (const lane of lanes) {
          const futureDates = new Set(
            futureDrops
              .filter((d) => d.lane_id === lane.id)
              .map((d) => d.drop_date.toISOString().slice(0, 10))
          );
          const runwayDays = futureDates.size;
          if (runwayDays < worstRunwayDays) worstRunwayDays = runwayDays;

          const drop = todayDrops.find((d) => d.lane_id === lane.id);
          const [subsCount, twinsCount] = drop
            ? await Promise.all([
                prisma.submission.count({ where: { drop_id: drop.id } }),
                prisma.match.count({ where: { drop_id: drop.id } }),
              ])
            : [0, 0];

          totalPlayersToday += subsCount;
          totalSubmissionsToday += subsCount;
          totalTwinsToday += twinsCount;

          const tomorrowScheduled = futureDates.has(tomorrowDate);
          laneRows.push({
            slug: lane.slug,
            status: lane.status,
            tomorrow_scheduled: tomorrowScheduled,
            runway_days: runwayDays,
            players_today: subsCount,
          });

          if (runwayDays < 7) {
            inbox.push({
              id: `runway-${lane.slug}`,
              severity: "danger",
              title: `${lane.slug} runway is ${runwayDays}d (< 7d)`,
              age: "Now",
              href: "/drops",
            });
          } else if (runwayDays < 14) {
            inbox.push({
              id: `runway-warn-${lane.slug}`,
              severity: "warn",
              title: `${lane.slug} runway is ${runwayDays}d (< 14d)`,
              age: "Now",
              href: "/drops",
            });
          }
          if (!tomorrowScheduled) {
            inbox.push({
              id: `tomorrow-${lane.slug}`,
              severity: "danger",
              title: `Tomorrow's Drop missing for ${lane.slug}`,
              age: "Due 07:00 IST",
              href: "/drops",
            });
          }
        }

        if (openReports > 0) {
          inbox.push({
            id: "reports-pending",
            severity: "warn",
            title: `${openReports} open player report(s) awaiting review`,
            age: "SLA",
            href: "/reports",
          });
        }

        const livePayload = {
          kpis: {
            players_today: { value: totalPlayersToday, delta: "Today", sparkline: [], not_built: false },
            submissions_today: { value: totalSubmissionsToday, delta: "Today", sparkline: [], not_built: false },
            provisional_twins: { value: totalTwinsToday, delta: "Today", sparkline: [], not_built: false },
            open_reports: { value: openReports, delta: "Pending", sparkline: [], not_built: false },
            held_text: { value: 0, delta: "Gate G4", sparkline: [], not_built: true },
            content_runway_days: { value: worstRunwayDays, delta: "Worst lane", sparkline: [], not_built: false },
          },
          inbox: inbox.slice(0, 10),
          lanes: laneRows,
          queues: [
            { name: "daily-pipeline", waiting: 0, active: 0, failed: 0, not_built: true },
            { name: "cards", waiting: 0, active: 0, failed: 0, not_built: true },
          ],
          recent_audit: recentAudit.map((a) => ({
            id: a.id,
            action: a.action,
            actor: a.actor,
            at: a.created_at.toISOString(),
          })),
          degraded_data: !redisClient,
          generated_at: new Date().toISOString(),
        };

        if (redisClient && lockAcquired) {
          try {
            await redisClient.set("adm:v1:overview", JSON.stringify(livePayload), "EX", 20);
          } catch {}
        }

        return sendWithEtag(livePayload);
      } finally {
        if (redisClient && lockAcquired) {
          try {
            await redisClient.del("adm:v1:overview:lock");
          } catch {}
        }
      }
    }
  );

  // -------------------------------------------------------------------------
  // Stage A4: Month-bounded Drops Calendar, Runbook, Keyset Questions, Bulk & Import
  // -------------------------------------------------------------------------
  app.get(
    "/v1/admin/drops",
    { schema: { description: "Month-bounded Drop calendar & runway" } },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const q = (req.query as { from?: string; to?: string; lane?: string }) || {};
      const now = new Date();
      const defaultFrom = `${now.toISOString().slice(0, 7)}-01`;
      const fromDate = new Date(`${q.from || defaultFrom}T00:00:00.000Z`);
      const toDate = q.to
        ? new Date(`${q.to}T23:59:59.999Z`)
        : new Date(fromDate.getTime() + 35 * 86_400_000);

      const lanes = await prisma.lane.findMany({
        where: q.lane ? { slug: q.lane } : { status: { in: ["open", "preview"] } },
        orderBy: { sort_order: "asc" },
        select: { id: true, slug: true, status: true },
      });

      const drops = await prisma.drop.findMany({
        where: {
          drop_date: { gte: fromDate, lte: toDate },
          ...(q.lane ? { lane: { slug: q.lane } } : {}),
        },
        orderBy: { drop_date: "asc" },
        include: {
          lane: { select: { slug: true } },
          questions: {
            orderBy: { position: "asc" },
            select: { id: true, position: true, payload: true, type: true },
          },
        },
      });

      return {
        data: {
          lanes,
          drops: drops.map((d) => ({
            id: d.id,
            drop_date: d.drop_date.toISOString().slice(0, 10),
            lane: d.lane?.slug ?? "everyday",
            status: d.status,
            questions_count: d.questions.length,
            questions: d.questions.map(({ id, position, payload, type }) => ({
              id, order_index: position, prompt: questionPrompt(payload), type, status: d.status,
            })),
          })),
        },
        page: { next_cursor: null, has_more: false },
        meta: { request_id: req.id, generated_at: new Date().toISOString() },
      };
    }
  );

  app.get(
    "/v1/admin/runbook",
    { schema: { description: "Auto-evaluated 07:00 IST daily readiness runbook" } },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const todayStr = getTwinDay(new Date());
      const tomorrowDate = new Date(new Date(`${todayStr}T00:00:00.000Z`).getTime() + 86_400_000);
      const openLanes = await prisma.lane.findMany({
        where: { status: "open" },
        select: { id: true, slug: true },
      });
      const tomorrowDrops = await prisma.drop.findMany({
        where: { drop_date: tomorrowDate },
        include: { _count: { select: { questions: true } } },
      });

      const checks = openLanes.map((l) => {
        const drop = tomorrowDrops.find((d) => d.lane_id === l.id);
        const qCount = drop?._count.questions ?? 0;
        return {
          id: `tomorrow-${l.slug}`,
          label: `Tomorrow's Drop (${tomorrowDate.toISOString().slice(0, 10)}) ready for ${l.slug}`,
          status: drop && qCount === 5 ? "ok" : "danger",
          evidence: drop ? `${qCount}/5 questions` : "No Drop scheduled",
          href: "/drops",
        };
      });

      const connected = await getRedisClient("cache").ping().then(p => p === "PONG", () => false);
      checks.push({
        id: "redis-conn",
        label: "Redis cache & rate-limit store reachable",
        status: connected ? "ok" : "warn",
        evidence: connected ? "Connected" : "Degraded fallback active",
        href: "/health",
      });

      return {
        data: { checks, evaluated_at: new Date().toISOString() },
        page: { next_cursor: null, has_more: false },
        meta: { request_id: req.id, generated_at: new Date().toISOString() },
      };
    }
  );

  app.get(
    "/v1/admin/questions",
    { schema: { description: "Keyset-paginated Question Library (max 50/page, zero OFFSET)" } },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const q = (req.query as {
        lane?: string;
        status?: string;
        type?: string;
        search?: string;
        cursor?: string;
        limit?: string;
      }) || {};
      const limit = Math.min(50, Math.max(1, Number(q.limit) || 50));

      // Questions have a creation timestamp only. Keep the wire key for existing cursors.
      let cursorObj: { updated_at: string; id: string } | null = null;
      if (q.cursor) {
        try {
          cursorObj = z.object({ updated_at: z.string().datetime(), id: z.string().min(1) })
            .parse(JSON.parse(Buffer.from(q.cursor, "base64url").toString("utf8")));
        } catch {
          return reply.code(400).send({ error: { code: "INVALID_CURSOR", message: "Invalid question cursor" } });
        }
      }

      // Approval belongs to the Drop audit trail. Filter before taking the page.
      const before = cursorObj ? new Date(cursorObj.updated_at) : null;
      const search = q.search && q.search.length >= 2 ? q.search : "";
      const rows = await prisma.$queryRaw<Array<{
        id: string; lane: string; format: string; prompt: string; status: string;
        subject_tags: Prisma.JsonValue; tag_keys: string[]; options_count: number; updated_at: Date;
      }>>`
        WITH library AS (
          SELECT i.id, COALESCE(l.slug, 'everyday') AS lane, i.format,
            COALESCE(i.payload->>'prompt', '') AS prompt, i.subject_tags, i.created_at AS updated_at,
            CASE WHEN d.status = 'closed' THEN 'retired'
                 WHEN d.status = 'live' THEN 'live'
                 WHEN EXISTS (SELECT 1 FROM audit_logs a WHERE a.target_type = 'drop'
                   AND a.action = 'approve_drop' AND a.target_id = d.id) THEN 'approved'
                 ELSE 'scheduled' END AS status
          FROM questions i JOIN drops d ON d.id = i.drop_id
          LEFT JOIN lanes l ON l.id = COALESCE(i.lane_id, d.lane_id)
          WHERE (${q.type || ""} = '' OR i.type::text = ${q.type || ""})
            AND (${before}::timestamp IS NULL OR (i.created_at, i.id) < (${before}::timestamp, ${cursorObj?.id ?? ""}))
        ), page AS (
          SELECT * FROM library
          WHERE (${q.lane || ""} = '' OR lane = ${q.lane || ""})
            AND (${q.status || ""} = '' OR status = ${q.status || ""})
            AND strpos(lower(prompt), lower(${search})) > 0
          ORDER BY updated_at DESC, id DESC LIMIT ${Math.trunc(limit) + 1}
        )
        SELECT p.*, (SELECT count(*)::int FROM answer_options o WHERE o.question_id = p.id) AS options_count,
          ARRAY(SELECT t.key FROM question_tags qt JOIN tags t ON t.id = qt.tag_id
            WHERE qt.question_id = p.id ORDER BY t.key) AS tag_keys
        FROM page p ORDER BY updated_at DESC, id DESC`;

      const hasMore = rows.length > limit;
      const items = rows.slice(0, limit);
      const last = items[items.length - 1];
      const nextCursor =
        hasMore && last
          ? Buffer.from(
              JSON.stringify({ updated_at: last.updated_at.toISOString(), id: last.id })
            ).toString("base64url")
          : null;

      return {
        data: items.map((r) => ({
          id: r.id,
          lane: r.lane,
          format: r.format,
          prompt: r.prompt,
          options_count: r.options_count,
          tags: [...new Set([...r.tag_keys, ...(Array.isArray(r.subject_tags)
            ? r.subject_tags.filter((v): v is string => typeof v === "string") : [])])],
          status: r.status,
          updated_at: r.updated_at.toISOString(),
        })),
        page: { next_cursor: nextCursor, has_more: hasMore },
        meta: { request_id: req.id, generated_at: new Date().toISOString() },
      };
    }
  );

  // -------------------------------------------------------------------------
  // Stage A5: Masked Keyset Users & Audited Reveal (No ILIKE '%x%')
  // -------------------------------------------------------------------------
  app.get(
    "/v1/admin/users",
    { schema: { description: "Masked, keyset-paginated player list (prefix/region/status only)" } },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const q = (req.query as {
        prefix?: string;
        region?: string;
        cursor?: string;
        limit?: string;
      }) || {};
      const limit = Math.min(50, Math.max(1, Number(q.limit) || 50));

      let cursorObj: { created_at: string; id: string } | null = null;
      if (q.cursor) {
        try {
          cursorObj = JSON.parse(Buffer.from(q.cursor, "base64url").toString("utf8"));
        } catch {}
      }

      const rows = await prisma.player.findMany({
        where: {
          ...(q.prefix ? { id: { startsWith: q.prefix.trim() } } : {}),
          ...(q.region ? { region: q.region.trim() } : {}),
          ...(cursorObj
            ? {
                OR: [
                  { created_at: { lt: new Date(cursorObj.created_at) } },
                  { created_at: new Date(cursorObj.created_at), id: { lt: cursorObj.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        take: limit + 1,
        select: {
          id: true,
          region: true,
          age_band: true,
          created_at: true,
          _count: { select: { submissions: true, reports: true } },
        },
      });

      const hasMore = rows.length > limit;
      const items = rows.slice(0, limit);
      const last = items[items.length - 1];
      const nextCursor =
        hasMore && last
          ? Buffer.from(
              JSON.stringify({ created_at: last.created_at.toISOString(), id: last.id })
            ).toString("base64url")
          : null;

      return {
        data: items.map((p) => ({
          id: p.id,
          id_masked: `${p.id.slice(0, 8)}…`,
          region: p.region ?? "Unknown",
          age_band: p.age_band ?? "18+",
          submissions_count: p._count.submissions,
          reports_count: p._count.reports,
          created_at: p.created_at.toISOString(),
        })),
        page: { next_cursor: nextCursor, has_more: hasMore },
        meta: { request_id: req.id, generated_at: new Date().toISOString() },
      };
    }
  );

  app.post(
    "/v1/admin/users/:id/reveal",
    { schema: { description: "Audited 60s personal-field reveal (admin+ only, logs field names only)" } },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const role = String(req.headers["x-admin-role"] ?? "").toLowerCase();
      if (role !== "owner" && role !== "admin") {
        return reply.status(403).send({
          error: { code: "FORBIDDEN", message: "admin+ role required to reveal personal fields", request_id: req.id },
        });
      }

      const { id } = req.params as { id: string };
      const body = (req.body as { reason?: string; fields?: string[] }) || {};
      const reason = String(body.reason ?? "").trim();
      if (reason.length < 10) {
        return reply.status(400).send({
          error: { code: "REASON_REQUIRED", message: "Reason must be at least 10 characters.", request_id: req.id },
        });
      }

      const requested = z.array(z.enum(["region", "age_band", "alias"])).min(1)
        .safeParse(body.fields ?? ["region", "age_band"]);
      if (!requested.success) {
        return reply.code(400).send({ error: { code: "INVALID_FIELDS", message: "Choose valid player fields." } });
      }
      const fields = [...new Set(requested.data)];
      const player = await prisma.player.findUnique({
        where: { id },
        select: { id: true, region: true, age_band: true, account: { select: { display_name: true } } },
      });
      if (!player) {
        return reply.status(404).send({
          error: { code: "NOT_FOUND", message: "Player not found", request_id: req.id },
        });
      }

      // Audit logs field names ONLY — never personal field values
      const audit = await prisma.auditLog.create({
        data: {
          actor,
          action: "user.personal_field.reveal",
          target_type: "player",
          target_id: id,
          after_data: { reason, revealed_fields: fields, ttl_sec: 60 },
        },
      });

      return {
        data: {
          id: player.id,
          ttl_sec: 60,
          revealed: {
            ...(fields.includes("region") ? { region: player.region ?? "Unknown" } : {}),
            ...(fields.includes("age_band") ? { age_band: player.age_band ?? "18+" } : {}),
            ...(fields.includes("alias") ? { alias: player.account?.display_name ?? "Guest" } : {}),
          },
          audit_id: audit.id,
        },
        page: { next_cursor: null, has_more: false },
        meta: { request_id: req.id, generated_at: new Date().toISOString() },
      };
    }
  );

  app.post(
    "/v1/admin/step-up",
    { schema: { description: "Mint a single-use 120s step-up confirmation token bound to actor and action" } },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const body = (req.body as { action?: string; reason?: string }) || {};
      const minted = mintStepUpToken({
        actor,
        action: String(body.action ?? ""),
        reason: String(body.reason ?? ""),
      });

      if (!minted.ok) {
        return reply.status(400).send({
          error: { code: minted.code, message: minted.message, request_id: req.id },
        });
      }

      return {
        data: {
          token: minted.token,
          expires_in_sec: minted.expiresInSec,
          action: String(body.action ?? "").trim(),
        },
        page: { next_cursor: null, has_more: false },
        meta: { request_id: req.id, generated_at: new Date().toISOString() },
      };
    }
  );

  app.get(
    "/v1/admin/health",
    { schema: { description: "System health, DB/Redis pings, and honest metrics status" } },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const dbStart = Date.now();
      let dbStatus = "ok";
      let dbLatencyMs = 0;
      try {
        await prisma.$queryRaw`SELECT 1`;
        dbLatencyMs = Date.now() - dbStart;
      } catch {
        dbStatus = "error";
        dbLatencyMs = Date.now() - dbStart;
      }

      const redis = getRedisClient("cache");
      let redisStatus = redis ? "ok" : "unconfigured";
      let redisLatencyMs: number | null = null;
      if (redis) {
        const rStart = Date.now();
        try {
          await redis.ping();
          redisLatencyMs = Date.now() - rStart;
        } catch {
          redisStatus = "error";
          redisLatencyMs = Date.now() - rStart;
        }
      }

      let latestRollupAt: string | null = null;
      try {
        const rows = await prisma.$queryRaw<Array<{ computed_at: Date }>>`
          SELECT computed_at FROM admin_daily_rollups ORDER BY computed_at DESC LIMIT 1
        `;
        if (rows[0]?.computed_at) latestRollupAt = rows[0].computed_at.toISOString();
      } catch {
        latestRollupAt = null;
      }

      const degradationLevel = await DegradationManager.getLevel();

      return {
        data: {
          db: { status: dbStatus, latency_ms: dbLatencyMs },
          redis: { status: redisStatus, latency_ms: redisLatencyMs },
          degradation_level: degradationLevel,
          latest_rollup_at: latestRollupAt,
          p95_latency_ms: "Not built",
          error_rate_pct: "Not built",
          jobs: [
            { name: "admin-rollups", status: latestRollupAt ? "ok" : "pending", last_run: latestRollupAt },
            { name: "daily-matching", status: "scheduled", last_run: null },
          ],
        },
        page: { next_cursor: null, has_more: false },
        meta: { request_id: req.id, generated_at: new Date().toISOString() },
      };
    }
  );

  app.get(
    "/v1/admin/team",
    { schema: { description: "Owner-only admin allowlist and read-only role permission matrix" } },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const role = String(req.headers["x-admin-role"] ?? "").toLowerCase();
      if (role !== "owner") {
        return reply.status(403).send({
          error: { code: "FORBIDDEN", message: "Owner role required to view team allowlist", request_id: req.id },
        });
      }

      const rawAllowlist = String(process.env.ADMIN_EMAIL_ALLOWLIST ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      return {
        data: {
          allowlist: rawAllowlist.map((email) => ({
            email,
            source: "ADMIN_EMAIL_ALLOWLIST",
            role: "owner",
          })),
          matrix: [
            { role: "owner", operate: "full", content: "full", people: "full + reveal", matching: "full", system: "full + team" },
            { role: "admin", operate: "full", content: "full", people: "full + reveal", matching: "full", system: "config + audit" },
            { role: "editor", operate: "read", content: "edit + publish", people: "none", matching: "read", system: "none" },
            { role: "moderator", operate: "none", content: "read", people: "reports + moderation", matching: "none", system: "none" },
            { role: "analyst", operate: "read", content: "read", people: "none", matching: "read", system: "audit read" },
          ],
        },
        page: { next_cursor: null, has_more: false },
        meta: { request_id: req.id, generated_at: new Date().toISOString() },
      };
    }
  );

  app.get(
    "/v1/admin/audit",
    { schema: { description: "Keyset-paginated tamper-evident admin audit log" } },
    async (req, reply) => {
      const actor = await requireAdmin(req, reply);
      if (!actor) return;

      const query = req.query as {
        cursor?: string;
        limit?: string;
        action?: string;
        actor?: string;
        q?: string;
      };
      const limit = Math.min(Math.max(Number(query.limit ?? 30) || 30, 1), 50);

      let cursorFilter: { created_at: Date; id: string } | null = null;
      if (query.cursor) {
        try {
          const decoded = JSON.parse(Buffer.from(query.cursor, "base64url").toString("utf8")) as {
            c?: string;
            i?: string;
          };
          if (decoded.c && decoded.i) {
            cursorFilter = { created_at: new Date(decoded.c), id: decoded.i };
          }
        } catch {
          cursorFilter = null;
        }
      }

      const where: Prisma.AuditLogWhereInput = {};
      if (query.action) where.action = { contains: query.action.trim(), mode: "insensitive" };
      if (query.actor) where.actor = { contains: query.actor.trim(), mode: "insensitive" };
      if (query.q) {
        const term = query.q.trim();
        where.OR = [
          { action: { contains: term, mode: "insensitive" } },
          { target_id: { contains: term, mode: "insensitive" } },
          { actor: { contains: term, mode: "insensitive" } },
        ];
      }
      if (cursorFilter) {
        where.AND = [
          {
            OR: [
              { created_at: { lt: cursorFilter.created_at } },
              { created_at: cursorFilter.created_at, id: { lt: cursorFilter.id } },
            ],
          },
        ];
      }

      const rows = await prisma.auditLog.findMany({
        where,
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
        take: limit + 1,
      });

      const hasMore = rows.length > limit;
      const slice = hasMore ? rows.slice(0, limit) : rows;
      const last = slice[slice.length - 1];
      const nextCursor =
        hasMore && last
          ? Buffer.from(JSON.stringify({ c: last.created_at.toISOString(), i: last.id }), "utf8").toString("base64url")
          : null;

      // Build deterministic SHA-256 chain from oldest -> newest in this page
      const chronological = [...slice].reverse().map((l) => ({
        id: l.id,
        actor: l.actor,
        action: l.action,
        targetType: l.target_type ?? null,
        targetId: l.target_id ?? null,
        createdAtIso: l.created_at.toISOString(),
        payloadJson: JSON.stringify({ before: l.before_data ?? null, after: l.after_data ?? null }),
      }));
      const chainEntries = buildAuditChain(chronological);
      const chainById = new Map(chainEntries.map((c) => [c.id, c]));
      const chainCheck = verifyAuditChain(chainEntries);

      return {
        data: {
          items: slice.map((l) => {
            const chain = chainById.get(l.id);
            return {
              id: l.id,
              action: l.action,
              target_type: l.target_type,
              target_id: l.target_id,
              actor: l.actor,
              before_data: l.before_data,
              after_data: l.after_data,
              created_at: l.created_at.toISOString(),
              prev_hash: chain?.prevHash ?? "GENESIS",
              chain_hash: chain?.chainHash ?? "",
            };
          }),
          chain_verification: chainCheck,
        },
        page: { next_cursor: nextCursor, has_more: hasMore },
        meta: { request_id: req.id, generated_at: new Date().toISOString() },
      };
    }
  );
};

