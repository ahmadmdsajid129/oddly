CREATE TABLE IF NOT EXISTS friend_comparisons (
 id text PRIMARY KEY, token_hash text NOT NULL UNIQUE,
 owner_account text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 guest_account text REFERENCES accounts(id) ON DELETE CASCADE,
 drop_id text NOT NULL REFERENCES drops(id) ON DELETE CASCADE,
 drop_date date NOT NULL, owner_submission text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 accepted_at timestamptz, completed_at timestamptz, revoked_at timestamptz,
 guest_answers jsonb, result jsonb,
 CHECK (guest_account IS DISTINCT FROM owner_account),
 FOREIGN KEY (owner_submission,drop_date) REFERENCES submissions(id,drop_date) ON DELETE CASCADE
);
-- next
CREATE INDEX IF NOT EXISTS friend_compare_owner_recent ON friend_comparisons(owner_account,created_at DESC);
-- next
CREATE INDEX IF NOT EXISTS friend_compare_guest_recent ON friend_comparisons(guest_account,created_at DESC) WHERE guest_account IS NOT NULL;
