CREATE TABLE IF NOT EXISTS account_chat_sanctions(
 account_id text PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 strikes integer NOT NULL DEFAULT 0, muted_until timestamptz, banned boolean NOT NULL DEFAULT false
);
-- next
INSERT INTO account_chat_sanctions(account_id,strikes,muted_until,banned)
SELECT account_id,max(strikes),max(muted_until),bool_or(banned)
FROM orbit_chat_preferences WHERE strikes>0 OR banned OR muted_until IS NOT NULL GROUP BY account_id
ON CONFLICT DO NOTHING;
-- next
CREATE TABLE IF NOT EXISTS account_chat_violations(
 account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 request_id text NOT NULL, orbit_id text REFERENCES orbits(id) ON DELETE SET NULL,
 category text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(account_id,request_id)
);
-- next
CREATE INDEX IF NOT EXISTS account_chat_violations_recent ON account_chat_violations(created_at DESC);
