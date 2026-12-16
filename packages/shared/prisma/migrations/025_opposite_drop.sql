BEGIN;
ALTER TABLE anti_twin_results ADD COLUMN IF NOT EXISTS drop_id text;
UPDATE anti_twin_results a SET drop_id=s.drop_id FROM submissions s
WHERE a.drop_id IS NULL AND a.opposite_submission_ref=s.id AND a.drop_date=s.drop_date;
-- Keep orphaned historical rows separate from active Drops.
UPDATE anti_twin_results SET drop_id='legacy' WHERE drop_id IS NULL;
ALTER TABLE anti_twin_results ALTER COLUMN drop_id SET NOT NULL;
ALTER TABLE anti_twin_results DROP CONSTRAINT IF EXISTS anti_twin_results_pk;
ALTER TABLE anti_twin_results DROP CONSTRAINT IF EXISTS anti_twin_results_pkey;
ALTER TABLE anti_twin_results ADD PRIMARY KEY(drop_date,drop_id,player_id);
COMMIT;
