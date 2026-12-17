BEGIN;
ALTER TABLE hidden_tickets ADD COLUMN IF NOT EXISTS edition smallint NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS started_at timestamptz,
  ADD COLUMN IF NOT EXISTS elapsed integer;
ALTER TABLE ticket_totals ADD COLUMN IF NOT EXISTS sketch_solves integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sketch_counts integer[] NOT NULL DEFAULT ARRAY[0,0,0,0,0];
CREATE INDEX IF NOT EXISTS ticket_clock_rank ON hidden_tickets(day,edition,elapsed) WHERE elapsed IS NOT NULL;
COMMIT;
