import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { getTwinDay, ticketDay } from "@oddly/shared";
import { GAME_VERSION } from "@oddly/shared/daily-games";
import { prisma } from "../db/client.js";
import { resolveAuthenticatedPlayer } from "../auth/player-auth.js";
import { paperContentKey, recordContentSignal } from "../services/content-engagement.js";
import { DegradationManager } from "../resilience/degradation.js";

const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("paper-rating"), game: z.enum(["sprint","perception"]), rating: z.number().int().min(1).max(5) }).strict(),
  z
    .object({
      action: z.literal("drop"),
      id: z.string().uuid(),
      stage: z.enum(["exposed", "started"]),
    })
    .strict(),
  z
    .object({
      action: z.literal("navigation"),
      page: z.enum(["me", "settings", "workshop", "journey"]),
    })
    .strict(),
  z
    .object({
      action: z.literal("rating"),
      game: z.enum(["ghost", "perception"]),
      mode: z.enum(["daily", "orbit"]),
      rating: z.number().int().min(1).max(5),
    })
    .strict(),
]);

export const contentEngagementRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/v1/content-engagement/discover", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    const player = await resolveAuthenticatedPlayer(req);
    if (!player || (await DegradationManager.getLevel()) >= 2) return { game: null };
    const [row] = await prisma.$queryRaw<{ game: string }[]>`
      SELECT recommendation.value->>'surface' game
      FROM radar_runs r JOIN radar_privacy privacy ON privacy.epoch=r.epoch
      CROSS JOIN LATERAL jsonb_array_elements(r.report->'recommendations') WITH ORDINALITY recommendation(value,position)
      WHERE r.day>=${getTwinDay(new Date())}::date-2
        AND recommendation.value->>'surface' IN ('sprint','perception')
        AND EXISTS(SELECT 1 FROM consents c WHERE c.player_id=${player.id} AND c.purpose='personalisation' AND c.withdrawn_at IS NULL)
      ORDER BY r.day DESC,position LIMIT 1`;
    return { game: row?.game ?? null };
  });
  app.post(
    "/v1/content-engagement",
    { config: { rateLimit: { max: 30, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const parsed = input.safeParse(req.body);
      if (!parsed.success) return reply.code(400).send({ error: "INVALID_SIGNAL" });
      if ((await DegradationManager.getLevel()) >= 2)
        return reply.code(202).send({ accepted: false });
      const cmd = parsed.data;
      if (cmd.action === "drop") {
        const drop = await prisma.drop.findFirst({
          where: {
            id: cmd.id,
            drop_date: new Date(getTwinDay(new Date()) + "T00:00:00Z"),
            status: "live",
          },
          select: { id: true },
        });
        if (!drop) return reply.code(404).send({ error: "DROP_UNAVAILABLE" });
        await recordContentSignal(req, {
          surface: "drop",
          content: drop.id,
          mode: "daily",
          stage: cmd.stage,
        });
      } else if (cmd.action === "navigation") {
        await recordContentSignal(req, {
          surface: "navigation",
          content: cmd.page,
          mode: "navigation",
          stage: "exposed",
        });
      } else if (cmd.action==="paper-rating") {
        const player = await resolveAuthenticatedPlayer(req);
        if (!player?.accountId) return reply.code(401).send({ accepted:false });
        const day=getTwinDay(new Date());
        const [completed]=await prisma.$queryRaw<{ id:string }[]>`SELECT id FROM paper_runs WHERE account_id=${player.accountId} AND kind=${cmd.game} AND day=${day}::date AND score IS NOT NULL`;
        if(!completed) return reply.code(409).send({ accepted:false });
        const content=await paperContentKey(cmd.game,day);
        const n=await prisma.$executeRaw`
          WITH eligible AS (SELECT a.analytics_id FROM analytics_ids a JOIN consents c ON c.player_id=a.player_id AND c.purpose='analytics' AND c.withdrawn_at IS NULL WHERE a.player_id=${player.id} FOR SHARE OF c)
          UPDATE content_engagement SET feedback=${cmd.rating}::smallint
          WHERE analytics_id IN (SELECT analytics_id FROM eligible) AND day=${day}::date AND surface=${cmd.game}
            AND content_key=${content} AND mode='daily' AND completed_at IS NOT NULL`;
        return reply.code(n ? 200 : 409).send({ accepted:!!n });
      } else {
        const player = await resolveAuthenticatedPlayer(req);
        if (!player?.accountId) return reply.code(401).send({ accepted: false });
        const today = ticketDay(Date.now());
        const [record] = await prisma.$queryRaw<
          { level_id: string | null }[]
        >`SELECT level_id::text FROM daily_game_records WHERE account_id=${player.accountId} AND day=${today} AND game=${cmd.game} AND version=${GAME_VERSION}`;
        if (!record) return reply.code(409).send({ accepted: false });
        const content = `${GAME_VERSION}:${today}:${record.level_id ?? "default"}`;
        const n = await prisma.$executeRaw`
        WITH eligible AS (SELECT a.analytics_id FROM analytics_ids a JOIN consents c ON c.player_id=a.player_id AND c.purpose='analytics' AND c.withdrawn_at IS NULL WHERE a.player_id=${player.id} FOR SHARE OF c)
        UPDATE content_engagement SET feedback=${cmd.rating}::smallint WHERE analytics_id IN (SELECT analytics_id FROM eligible) AND day=${getTwinDay(new Date())}::date AND surface=${cmd.game} AND content_key=${content} AND mode=${cmd.mode} AND completed_at IS NOT NULL`;
        return reply.code(n ? 200 : 409).send({ accepted: !!n });
      }
      return reply.code(202).send({ accepted: true });
    }
  );
};

export const adminContentEngagementRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/v1/admin/content-engagement", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    if (
      !process.env.ADMIN_OPS_SECRET ||
      req.headers["x-admin-secret"] !== process.env.ADMIN_OPS_SECRET ||
      !["owner", "admin"].includes(String(req.headers["x-admin-role"])) ||
      !req.headers["x-admin-id"]
    )
      return reply.code(403).send({ error: "ADMIN_REQUIRED" });
    const query = z
      .object({
        day: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional(),
        detail: z.enum(["yes", "no"]).default("no"),
        page: z.coerce.number().int().min(0).max(500).default(0),
      })
      .safeParse(req.query);
    if (
      !query.success ||
      (query.data.day &&
        (!Number.isFinite(Date.parse(query.data.day)) ||
          new Date(query.data.day).toISOString().slice(0, 10) !== query.data.day))
    )
      return reply.code(400).send({ error: "INVALID_WINDOW" });
    const { day, detail, page } = query.data;
    const rows = await prisma.$queryRaw<
      unknown[]
    >`SELECT day::text,surface,content_key,mode,participants,exposed,started,completed,shared,replayed,returned,ratings,mean_rating,duration_band_p50,accuracy_band_p50,updated_at FROM content_engagement_daily d WHERE day>=current_date-30 AND (${day ?? null}::date IS NULL OR day=${day ?? null}::date) AND ((${detail}='yes' AND mode<>'all') OR (${detail}='no' AND mode='all')) AND NOT EXISTS(SELECT 1 FROM radar_dirty_days r WHERE r.day=d.day) ORDER BY day DESC,surface,content_key,mode OFFSET ${page * 100} LIMIT 101`;
    const [latest] = await prisma.$queryRaw<
      { day: string; finished_at: Date }[]
    >`SELECT day::text,finished_at FROM content_engagement_runs ORDER BY finished_at DESC LIMIT 1`;
    return { rows: rows.slice(0, 100), hasMore: rows.length > 100, latest: latest ?? null };
  });
};
