ALTER TABLE ot_devices ADD COLUMN IF NOT EXISTS chat_enabled boolean NOT NULL DEFAULT false, ADD COLUMN IF NOT EXISTS drop_enabled boolean NOT NULL DEFAULT true;
-- next
CREATE INDEX IF NOT EXISTS ot_news_chat_pending ON ot_news(recipient, (split_part(ref, ':', 1)), id) WHERE due IS NOT NULL AND kind IN ('chat_message','chat_nudge','coincidence_waiting','chat_unlocked');
-- next
CREATE INDEX IF NOT EXISTS ot_news_chat_recent ON ot_news(recipient, (split_part(ref, ':', 1)), delivered DESC) WHERE delivered IS NOT NULL AND kind IN ('chat_message','chat_nudge','coincidence_waiting','chat_unlocked');
