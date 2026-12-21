BEGIN;
CREATE TABLE IF NOT EXISTS content_engagement (
  analytics_id text NOT NULL REFERENCES analytics_ids(analytics_id) ON DELETE CASCADE,
  day date NOT NULL,
  surface text NOT NULL CHECK (surface IN ('drop','coincidence','ghost','perception','hidden','duo','friend','navigation')),
  content_key text NOT NULL CHECK (length(content_key) BETWEEN 1 AND 120),
  mode text NOT NULL CHECK (mode IN ('daily','orbit','practice','friend','navigation')),
  exposed_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  shared_at timestamptz,
  replayed_at timestamptz,
  duration_band smallint CHECK(duration_band BETWEEN 0 AND 15),
  accuracy_band smallint CHECK(accuracy_band BETWEEN 0 AND 10),
  feedback smallint CHECK(feedback BETWEEN 1 AND 5),
  PRIMARY KEY(day, surface, content_key, mode, analytics_id)
);
CREATE INDEX IF NOT EXISTS content_engagement_identity ON content_engagement(analytics_id);
CREATE TABLE IF NOT EXISTS content_engagement_daily (
  day date NOT NULL,
  surface text NOT NULL,
  content_key text NOT NULL,
  mode text NOT NULL,
  participants integer NOT NULL CHECK(participants >= 20),
  exposed integer, started integer, completed integer, shared integer, replayed integer, returned integer,
  ratings integer, mean_rating real, duration_band_p50 real, accuracy_band_p50 real,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(day,surface,content_key,mode)
);
CREATE TABLE IF NOT EXISTS content_engagement_runs (day date PRIMARY KEY, as_of_day date NOT NULL, finished_at timestamptz NOT NULL DEFAULT now());
COMMIT;
