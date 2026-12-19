ALTER TABLE orbit_stickers ADD COLUMN IF NOT EXISTS sequence bigserial;
-- next
ALTER TABLE orbit_stickers ADD COLUMN IF NOT EXISTS message_kind text NOT NULL DEFAULT 'sticker', ADD COLUMN IF NOT EXISTS body text, ADD COLUMN IF NOT EXISTS client_key text, ADD COLUMN IF NOT EXISTS read_at timestamptz;
-- next
CREATE UNIQUE INDEX IF NOT EXISTS orbit_message_sequence ON orbit_stickers(sequence);
-- next
CREATE UNIQUE INDEX IF NOT EXISTS orbit_message_retry ON orbit_stickers(orbit_id,from_player_id,client_key) WHERE client_key IS NOT NULL;
-- next
CREATE INDEX IF NOT EXISTS orbit_message_recent ON orbit_stickers(orbit_id,sequence DESC);
-- next
CREATE TABLE IF NOT EXISTS orbit_chat_preferences (orbit_id text NOT NULL REFERENCES orbits(id) ON DELETE CASCADE, account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, text_consent boolean NOT NULL DEFAULT false, nudge_day date, strikes integer NOT NULL DEFAULT 0, muted_until timestamptz, banned boolean NOT NULL DEFAULT false, PRIMARY KEY(orbit_id,account_id));
-- next
CREATE TABLE IF NOT EXISTS orbit_chat_reports (id bigserial PRIMARY KEY, orbit_id text NOT NULL REFERENCES orbits(id) ON DELETE CASCADE, reporter text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, subject text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, message_id text NOT NULL, reason text NOT NULL, evidence jsonb NOT NULL, status text NOT NULL DEFAULT 'pending', created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz, UNIQUE(reporter,message_id));
-- next
CREATE INDEX IF NOT EXISTS orbit_chat_report_queue ON orbit_chat_reports(status,created_at DESC);
