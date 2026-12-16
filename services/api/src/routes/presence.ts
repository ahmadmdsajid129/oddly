/**
 * @file presence.ts
 * @package @oddly/api
 *
 * Interim HTTP Presence (Stage DOC3 / RT-03, D10-D11):
 * - POST /v1/presence/ping: Signed-session ZADD to per-lane sorted set (no IP/PII stored)
 * - GET /v1/presence: Prunes entries older than 60s, returns counts, cached ~5s
 */

import crypto from "node:crypto";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { RedisKeys } from "@oddly/shared";
import { redis } from "../lib/redis.js";
import { prisma } from "../db/client.js";
import { resolveAuthenticatedPlayer } from "../auth/player-auth.js";

export const PRESENCE_WINDOW_MS = 60_000;
export const PRESENCE_CACHE_TTL_SEC = 5;

const DEFAULT_LANES = ["everyday", "memes"];

function hashSessionToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24);
}

async function resolvePresenceSessionId(req: FastifyRequest, reply: FastifyReply): Promise<string> {
  const authed = await resolveAuthenticatedPlayer(req);
  if (authed) {
    return hashSessionToken(`player:${authed.id}`);
  }

  const rawCookie = (req.cookies as Record<string, string | undefined> | undefined)?.oddly_sid;
  if (rawCookie && typeof req.unsignCookie === "function") {
    const unsigned = req.unsignCookie(rawCookie);
    if (unsigned.valid && unsigned.value) {
      return hashSessionToken(`sid:${unsigned.value}`);
    }
  }

  const newSid = crypto.randomUUID();
  if (typeof reply.setCookie === "function") {
    reply.setCookie("oddly_sid", newSid, {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      signed: true,
      maxAge: 60 * 60 * 24 * 7,
    });
  }
  return hashSessionToken(`sid:${newSid}`);
}

export async function recordPresencePing(
  redisClient: Pick<typeof redis, "zadd" | "expire">,
  laneSlug: string,
  sessionId: string,
  nowMs: number = Date.now()
): Promise<void> {
  const safeLane = laneSlug.toLowerCase().replace(/[^a-z0-9_-]/g, "") || "everyday";
  const key = RedisKeys.presence.laneZSet(safeLane);
  await redisClient.zadd(key, nowMs, sessionId);
  await redisClient.expire(key, 120);
}

export async function readPresenceCounts(
  redisClient: Pick<typeof redis, "get" | "set" | "zremrangebyscore" | "zcard">,
  laneSlugs: string[],
  nowMs: number = Date.now()
): Promise<{
  ok: true;
  lanes: Record<string, number>;
  total_here_now: number;
  cached_at: string;
}> {
  const cacheKey = RedisKeys.presence.cacheCounts();
  try {
    const cached = await redisClient.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as {
        ok: true;
        lanes: Record<string, number>;
        total_here_now: number;
        cached_at: string;
      };
    }
  } catch {
    // Cache miss or parse failure: recompute
  }

  const cutoff = nowMs - PRESENCE_WINDOW_MS;
  const lanes: Record<string, number> = {};
  let total = 0;

  for (const slug of laneSlugs) {
    const key = RedisKeys.presence.laneZSet(slug);
    await redisClient.zremrangebyscore(key, "-inf", cutoff);
    const count = await redisClient.zcard(key);
    lanes[slug] = count;
    total += count;
  }

  const payload = {
    ok: true as const,
    lanes,
    total_here_now: total,
    cached_at: new Date(nowMs).toISOString(),
  };

  try {
    await redisClient.set(cacheKey, JSON.stringify(payload), "EX", PRESENCE_CACHE_TTL_SEC);
  } catch {
    // Non-blocking cache write
  }

  return payload;
}

export const presenceRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    "/v1/presence/ping",
    {
      config: {
        rateLimit: {
          max: 12,
          timeWindow: "1 minute",
        },
      },
      schema: {
        tags: ["Presence"],
        summary: "Heartbeat ping for anonymous active-session count (RT-03)",
        body: z
          .object({
            lane: z.string().min(1).max(40).default("everyday"),
          })
          .optional(),
        response: {
          200: z.object({
            ok: z.literal(true),
            lane: z.string(),
            expires_in_sec: z.number().int(),
          }),
        },
      },
    },
    async (req, reply) => {
      const lane = ((req.body as {lane?:string}|undefined)?.lane || "everyday").toLowerCase();
      const sessionId = await resolvePresenceSessionId(req, reply);
      try {
        await recordPresencePing(redis, lane, sessionId);
      } catch {
        // Non-blocking if Redis is momentarily unavailable
      }
      return {
        ok: true as const,
        lane,
        expires_in_sec: Math.round(PRESENCE_WINDOW_MS / 1000),
      };
    }
  );

  app.get(
    "/v1/presence",
    {
      config: {
        rateLimit: {
          max: 60,
          timeWindow: "1 minute",
        },
      },
      schema: {
        tags: ["Presence"],
        summary: "Get active session counts per lane, cached ~5s (RT-03)",
        response: {
          200: z.object({
            ok: z.literal(true),
            lanes: z.record(z.number().int()),
            total_here_now: z.number().int(),
            cached_at: z.string(),
          }),
        },
      },
    },
    async (_req, reply) => {
      reply.header("Cache-Control", `public, max-age=${PRESENCE_CACHE_TTL_SEC}`);

      let laneSlugs = DEFAULT_LANES;
      try {
        const dbLanes = await prisma.lane.findMany({
          where: { status: { in: ["open", "preview"] } },
          select: { slug: true },
        });
        if (dbLanes.length > 0) {
          laneSlugs = dbLanes.map((l) => l.slug);
        }
      } catch {
        // Fallback to default lanes
      }

      try {
        return await readPresenceCounts(redis, laneSlugs);
      } catch {
        const emptyLanes: Record<string, number> = {};
        for (const slug of laneSlugs) emptyLanes[slug] = 0;
        return {
          ok: true as const,
          lanes: emptyLanes,
          total_here_now: 0,
          cached_at: new Date().toISOString(),
        };
      }
    }
  );
};

