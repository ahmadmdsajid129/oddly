-- ============================================================================
-- Oddly Stage L9/L10 (Phase 10T / 10U): Evergreen Bonus Pool & Badge Config
-- 020_bonus_pool_questions.sql
-- Expand-only migration.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS bonus_pool_questions (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  prompt VARCHAR(280) NOT NULL,
  option_a VARCHAR(120) NOT NULL,
  option_b VARCHAR(120) NOT NULL,
  format VARCHAR(20) NOT NULL DEFAULT 'pick1',
  entropy_estimate DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bonus_pool_active ON bonus_pool_questions(is_active);

-- Seed 3 baseline evergreen questions idempotently
INSERT INTO bonus_pool_questions (id, prompt, option_a, option_b, format, entropy_estimate, is_active)
VALUES
  ('bonus-q1', 'A sudden rainstorm starts outside while you are cozy inside:', 'Open the window to listen and smell the wet earth', 'Pull the curtains shut and put on headphones', 'pick1', 1.0, true),
  ('bonus-q2', 'You find an unmarked wooden door in a familiar building:', 'Turn the handle and peek inside immediately', 'Ignore it and keep walking on your path', 'pick1', 1.0, true),
  ('bonus-q3', 'Midnight snack preference:', 'Something crunchy and salty', 'Something sweet and warm', 'pick1', 1.0, true)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE collector_badge_definitions ADD COLUMN IF NOT EXISTS threshold INT NOT NULL DEFAULT 1;
ALTER TABLE collector_badge_definitions ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

COMMIT;

