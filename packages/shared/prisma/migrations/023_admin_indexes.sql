-- Stage A4/A5/A6: Bounded Admin Query Indexes (Keyset Cursor & Search)

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_questions_admin_cursor
  ON questions (lane_id, status, updated_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_questions_approved_partial
  ON questions (lane_id, updated_at DESC)
  WHERE status = 'approved';

CREATE INDEX IF NOT EXISTS idx_questions_prompt_trgm
  ON questions USING GIN (prompt gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_drops_lane_date
  ON drops (lane_id, drop_date);

CREATE INDEX IF NOT EXISTS idx_players_admin_cursor
  ON players (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_players_region_created
  ON players (region, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_reports_admin_cursor
  ON reports (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_reports_open_partial
  ON reports (status, created_at ASC)
  WHERE status = 'pending';

