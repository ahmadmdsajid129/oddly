CREATE FUNCTION radar_forget_identity() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
  IF EXISTS(SELECT 1 FROM forgotten_ids)
  THEN UPDATE radar_privacy SET epoch=epoch+1 WHERE singleton; END IF;
  RETURN NULL;
END
$body$
-- next
CREATE TRIGGER radar_forget_identity AFTER DELETE ON analytics_ids
REFERENCING OLD TABLE AS forgotten_ids FOR EACH STATEMENT EXECUTE FUNCTION radar_forget_identity()
