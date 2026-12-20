CREATE TABLE IF NOT EXISTS daily_game_levels (
 id bigserial PRIMARY KEY, game text NOT NULL CHECK(game IN ('ghost','perception')), day integer NOT NULL,
 action text NOT NULL CHECK(action IN ('draft','approve','publish','rollback')), level jsonb NOT NULL,
 actor text NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(), engine_version integer NOT NULL DEFAULT 1
);
-- next
CREATE INDEX IF NOT EXISTS daily_game_levels_recent ON daily_game_levels(game,day,id DESC);
-- next
CREATE INDEX IF NOT EXISTS daily_game_levels_published ON daily_game_levels(game,day,id DESC) WHERE action IN ('publish','rollback');
-- next
ALTER TABLE daily_game_attempts ADD COLUMN IF NOT EXISTS level_id bigint REFERENCES daily_game_levels(id);
-- next
ALTER TABLE daily_game_records ADD COLUMN IF NOT EXISTS level_id bigint REFERENCES daily_game_levels(id);
