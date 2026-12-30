/**
 * @file events.ts
 * @package @oddly/api
 *
 * Consented telemetry events ingestion and DPDP consent management endpoints (P10F.03, P10F.04, P10F.09).
 *
 * Invariants:
 * 1. 202 Accepted response for events ingestion; client fire-and-forget.
 * 2. Resource Rank 7 shedding: 50% sampling at L1, 100% load shed at L2+.
 * 3. DPDP Default OFF: events are dropped unless 'analytics' consent is actively granted.
 * 4. Pseudonymous isolation: events are keyed strictly by analytics_id, severed from player_id.
 * 5. Strict schema allowlist: zero IPs, zero PII, zero arbitrary free text.
 */

import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { createHash, randomUUID } from "node:crypto";
import { prisma } from "../db/client.js";
import { resolveAuthenticatedPlayer } from "../auth/player-auth.js";
import { DegradationManager } from "../resilience/degradation.js";
import {
  EventsBatchRequestSchema,
  UpdateConsentRequestSchema,
  type EventsBatchRequest,
  type UpdateConsentRequest,
  type Prisma,
} from "@oddly/shared";

export const eventsRoutes: FastifyPluginAsyncZod = async (app) => {
  /**
   * POST /v1/events
   * Ingest consented telemetry batch in low-priority background lane (P10F.03, P10F.09).
   */
  app.post(
    "/v1/events",
    {
      schema: {
        tags: ["Signals"],
        summary: "Ingest client telemetry events batch (consented, fire-and-forget)",
        body: EventsBatchRequestSchema,
        response: {
          202: z.object({
            ok: z.boolean(),
            accepted: z.number().int(),
            dropped: z.boolean().optional(),
            consented: z.boolean().optional(),
          }),
        },
      },
    },
    async (req, reply) => {
      // 1. Degradation Check (Resource Rank 7 Load Shedding - P10F.09)
      const degradationLevel = await DegradationManager.getLevel();

      // At L2+ (Protect Core / Survive): Shed 100% of telemetry immediately
      if (degradationLevel >= 2) {
        return reply.status(202).send({
          ok: true,
          accepted: 0,
          dropped: true,
        });
      }

      // At L1 (Conserve): Deterministic 50% sampling using request ID hash
      if (degradationLevel === 1) {
        const hashChar = req.id.charCodeAt(req.id.length - 1) || 0;
        if (hashChar % 2 !== 0) {
          return reply.status(202).send({
            ok: true,
            accepted: 0,
            dropped: true,
          });
        }
      }

      // 2. Resolve Player Identity
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        // Without identifiable player, cannot verify DPDP consent -> drop events
        return reply.status(202).send({
          ok: true,
          accepted: 0,
          consented: false,
        });
      }

      const { events, session_id } = req.body as EventsBatchRequest;
      const accepted = await prisma.$transaction(async (db) => {
        const active = await db.$queryRaw<
          { id: string }[]
        >`SELECT id FROM consents WHERE player_id=${player.id} AND purpose='analytics' AND withdrawn_at IS NULL FOR SHARE`;
        if (!active.length) return null;
        const identity = await db.analyticsId.upsert({
          where: { player_id: player.id },
          update: {},
          create: { player_id: player.id, analytics_id: randomUUID() },
        });
        const now = new Date();
        const records = events
          .filter((evt) => {
            const time = Date.parse(evt.drop_date + "T00:00:00Z");
            return (
              Number.isFinite(time) &&
              time >= now.getTime() - 3 * 86400000 &&
              time < now.getTime() + 86400000
            );
          })
          .map((evt) => ({
            id: evt.event_id
              ? createHash("sha256")
                  .update(identity.analytics_id + evt.event_id)
                  .digest("hex")
              : randomUUID(),
            analytics_id: identity.analytics_id,
            drop_date: new Date(evt.drop_date + "T00:00:00Z"),
            event_name: evt.event_name,
            props: (evt.props ?? {}) as Prisma.InputJsonValue,
            session_id: session_id || null,
            created_at: now,
          }));
        if (!records.length) return 0;
        return (await db.eventRaw.createMany({ data: records, skipDuplicates: true })).count;
      });
      return reply
        .status(202)
        .send({ ok: true, accepted: accepted ?? 0, consented: accepted !== null });
    }
  );

  /**
   * GET /v1/consents
   * Retrieve active player consent settings (P10F.04).
   */
  app.get(
    "/v1/consents",
    {
      schema: {
        tags: ["DPDP Privacy"],
        summary: "Get current DPDP consent states for caller",
        response: {
          200: z.object({
            ok: z.boolean(),
            analytics: z.boolean(),
            personalisation: z.boolean(),
            policy_version: z.number().int(),
            analytics_id: z.string().nullable().optional(),
          }),
        },
      },
    },
    async (req, reply) => {
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.send({
          ok: true,
          analytics: false,
          personalisation: false,
          policy_version: 1,
          analytics_id: null,
        });
      }

      const consents = await prisma.consent.findMany({
        where: { player_id: player.id },
      });

      const analyticsConsent = consents.find((c) => c.purpose === "analytics");
      const personalisationConsent = consents.find((c) => c.purpose === "personalisation");

      const analyticsActive = Boolean(analyticsConsent && analyticsConsent.withdrawn_at === null);
      const personalisationActive = Boolean(
        personalisationConsent && personalisationConsent.withdrawn_at === null
      );

      const analyticsRecord = analyticsActive
        ? await prisma.analyticsId.findUnique({ where: { player_id: player.id } })
        : null;

      return reply.send({
        ok: true,
        analytics: analyticsActive,
        personalisation: personalisationActive,
        policy_version: analyticsConsent?.policy_version ?? 1,
        analytics_id: analyticsRecord?.analytics_id ?? null,
      });
    }
  );

  /**
   * PUT /v1/consents
   * Update a granular DPDP consent purpose (P10F.04).
   */
  app.put(
    "/v1/consents",
    {
      schema: {
        tags: ["DPDP Privacy"],
        summary: "Grant or withdraw granular DPDP consent",
        body: UpdateConsentRequestSchema,
        response: {
          200: z.object({
            ok: z.boolean(),
            purpose: z.string(),
            granted: z.boolean(),
          }),
          401: z.object({
            ok: z.boolean(),
            error: z.string(),
          }),
        },
      },
    },
    async (req, reply) => {
      const player = await resolveAuthenticatedPlayer(req);
      if (!player) {
        return reply.status(401).send({
          ok: false,
          error: "Authentication required to update consent preferences",
        });
      }

      const { purpose, granted, policy_version = 1 } = req.body as UpdateConsentRequest;
      const now = new Date();

      await prisma.$transaction(async (db) => {
        if (granted) {
          await db.consent.upsert({
            where: {
              player_purpose: {
                player_id: player.id,
                purpose,
              },
            },
            update: {
              withdrawn_at: null,
              granted_at: now,
              policy_version,
              updated_at: now,
            },
            create: {
              id: randomUUID(),
              player_id: player.id,
              purpose,
              policy_version,
              granted_at: now,
              withdrawn_at: null,
            },
          });

          // Ensure analytics_id exists when analytics consent granted
          if (purpose === "analytics") {
            await db.analyticsId.upsert({
              where: { player_id: player.id },
              update: {},
              create: {
                player_id: player.id,
                analytics_id: randomUUID(),
              },
            });
          }
        } else {
          // Withdrawal
          await db.consent.upsert({
            where: {
              player_purpose: {
                player_id: player.id,
                purpose,
              },
            },
            update: {
              withdrawn_at: now,
              updated_at: now,
            },
            create: {
              id: randomUUID(),
              player_id: player.id,
              purpose,
              policy_version,
              granted_at: now,
              withdrawn_at: now,
            },
          });

          if (purpose === "analytics") {
            const identity = await db.analyticsId.findUnique({ where: { player_id: player.id } });
            if (identity) {
              await db.eventRaw.deleteMany({ where: { analytics_id: identity.analytics_id } });
              await db.analyticsId.delete({ where: { player_id: player.id } });
            }
          }
          // Rule 13 hook (P10H.03): If personalisation consent is withdrawn, immediately hard delete all player_taste rows
          if (purpose === "personalisation") {
            await db.playerTaste.deleteMany({
              where: { player_id: player.id },
            });
          }
        }
      });

      return reply.send({
        ok: true,
        purpose,
        granted,
      });
    }
  );
};
