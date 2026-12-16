BEGIN;
ALTER TABLE submissions DROP CONSTRAINT IF EXISTS submissions_drop_player_uniq;
DROP INDEX IF EXISTS submissions_drop_date_player_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS submissions_drop_date_drop_id_player_id_key ON submissions(drop_date,drop_id,player_id);
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS rhythm jsonb;
ALTER TABLE drops ADD COLUMN IF NOT EXISTS pairing_locked_at timestamp(3);
UPDATE drops d SET pairing_locked_at=now() WHERE pairing_locked_at IS NULL AND EXISTS
 (SELECT 1 FROM matches m WHERE m.drop_id=d.id AND NOT m.is_provisional);
ALTER TABLE matches DROP CONSTRAINT IF EXISTS matches_drop_player_a_uniq;
ALTER TABLE matches DROP CONSTRAINT IF EXISTS matches_drop_player_b_uniq;
DROP INDEX IF EXISTS matches_drop_date_player_a_id_key;
DROP INDEX IF EXISTS matches_drop_player_b_final_uniq;
CREATE UNIQUE INDEX IF NOT EXISTS matches_drop_date_drop_id_player_a_id_key ON matches(drop_date,drop_id,player_a_id);
CREATE UNIQUE INDEX matches_drop_player_b_final_uniq ON matches(drop_date,drop_id,player_b_id) WHERE NOT is_provisional AND is_mutual;
ALTER TABLE twin_keeps DROP CONSTRAINT IF EXISTS twin_keeps_single_per_drop;
DROP INDEX IF EXISTS twin_keeps_drop_date_from_player_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS twin_keeps_drop_date_lane_id_from_player_id_key ON twin_keeps(drop_date,lane_id,from_player_id);
CREATE TABLE IF NOT EXISTS discovery_plays (
 player_id text REFERENCES players(id) ON DELETE CASCADE, scope text, kind text,
 choice integer NOT NULL, created_at timestamp(3) NOT NULL DEFAULT now(),
 PRIMARY KEY(player_id,scope,kind));
CREATE INDEX IF NOT EXISTS discovery_plays_scope_kind_idx ON discovery_plays(scope,kind);
COMMIT;
