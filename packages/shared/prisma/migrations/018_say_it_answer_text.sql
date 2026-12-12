-- ============================================================================
-- Oddly Stage L6 (Phase 10Q): Say It Free-Text Answers (Gated Behind Gate G4)
-- 018_say_it_answer_text.sql
-- Expand-only migration:
--   1. answer_text: 7-day raw_text retention, 28-day embedding retention
--   2. text_moderation_strikes: 3 strikes in 24h -> 7-day text cooldown
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS answer_text (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  submission_id TEXT NOT NULL,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  lane_id TEXT REFERENCES lanes(id) ON DELETE SET NULL,
  drop_date DATE NOT NULL,
  raw_text VARCHAR(80), -- Hard-purged to NULL after 7 days (purge_raw_at)
  embedding BYTEA, -- 384-d quantized vector, hard-purged after 28 days (purge_all_at)
  archetype_key VARCHAR(40),
  confidence DOUBLE PRECISION,
  purge_raw_at TIMESTAMPTZ NOT NULL,
  purge_all_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_answer_text_player_question_date UNIQUE (player_id, question_id, drop_date)
);

CREATE INDEX IF NOT EXISTS idx_answer_text_purge_raw ON answer_text(purge_raw_at) WHERE raw_text IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_answer_text_purge_all ON answer_text(purge_all_at);
CREATE INDEX IF NOT EXISTS idx_answer_text_lane_date ON answer_text(lane_id, drop_date);
CREATE INDEX IF NOT EXISTS idx_answer_text_player ON answer_text(player_id);

CREATE TABLE IF NOT EXISTS text_moderation_strikes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  player_id TEXT NOT NULL UNIQUE REFERENCES players(id) ON DELETE CASCADE,
  strikes_24h INT NOT NULL DEFAULT 0,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  cooldown_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_text_mod_strikes_cooldown ON text_moderation_strikes(cooldown_until);

COMMIT;

