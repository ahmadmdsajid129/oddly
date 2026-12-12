-- Oddly Stage C0 (Phase 10V): Server 18+ Age Confirmation Migration
-- 016_stage_c0_age_confirmation.sql

ALTER TABLE players ADD COLUMN IF NOT EXISTS age_confirmed_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_players_age_confirmed_at ON players(age_confirmed_at);

