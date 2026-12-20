CREATE TABLE IF NOT EXISTS duo_challenges (
 id text PRIMARY KEY, orbit_id text NOT NULL REFERENCES orbits(id) ON DELETE CASCADE,
 day integer NOT NULL, round integer NOT NULL CHECK(round IN (0,1)), version integer NOT NULL,
 kind text NOT NULL CHECK(kind IN ('circuit','mirror','rule','words')), seed bigint NOT NULL,
 account_a text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 account_b text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 input_a jsonb, input_b jsonb, result jsonb,
 created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz,
 on_time boolean NOT NULL DEFAULT false, rematch_a timestamptz, rematch_b timestamptz,
 CHECK(account_a <> account_b), UNIQUE(orbit_id,day,round,version)
);
-- next
CREATE INDEX IF NOT EXISTS duo_orbit_history ON duo_challenges(orbit_id,day DESC,round DESC);
-- next
CREATE INDEX IF NOT EXISTS duo_account_a ON duo_challenges(account_a);
-- next
CREATE INDEX IF NOT EXISTS duo_account_b ON duo_challenges(account_b);
