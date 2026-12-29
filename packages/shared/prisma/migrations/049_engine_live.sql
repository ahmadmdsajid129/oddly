BEGIN;
ALTER TABLE engine_rooms ADD COLUMN IF NOT EXISTS live_started_at timestamptz;
ALTER TABLE engine_rooms ADD COLUMN IF NOT EXISTS live_inputs jsonb NOT NULL DEFAULT '[]';
ALTER TABLE engine_rooms ADD COLUMN IF NOT EXISTS live_result jsonb;
COMMIT;
