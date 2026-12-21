ALTER TABLE account_chat_violations
 ADD COLUMN IF NOT EXISTS evidence jsonb,
 ADD COLUMN IF NOT EXISTS review_status text NOT NULL DEFAULT 'confirmed',
 ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
-- next
CREATE INDEX IF NOT EXISTS chat_violation_review ON account_chat_violations(review_status,created_at DESC);
