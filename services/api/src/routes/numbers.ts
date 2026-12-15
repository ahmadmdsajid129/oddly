/**
 * @file numbers.ts
 * @package @oddly/api
 *
 * EF-09 [LAW]: Public "numbers" endpoint (aggregates only, k >= 20 regions,
 * HyperLogLog unique players via RT-09, uptime status).
 */

import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { prisma } from "../db/client.js";
import { redis } from "../lib/redis.js";
import { getUniquePlayersWindowCount } from "../lib/unique-players-hll.js";
import { DegradationManager } from "../resilience/degradation.js";

const K_ANONYMITY_MIN = 20;

export function filterKAnonymousRegions<T extends { count: number }>(
  regions: T[],
  minSize: number = K_ANONYMITY_MIN
): T[] {
  return regions.filter((r) => r.count >= minSize);
}

export const numbersRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/v1/stats/numbers",
    {
      schema: {
        tags: ["Public Stats"],
        summary: "Aggregated public platform numbers (k >= 20, HLL unique players) (EF-09)",
        response: {
          200: z.object({
            ok: z.literal(true),
            twins_formed_total: z.number().int(),
            unique_players_7d: z.number().int(),
            active_regions_k20: z.array(
              z.object({
                region: z.string(),
                count: z.number().int(),
              })
            ),
            degradation_level: z.string(),
            generated_at: z.string(),
          }),
        },
      },
    },
    async (_req, reply) => {
      reply.header("Cache-Control", "public, max-age=60");

      const dayKeys: string[] = [];
      for (let i = 0; i < 7; i++) {
        const d = new Date(Date.now() - i * 86400_000);
        dayKeys.push(d.toISOString().slice(0, 10));
      }

      const [twinsFormed, groupedRegions, uniquePlayers7d, degLevel] = await Promise.all([
        prisma.match.count({ where: { is_provisional: false } }).catch(() => 0),
        prisma.player
          .groupBy({
            by: ["region"],
            _count: { id: true },
            where: { region: { not: null } },
          })
          .catch(() => []),
        getUniquePlayersWindowCount(redis, dayKeys).catch(() => 0),
        DegradationManager.getLevel().catch(() => 0),
      ]);

      const regions = filterKAnonymousRegions(
        groupedRegions
          .filter((r): r is { region: string; _count: { id: number } } => Boolean(r.region))
          .map((r) => ({ region: r.region, count: r._count.id }))
      ).sort((a, b) => b.count - a.count);

      return {
        ok: true as const,
        twins_formed_total: twinsFormed,
        unique_players_7d: uniquePlayers7d,
        active_regions_k20: regions,
        degradation_level: `L${degLevel}`,
        generated_at: new Date().toISOString(),
      };
    }
  );
};

