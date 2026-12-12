-- ============================================================================
-- Oddly Stage D1 (D1.08): Allow multiple provisional matches per player_b_id
-- 021_provisional_matches_partial_uniq.sql
-- Keeps uniqueness for final locked twins (is_provisional = false).
-- ============================================================================

BEGIN;

ALTER TABLE matches DROP CONSTRAINT IF EXISTS matches_drop_player_b_uniq;
DROP INDEX IF EXISTS matches_drop_player_b_uniq;
CREATE UNIQUE INDEX IF NOT EXISTS matches_drop_player_b_final_uniq
  ON matches (drop_date, player_b_id)
  WHERE (is_provisional = false);

COMMIT;
