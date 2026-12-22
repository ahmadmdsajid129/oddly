import type { FastifyRequest } from "fastify";
import { getTwinDay } from "@oddly/shared";
import { prisma } from "../db/client.js";
import { resolveAuthenticatedPlayer } from "../auth/player-auth.js";
import { DegradationManager } from "../resilience/degradation.js";

type Surface =
  "drop" | "coincidence" | "ghost" | "perception" | "hidden" | "duo" | "friend" | "navigation" | "engine";
type Mode = "daily" | "orbit" | "practice" | "friend" | "navigation";
type Signal = {
  surface: Surface;
  content: string;
  mode: Mode;
  stage: "exposed" | "started" | "completed" | "shared" | "replayed";
  durationMs?: number;
  accuracy?: number;
};

// Called only with verified server facts. One row per consenting participant, day and revision.
export async function recordContentSignal(
  req: FastifyRequest,
  signal: Signal,
  expectedPlayer?: string,
  sharedPeer?: string
) {
  try {
    if ((await DegradationManager.getLevel()) >= 2) return;
    const player = await resolveAuthenticatedPlayer(req);
    if (!player || (expectedPlayer && player.id !== expectedPlayer)) return;
    const day = getTwinDay(new Date());
    const { surface, content, mode, stage } = signal;
    const duration =
      signal.durationMs == null
        ? null
        : Math.min(15, Math.max(0, Math.floor(Math.log2(Math.max(1, signal.durationMs / 1000)))));
    const accuracy =
      signal.accuracy == null ? null : Math.max(0, Math.min(10, Math.floor(signal.accuracy / 10)));
    await prisma.$executeRaw`
      WITH eligible AS (
        SELECT a.analytics_id FROM analytics_ids a
        JOIN consents c ON c.player_id=a.player_id AND c.purpose='analytics' AND c.withdrawn_at IS NULL
        JOIN players p ON p.id=a.player_id WHERE p.id=ANY(${sharedPeer ? [player.id, sharedPeer] : [player.id]}::text[]) AND p.age_confirmed_at IS NOT NULL
        FOR SHARE OF c
      )
      INSERT INTO content_engagement(analytics_id,day,surface,content_key,mode,exposed_at,started_at,completed_at,shared_at,replayed_at,duration_band,accuracy_band)
      SELECT analytics_id,${day}::date,${surface},${content},${mode},
        CASE WHEN ${stage}='exposed' THEN now() END,
        CASE WHEN ${stage}='started' THEN now() END,
        CASE WHEN ${stage}='completed' THEN now() END,
        CASE WHEN ${stage}='shared' THEN now() END,
        CASE WHEN ${stage}='replayed' THEN now() END,${duration}::smallint,${accuracy}::smallint FROM eligible
      ON CONFLICT(day,surface,content_key,mode,analytics_id) DO UPDATE SET
        exposed_at=coalesce(content_engagement.exposed_at,excluded.exposed_at),
        started_at=coalesce(content_engagement.started_at,excluded.started_at),
        completed_at=coalesce(content_engagement.completed_at,excluded.completed_at),
        shared_at=coalesce(content_engagement.shared_at,excluded.shared_at),
        replayed_at=coalesce(content_engagement.replayed_at,excluded.replayed_at),
        duration_band=coalesce(content_engagement.duration_band,excluded.duration_band),
        accuracy_band=coalesce(content_engagement.accuracy_band,excluded.accuracy_band)
      WHERE (content_engagement.exposed_at IS NULL AND excluded.exposed_at IS NOT NULL)
        OR (content_engagement.started_at IS NULL AND excluded.started_at IS NOT NULL)
        OR (content_engagement.completed_at IS NULL AND excluded.completed_at IS NOT NULL)
        OR (content_engagement.shared_at IS NULL AND excluded.shared_at IS NOT NULL)
        OR (content_engagement.replayed_at IS NULL AND excluded.replayed_at IS NOT NULL)`;
  } catch (error) {
    req.log.warn({ err: error }, "Optional content signal unavailable");
  }
}
