-- Stage A3: Admin Mission Control Precomputed Read Models & Job State
-- Non-breaking additive tables; never scanned unboundedly by player routes.

CREATE TABLE IF NOT EXISTS admin_rollup_daily (
  date       DATE NOT NULL,
  lane       TEXT NOT NULL,
  metric     TEXT NOT NULL,
  value      DOUBLE PRECISION NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (date, lane, metric)
);

CREATE TABLE IF NOT EXISTS admin_rollup_hourly (
  hour_ts    TIMESTAMPTZ NOT NULL,
  lane       TEXT NOT NULL,
  metric     TEXT NOT NULL,
  value      DOUBLE PRECISION NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (hour_ts, lane, metric)
);

CREATE INDEX IF NOT EXISTS idx_admin_rollup_hourly_updated
  ON admin_rollup_hourly (updated_at);

CREATE TABLE IF NOT EXISTS admin_counters (
  key        TEXT PRIMARY KEY,
  value      BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_overview_snapshot (
  id           TEXT PRIMARY KEY,
  payload      JSONB NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_job_state (
  job_name   TEXT PRIMARY KEY,
  watermark  TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_job (
  id          UUID PRIMARY KEY,
  kind        TEXT NOT NULL,
  state       TEXT NOT NULL,
  progress    INTEGER NOT NULL DEFAULT 0,
  params_hash TEXT NOT NULL,
  result_ref  TEXT,
  created_by  TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  error       TEXT
);

CREATE INDEX IF NOT EXISTS idx_admin_job_cursor
  ON admin_job (created_at DESC, id DESC);

