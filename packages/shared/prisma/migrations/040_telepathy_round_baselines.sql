ALTER TABLE telepathy_guesses ADD COLUMN IF NOT EXISTS scoring_version integer NOT NULL DEFAULT 1,
 ADD COLUMN IF NOT EXISTS baseline_pending boolean NOT NULL DEFAULT false;
-- next
CREATE INDEX IF NOT EXISTS telepathy_unsettled_baselines ON telepathy_guesses(orbit_id,drop_date) WHERE baseline_pending;
