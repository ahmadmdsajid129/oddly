/**
 * @file admin-l9-l10.ts
 * @package @oddly/api
 *
 * Admin endpoints for Stage L9 (Phase 10T: P10T.02) and Stage L10 (Phase 10U: P10U.05):
 * - GET /v1/admin/bonus/pool (with 40-question minimum runway alert)
 * - POST /v1/admin/bonus/pool
 * - DELETE /v1/admin/bonus/pool/:id
 * - GET /v1/admin/collector-badges/definitions
 * - PUT /v1/admin/collector-badges/definitions/:id
 * - POST /v1/admin/collector-badges/:badgeId/revoke (tamper-evident AuditLog)
 */

import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { prisma } from "../db/client.js";

const MIN_BONUS_POOL_RUNWAY = 40;

export const adminL9L10Routes: FastifyPluginAsyncZod = async (app) => {
  // -------------------------------------------------------------------------
  // P10T.02: Admin Evergreen Bonus Question Pool & Runway Alerting
  // -------------------------------------------------------------------------
  app.get(
    "/v1/admin/bonus/pool",
    {
      schema: {
        tags: ["Admin", "Bonus"],
        summary: "List evergreen bonus pool questions and check 40-question runway alert",
      },
    },
    async (_req, reply) => {
      const questions = await prisma.bonusPoolQuestion.findMany({
        orderBy: { created_at: "desc" },
      });
      const activeCount = questions.filter((q) => q.is_active).length;

      return reply.status(200).send({
        ok: true,
        active_count: activeCount,
        min_required: MIN_BONUS_POOL_RUNWAY,
        runway_alert: activeCount < MIN_BONUS_POOL_RUNWAY,
        questions,
      });
    }
  );

  app.post<{
    Body: { prompt: string; option_a: string; option_b: string; format?: string };
  }>(
    "/v1/admin/bonus/pool",
    {
      schema: {
        tags: ["Admin", "Bonus"],
        summary: "Add evergreen bonus pool question with binary entropy estimate",
        body: z.object({
          prompt: z.string().min(5).max(280),
          option_a: z.string().min(1).max(120),
          option_b: z.string().min(1).max(120),
          format: z.string().default("pick1").optional(),
        }),
      },
    },
    async (req, reply) => {
      const { prompt, option_a, option_b, format } = req.body;
      const created = await prisma.bonusPoolQuestion.create({
        data: {
          prompt,
          option_a,
          option_b,
          format: format || "pick1",
          entropy_estimate: 1.0,
          is_active: true,
        },
      });
      await prisma.auditLog.create({
        data: {
          action: "create_bonus_question",
          target_type: "bonus_pool_question",
          target_id: created.id,
          actor: "admin",
          after_data: { prompt, option_a, option_b },
        },
      });
      return reply.status(201).send({ ok: true, question: created });
    }
  );

  app.delete<{ Params: { id: string } }>(
    "/v1/admin/bonus/pool/:id",
    {
      schema: {
        tags: ["Admin", "Bonus"],
        params: z.object({ id: z.string() }),
      },
    },
    async (req, reply) => {
      const { id } = req.params;
      const existing = await prisma.bonusPoolQuestion.findUnique({ where: { id } });
      if (!existing) {
        return reply.status(404).send({ ok: false, error: "NOT_FOUND" });
      }
      const updated = await prisma.bonusPoolQuestion.update({
        where: { id },
        data: { is_active: false },
      });
      await prisma.auditLog.create({
        data: {
          action: "deactivate_bonus_question",
          target_type: "bonus_pool_question",
          target_id: id,
          actor: "admin",
          before_data: { is_active: existing.is_active },
          after_data: { is_active: false },
        },
      });
      return reply.status(200).send({ ok: true, question: updated });
    }
  );

  // -------------------------------------------------------------------------
  // P10U.05: Admin Collector Badge Definitions Editor & Tamper-Evident Revoke
  // -------------------------------------------------------------------------
  app.get(
    "/v1/admin/collector-badges/definitions",
    {
      schema: {
        tags: ["Admin", "Badges"],
        summary: "List collector badge definitions",
      },
    },
    async (_req, reply) => {
      const definitions = await prisma.collectorBadgeDefinition.findMany({
        orderBy: { id: "asc" },
      });
      return reply.status(200).send({ ok: true, definitions });
    }
  );

  app.put<{
    Params: { id: string };
    Body: { name?: string; description?: string; threshold?: number; is_active?: boolean };
  }>(
    "/v1/admin/collector-badges/definitions/:id",
    {
      schema: {
        tags: ["Admin", "Badges"],
        params: z.object({ id: z.string() }),
        body: z.object({
          name: z.string().min(1).max(100).optional(),
          description: z.string().min(1).max(300).optional(),
          threshold: z.number().int().min(1).optional(),
          is_active: z.boolean().optional(),
        }),
      },
    },
    async (req, reply) => {
      const { id } = req.params;
      const existing = await prisma.collectorBadgeDefinition.findUnique({ where: { id } });
      if (!existing) {
        return reply.status(404).send({ ok: false, error: "NOT_FOUND" });
      }
      const updated = await prisma.collectorBadgeDefinition.update({
        where: { id },
        data: req.body,
      });
      await prisma.auditLog.create({
        data: {
          action: "update_badge_definition",
          target_type: "collector_badge_definition",
          target_id: id,
          actor: "admin",
          before_data: {
            name: existing.name,
            threshold: existing.threshold,
            is_active: existing.is_active,
          },
          after_data: {
            name: updated.name,
            threshold: updated.threshold,
            is_active: updated.is_active,
          },
        },
      });
      return reply.status(200).send({ ok: true, definition: updated });
    }
  );

  app.post<{
    Params: { badgeId: string };
    Body: { reason: string };
  }>(
    "/v1/admin/collector-badges/:badgeId/revoke",
    {
      schema: {
        tags: ["Admin", "Badges"],
        summary: "Revoke a collector badge with mandatory tamper-evident audit reason",
        params: z.object({ badgeId: z.string() }),
        body: z.object({
          reason: z.string().min(5).max(300),
        }),
      },
    },
    async (req, reply) => {
      const { badgeId } = req.params;
      const { reason } = req.body;
      const badge = await prisma.collectorBadge.findUnique({ where: { id: badgeId } });
      if (!badge) {
        return reply.status(404).send({ ok: false, error: "BADGE_NOT_FOUND" });
      }
      const revokedAt = new Date();
      const updated = await prisma.collectorBadge.update({
        where: { id: badgeId },
        data: { revoked_at: revokedAt, is_shared: false },
      });
      await prisma.auditLog.create({
        data: {
          action: "revoke_collector_badge",
          target_type: "collector_badge",
          target_id: badgeId,
          actor: "admin",
          before_data: { revoked_at: badge.revoked_at, is_shared: badge.is_shared },
          after_data: { revoked_at: revokedAt.toISOString(), is_shared: false, reason },
        },
      });
      return reply.status(200).send({ ok: true, badge: updated });
    }
  );
};

