CREATE TABLE game_ranking_opt_ins (
  account_id text PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  alias_seed text NOT NULL UNIQUE,
  enabled_at timestamptz NOT NULL
);
CREATE TABLE game_season_stamps (
  account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  season_start date NOT NULL,
  stamp text NOT NULL CHECK (stamp IN ('season_regular','personal_progress','duo_regular')),
  earned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id,season_start,stamp)
);
CREATE TABLE game_season_closures (
  season_start date PRIMARY KEY,
  scoring_version smallint NOT NULL,
  settled_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX paper_runs_rank_window ON paper_runs(kind,day,account_id) INCLUDE (score,finished_at)
  WHERE day IS NOT NULL AND score IS NOT NULL AND room_id IS NULL AND items IS NULL;
CREATE INDEX duo_challenges_rank_window ON duo_challenges(day,orbit_id)
  WHERE round=0 AND result IS NOT NULL AND completed_at IS NOT NULL;
INSERT INTO app_config(id,key,value,updated_at) VALUES
  ('rankings-enabled','rankings.enabled','true'::jsonb,now()),
  ('rankings-floor','rankings.min_pool','20'::jsonb,now())
ON CONFLICT(key) DO NOTHING;
