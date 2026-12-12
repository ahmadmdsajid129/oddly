-- ============================================================================
-- Oddly Stage L7 (Phase 10R): Super Twin & Lane-Aware Connection Features (P10R.01)
-- 019_super_twin_results.sql
-- Expand-only migration:
--   1. Creates super_twin_results for same-day cross-lane twin alignments (>= 2 lanes, >= 0.80)
--   2. Ensures indexes on lane_id across connection tables
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS super_twin_results (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  drop_date DATE NOT NULL,
  player_a_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  player_b_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  lane_ids JSONB NOT NULL,
  lane_slugs JSONB NOT NULL,
  lane_count INT NOT NULL,
  mean_similarity DOUBLE PRECISION NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_super_twin_pair_date UNIQUE (drop_date, player_a_id, player_b_id)
);

CREATE INDEX IF NOT EXISTS idx_super_twin_drop_date ON super_twin_results(drop_date);
CREATE INDEX IF NOT EXISTS idx_super_twin_player_a ON super_twin_results(player_a_id, drop_date);
CREATE INDEX IF NOT EXISTS idx_super_twin_player_b ON super_twin_results(player_b_id, drop_date);

CREATE INDEX IF NOT EXISTS idx_orbit_expressions_lane ON orbit_expressions(lane_id);
CREATE INDEX IF NOT EXISTS idx_telepathy_guesses_lane ON telepathy_guesses(lane_id);

COMMIT;

