import { getTwinDay, offsetDate, type PrismaClient } from "@oddly/shared";

const SEASON_ANCHOR = "2026-12-28";
const ONE_DAY = 86_400_000;
export const dayNo = (day: string) => Date.parse(day) / ONE_DAY;

export function competitionWindows(today: string) {
  const day = new Date(today);
  const season = offsetDate(
    SEASON_ANCHOR,
    28 * Math.floor((dayNo(today) - dayNo(SEASON_ANCHOR)) / 28)
  );
  return {
    daily: { from: offsetDate(today, -1), until: today },
    weekly: { from: offsetDate(today, -((day.getUTCDay() + 6) % 7)), until: today },
    season: { from: season, until: today, ends: offsetDate(season, 28) },
  };
}

export async function settleGameSeasons(db: PrismaClient, now = new Date()) {
  const today = getTwinDay(now);
  const { season } = competitionWindows(today);
  const earliest = offsetDate(season.from, -28 * 12);
  await db.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext('game-seasons-v1'))`;
      await tx.$executeRaw`
      WITH missing AS (
        SELECT g::date AS season FROM generate_series(
          greatest(${earliest}::date, ${SEASON_ANCHOR}::date)::timestamp,
          (${season.from}::date - 28)::timestamp, interval '28 days') g
        WHERE NOT EXISTS (SELECT 1 FROM game_season_closures c WHERE c.season_start=g::date)
      ), paper AS (
        SELECT r.account_id,m.season,r.kind,r.day,CASE WHEN r.kind='sprint' THEN r.score*20 ELSE r.score END score
        FROM missing m JOIN paper_runs r ON r.day>=m.season AND r.day<m.season+28
        JOIN game_ranking_opt_ins i ON i.account_id=r.account_id AND i.enabled_at<=r.finished_at
        JOIN accounts a ON a.id=r.account_id AND a.deleted_at IS NULL
        WHERE r.score IS NOT NULL AND r.room_id IS NULL AND r.items IS NULL
          AND EXISTS (SELECT 1 FROM players p WHERE p.account_id=r.account_id AND p.age_confirmed_at IS NOT NULL AND p.is_synthetic IS NOT TRUE)
      ), halves AS (
        SELECT account_id,season,kind
        FROM paper GROUP BY account_id,season,kind
        HAVING count(*) FILTER (WHERE day<season+14)>=2 AND count(*) FILTER (WHERE day>=season+14)>=2
          AND avg(score) FILTER (WHERE day>=season+14)>=avg(score) FILTER (WHERE day<season+14)+10
      ), duo AS (
        SELECT entries.account_id,m.season,d.day FROM missing m
        JOIN duo_challenges d ON d.day>=m.season-date '1970-01-01' AND d.day<m.season-date '1970-01-01'+28
        JOIN orbits o ON o.id=d.orbit_id AND o.status='active'
        JOIN players pa ON pa.id=o.player_a_id AND pa.age_confirmed_at IS NOT NULL AND pa.is_synthetic IS NOT TRUE
        JOIN players pb ON pb.id=o.player_b_id AND pb.age_confirmed_at IS NOT NULL AND pb.is_synthetic IS NOT TRUE
        JOIN game_ranking_opt_ins ia ON ia.account_id=d.account_a AND ia.enabled_at<=d.completed_at
        JOIN game_ranking_opt_ins ib ON ib.account_id=d.account_b AND ib.enabled_at<=d.completed_at
        CROSS JOIN LATERAL (VALUES(d.account_a),(d.account_b)) entries(account_id)
        WHERE d.on_time AND d.round=0 AND d.result IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM blocks b JOIN players p ON p.id=b.blocker_id JOIN players q ON q.id=b.blocked_id
            WHERE (p.account_id=d.account_a AND q.account_id=d.account_b) OR
                  (q.account_id=d.account_a AND p.account_id=d.account_b))
      ), awards AS (
        SELECT account_id,season,'season_regular' stamp FROM paper GROUP BY account_id,season HAVING count(DISTINCT day)>=7
        UNION SELECT account_id,season,'personal_progress' FROM halves
        UNION SELECT account_id,season,'duo_regular' FROM duo GROUP BY account_id,season HAVING count(DISTINCT day)>=3
      ), earned AS (
        INSERT INTO game_season_stamps(account_id,season_start,stamp)
        SELECT account_id,season,stamp FROM awards ON CONFLICT DO NOTHING
      )
      INSERT INTO game_season_closures(season_start,scoring_version)
      SELECT season,1 FROM missing ON CONFLICT DO NOTHING`;
    },
    { timeout: 20000 }
  );
}
