BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS idx_orbits_active_pair ON orbits (player_a_id, player_b_id) WHERE status = 'active';
CREATE TABLE IF NOT EXISTS orbit_stickers (
  id TEXT PRIMARY KEY,
  orbit_id TEXT NOT NULL REFERENCES orbits(id) ON DELETE CASCADE,
  from_player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  expression_key VARCHAR(50) NOT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS orbit_stickers_orbit_id_created_at_idx ON orbit_stickers(orbit_id, created_at);
COMMIT;
