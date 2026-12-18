CREATE TABLE IF NOT EXISTS twin_scrapbook (
 account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 submission_id text NOT NULL,
 drop_date date NOT NULL,
 stamp text NOT NULL CHECK (stamp IN ('spark','same-page','surprise','remember')),
 saved_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (account_id, submission_id, drop_date),
 FOREIGN KEY (submission_id, drop_date) REFERENCES submissions(id, drop_date) ON DELETE CASCADE
);
-- next
CREATE INDEX IF NOT EXISTS twin_scrapbook_recent ON twin_scrapbook(account_id,saved_at DESC);
