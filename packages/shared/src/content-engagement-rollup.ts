import { getTwinDay, offsetDate, dropOpensAt } from "./dates.js";
import type { PrismaClient } from "./db.js";

export async function rollupContentEngagement(db: PrismaClient, day: string) {
  // Raw participant rows are retained for 30 days; published facts have no identifiers.
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(470047, (${day}::date - date '2000-01-01')::int)::text`;
    const [dirty] = await tx.$queryRaw<{ queued_at: string }[]>`
      SELECT queued_at::text FROM radar_dirty_days WHERE day=${day}::date`;
    await tx.$executeRaw`DELETE FROM content_engagement_daily WHERE day=${day}::date`;
    await tx.$executeRaw`
      WITH next_day_people AS (
        SELECT DISTINCT coalesce(p.account_id,p.id) AS participant
        FROM content_engagement e JOIN analytics_ids a USING(analytics_id) JOIN players p ON p.id=a.player_id
        JOIN consents c ON c.player_id=p.id AND c.purpose='analytics' AND c.withdrawn_at IS NULL
        WHERE e.day=${day}::date+1 AND (e.started_at IS NOT NULL OR e.completed_at IS NOT NULL)
      ), people AS (
        SELECT e.surface,e.content_key,e.mode,coalesce(p.account_id,p.id) AS participant,
          bool_or(e.exposed_at IS NOT NULL) AS exposed,bool_or(e.started_at IS NOT NULL) AS started,
          bool_or(e.completed_at IS NOT NULL) AS completed,bool_or(e.shared_at IS NOT NULL) AS shared,
          bool_or(e.replayed_at IS NOT NULL) AS replayed,max(e.feedback) AS rating,
          max(e.duration_band) AS duration,max(e.accuracy_band) AS accuracy
        FROM content_engagement e JOIN analytics_ids a USING(analytics_id) JOIN players p ON p.id=a.player_id
        JOIN consents c ON c.player_id=p.id AND c.purpose='analytics' AND c.withdrawn_at IS NULL
        WHERE e.day=${day}::date
        GROUP BY GROUPING SETS ((e.surface,e.content_key,e.mode,coalesce(p.account_id,p.id)),(e.surface,coalesce(p.account_id,p.id)))
      )
      INSERT INTO content_engagement_daily(day,surface,content_key,mode,participants,exposed,started,completed,shared,replayed,returned,ratings,mean_rating,duration_band_p50,accuracy_band_p50)
      SELECT ${day}::date,surface,coalesce(content_key,'all'),coalesce(mode,'all'),count(*)::int,
        CASE WHEN count(*) FILTER(WHERE exposed)>=20 THEN count(*) FILTER(WHERE exposed)::int END,
        CASE WHEN count(*) FILTER(WHERE started)>=20 THEN count(*) FILTER(WHERE started)::int END,
        CASE WHEN count(*) FILTER(WHERE completed)>=20 THEN count(*) FILTER(WHERE completed)::int END,
        CASE WHEN count(*) FILTER(WHERE shared)>=20 THEN count(*) FILTER(WHERE shared)::int END,
        CASE WHEN count(*) FILTER(WHERE replayed)>=20 THEN count(*) FILTER(WHERE replayed)::int END,
        CASE WHEN count(*) FILTER(WHERE next_day_people.participant IS NOT NULL)>=20 THEN count(*) FILTER(WHERE next_day_people.participant IS NOT NULL)::int END,
        CASE WHEN count(rating)>=20 THEN count(rating)::int END,
        CASE WHEN count(rating)>=20 THEN avg(rating)::real END,
        CASE WHEN count(duration)>=20 THEN percentile_disc(0.5) WITHIN GROUP(ORDER BY duration)::real END,
        CASE WHEN count(accuracy)>=20 THEN percentile_disc(0.5) WITHIN GROUP(ORDER BY accuracy)::real END
      FROM people LEFT JOIN next_day_people USING(participant) GROUP BY surface,content_key,mode HAVING count(*)>=20`;
    await tx.$executeRaw`DELETE FROM content_engagement WHERE day < current_date - 30`;
    await tx.$executeRaw`INSERT INTO content_engagement_runs(day,as_of_day) VALUES(${day}::date,${getTwinDay(new Date())}::date) ON CONFLICT(day) DO UPDATE SET as_of_day=excluded.as_of_day,finished_at=now()`;
    if (dirty) await tx.$executeRaw`DELETE FROM radar_dirty_days WHERE day=${day}::date AND queued_at=${dirty.queued_at}::timestamptz`;
  });
}

export async function rollupDueContentEngagement(db: PrismaClient, now = new Date()) {
  const today = getTwinDay(now);
  const dirty = await db.$queryRaw<{ day: string }[]>`
    SELECT day::text FROM radar_dirty_days WHERE day<${today}::date ORDER BY day LIMIT 6`;
  for (const { day } of dirty) await rollupContentEngagement(db, day);
  if (now.getTime() < dropOpensAt(today).getTime() + 15 * 60_000) return;
  const days = [offsetDate(today, -2), offsetDate(today, -1)];
  const existing = await db.$queryRaw<
    { day: string; as_of_day: string }[]
  >`SELECT day::text,as_of_day::text FROM content_engagement_runs WHERE day IN (${days[0]}::date,${days[1]}::date)`;
  for (const day of days)
    if (!existing.some((row) => row.day === day && row.as_of_day === today))
      await rollupContentEngagement(db, day);
}
