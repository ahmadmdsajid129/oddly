/**
 * @file health.ts
 * @package @oddly/api
 *
 * System health and readiness endpoint.
 */

import { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { ODDLY_VERSION, todayDropDate } from "@oddly/shared";
import { prisma } from "../db/client.js";
import { redis } from "../lib/redis.js";

export const healthRoutes: FastifyPluginAsyncZod = async (app) => {
  // Render liveness must stay independent of the player-facing readiness check.
  app.get("/v1/game-health", async (_req, reply) => {
    reply.header("Cache-Control", "no-store");
    const timestamp = new Date().toISOString();
    try {
      const revision = await prisma.$queryRaw<{ ready:boolean; radarFresh:boolean }[]>`
        WITH checked AS (
          SELECT d.pairing_locked_at, s.rhythm, a.drop_id, p.choice, c.expression_key, r.guesses, m.fingerprint, rooms.edition_day
          FROM drops d, submissions s, anti_twin_results a, discovery_plays p, orbit_stickers c, paper_runs r, radar_runs m, party_rooms rooms, game_season_stamps stamps LIMIT 0
        )
        SELECT to_regprocedure('radar_forget_identity()') IS NOT NULL AS ready,
          EXISTS(SELECT 1 FROM radar_runs m JOIN radar_privacy p ON p.epoch=m.epoch
            WHERE m.day>=${todayDropDate()}::date-1) AS "radarFresh"`;
      if (!revision[0]?.ready) return reply.code(503).send({ ok:false, timestamp });
      const drops = await prisma.drop.findMany({
        where: { drop_date: new Date(todayDropDate()), status: "live", lane: {status:"open"},
          pairing_locked_at:null, opens_at:{lte:new Date()}, closes_at:{gt:new Date()} },
        select: { _count: { select: {questions:true} } },
      });
      const ok = drops.some(d => d._count.questions === 5);
      return reply.code(ok ? 200 : 503).send({ ok, timestamp, schemaReady:true, schemaRevision:57, radarFresh:revision[0].radarFresh });
    } catch {
      return reply.code(503).send({ ok:false, timestamp });
    }
  });
  // Liveness Probe (GET /health)
  app.get(
    "/health",
    {
      schema: {
        description: "Service liveness check",
        tags: ["System"],
        response: {
          200: z.object({
            ok: z.boolean(),
            service: z.string(),
            version: z.string(),
            time: z.string(),
          }),
        },
      },
    },
    async () => {
      return {
        ok: true,
        service: "oddly-api",
        version: ODDLY_VERSION,
        time: new Date().toISOString(),
      };
    }
  );

  // Readiness Probe (GET /ready) — R1.3
  app.get(
    "/ready",
    {
      schema: {
        description: "Service readiness probe checking PostgreSQL and Redis connectivity",
        tags: ["System"],
        response: {
          200: z.object({
            ok: z.literal(true),
            status: z.literal("ready"),
            database: z.string(),
            redis: z.string(),
          }),
          503: z.object({
            ok: z.literal(false),
            status: z.string(),
            database: z.string(),
            redis: z.string(),
            error: z.string().optional(),
          }),
        },
      },
    },
    async (_req, reply) => {
      // 1. Check if server is currently draining connections for shutdown
      const checkShutdown = (app as unknown as { isShuttingDown?: () => boolean }).isShuttingDown;
      if (checkShutdown && checkShutdown()) {
        reply.status(503).send({
          ok: false,
          status: "shutting_down",
          database: "draining",
          redis: "draining",
          error: "Server is draining in-flight requests for shutdown",
        });
        return;
      }

      // 2. Check Database connectivity with 2-second timeout
      let dbStatus = "unknown";
      try {
        const dbPromise = prisma.$queryRawUnsafe("SELECT 1");
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Database ping timeout")), 2000)
        );
        await Promise.race([dbPromise, timeoutPromise]);
        dbStatus = "connected";
      } catch (err) {
        dbStatus = `disconnected (${(err as Error).message})`;
      }

      // 3. Check Redis connectivity with 1-second timeout
      let redisStatus = "unknown";
      try {
        const redisPromise = redis.ping();
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Redis ping timeout")), 1000)
        );
        await Promise.race([redisPromise, timeoutPromise]);
        redisStatus = "connected";
      } catch (err) {
        redisStatus = `disconnected (${(err as Error).message})`;
      }

      const isReady = dbStatus === "connected" && redisStatus === "connected";

      if (!isReady) {
        reply.status(503).send({
          ok: false,
          status: "unhealthy",
          database: dbStatus,
          redis: redisStatus,
        });
        return;
      }

      return {
        ok: true,
        status: "ready",
        database: dbStatus,
        redis: redisStatus,
      };
    }
  );
};

