ALTER TABLE content_engagement DROP CONSTRAINT content_engagement_surface_check
-- next
ALTER TABLE content_engagement ADD CONSTRAINT content_engagement_surface_check CHECK(surface IN ('drop','coincidence','ghost','perception','hidden','duo','friend','navigation','engine','sprint','notification'))
-- next
CREATE TABLE radar_privacy (singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), epoch bigint NOT NULL DEFAULT 0)
-- next
INSERT INTO radar_privacy(singleton) VALUES(true)
-- next
CREATE TABLE radar_dirty_days (day date PRIMARY KEY, queued_at timestamptz NOT NULL DEFAULT clock_timestamp())
-- next
CREATE FUNCTION radar_forget_engagement() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  INSERT INTO radar_dirty_days(day)
    SELECT DISTINCT forgotten.day - lag.n FROM forgotten CROSS JOIN (VALUES(0),(1)) lag(n)
    WHERE forgotten.day >= CURRENT_DATE-30
    ON CONFLICT(day) DO UPDATE SET queued_at=clock_timestamp();
  IF FOUND THEN UPDATE radar_privacy SET epoch=epoch+1 WHERE singleton; END IF;
  RETURN NULL;
END
$body$
-- next
CREATE TRIGGER radar_forget_engagement AFTER DELETE ON content_engagement
REFERENCING OLD TABLE AS forgotten FOR EACH STATEMENT EXECUTE FUNCTION radar_forget_engagement()
-- next
CREATE TABLE radar_runs (
  day date PRIMARY KEY, epoch bigint NOT NULL, fingerprint text NOT NULL, version text NOT NULL,
  dataset jsonb NOT NULL, artifact jsonb NOT NULL, report jsonb NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT clock_timestamp()
)
-- next
CREATE TABLE radar_policy (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  mode text NOT NULL DEFAULT 'shadow' CHECK(mode IN ('shadow','paused','curated','model')),
  revision int NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
)
-- next
INSERT INTO radar_policy(singleton) VALUES(true)
-- next
CREATE TABLE radar_slots (
  kind text NOT NULL CHECK(kind IN ('sprint','perception')), day date NOT NULL,
  status text NOT NULL CHECK(status IN ('candidate','published','override','rolled_back','empty')),
  project_id text REFERENCES engine_projects(id) ON DELETE SET NULL,
  revision_id text REFERENCES engine_revisions(id) ON DELETE SET NULL,
  source_revision text REFERENCES engine_revisions(id) ON DELETE SET NULL,
  policy_version int NOT NULL,
  reason text NOT NULL,
  model_fingerprint text,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(kind,day)
)
-- next
CREATE TABLE radar_alerts (
  code text PRIMARY KEY, message text NOT NULL,
  opened_at timestamptz NOT NULL DEFAULT clock_timestamp(), resolved_at timestamptz
)
-- next
CREATE INDEX radar_approved_editions ON engine_revisions((document->>'edition'),created_at DESC) WHERE action='approve' AND document ? 'edition'
-- next
ALTER TABLE paper_runs ADD COLUMN started_at timestamptz NOT NULL DEFAULT clock_timestamp()
