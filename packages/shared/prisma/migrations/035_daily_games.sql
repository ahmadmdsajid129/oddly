CREATE TABLE IF NOT EXISTS daily_game_records (
 account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 game text NOT NULL CHECK(game IN ('ghost','perception')), day integer NOT NULL, version integer NOT NULL,
 first_score integer NOT NULL, best_score integer NOT NULL, best_input jsonb NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(account_id,game,day,version)
);
-- next
CREATE INDEX IF NOT EXISTS daily_game_cohort ON daily_game_records(game,day,version,first_score);
-- next
CREATE TABLE IF NOT EXISTS daily_game_attempts (
 id text PRIMARY KEY, account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 game text NOT NULL, day integer NOT NULL, version integer NOT NULL, started_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz, score integer, CHECK(game IN ('ghost','perception'))
);
-- next
CREATE INDEX IF NOT EXISTS game_attempt_owner ON daily_game_attempts(account_id,started_at DESC);
-- next
CREATE TABLE IF NOT EXISTS daily_game_sharing (
 orbit_id text NOT NULL REFERENCES orbits(id) ON DELETE CASCADE,
 account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 game text NOT NULL CHECK(game IN ('ghost','perception')), enabled boolean NOT NULL DEFAULT false,
 PRIMARY KEY(orbit_id,account_id,game)
);
-- next
CREATE TABLE IF NOT EXISTS daily_game_aggregates (
 game text NOT NULL, day integer NOT NULL, version integer NOT NULL, population integer NOT NULL, histogram jsonb NOT NULL,
 PRIMARY KEY(game,day,version)
);
