CREATE INDEX IF NOT EXISTS account_chat_violation_account_recent ON account_chat_violations(account_id,created_at DESC);
