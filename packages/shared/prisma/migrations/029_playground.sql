CREATE TABLE ot_news (
 id bigserial PRIMARY KEY, recipient text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 peer text REFERENCES accounts(id) ON DELETE CASCADE, kind text NOT NULL, ref text NOT NULL,
 created timestamptz DEFAULT now(), seen timestamptz, due timestamptz DEFAULT now(), attempts int DEFAULT 0,
 delivered timestamptz, UNIQUE(recipient,kind,ref), CHECK(peer IS DISTINCT FROM recipient)
);
-- next
CREATE INDEX ot_news_recent ON ot_news(recipient,id DESC);
-- next
CREATE INDEX ot_news_due ON ot_news(due) WHERE due IS NOT NULL;
-- next
CREATE TABLE ot_devices (endpoint text PRIMARY KEY, recipient text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, keys jsonb NOT NULL, enabled boolean NOT NULL DEFAULT true);
-- next
CREATE INDEX ot_devices_owner ON ot_devices(recipient);
-- next
CREATE VIEW ot_visible AS SELECT n.* FROM ot_news n
 JOIN accounts a ON a.id=n.recipient LEFT JOIN accounts b ON b.id=n.peer
 WHERE a.deleted_at IS NULL AND b.deleted_at IS NULL AND NOT EXISTS (
 SELECT 1 FROM blocks x JOIN players p ON p.id=x.blocker_id JOIN players q ON q.id=x.blocked_id
 WHERE (p.account_id=n.recipient AND q.account_id=n.peer) OR (p.account_id=n.peer AND q.account_id=n.recipient));
-- next
CREATE FUNCTION ot_recap() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO ot_news(recipient,peer,kind,ref)
 SELECT DISTINCT ON (p.account_id) p.account_id,q.account_id,
 CASE WHEN q.id IS NULL THEN 'recap' WHEN m.similarity_score=1 THEN 'perfect'
 WHEN m.history_days>0 AND EXISTS(SELECT 1 FROM matches h WHERE h.player_a_id=p.id AND h.player_b_id=q.id AND h.is_mutual AND NOT h.is_provisional AND h.drop_date<NEW.drop_date) THEN 'reunion' ELSE 'twin' END,
 NEW.id
 FROM submissions s JOIN players p ON p.id=s.player_id
 LEFT JOIN matches m ON m.drop_id=NEW.id AND m.drop_date=NEW.drop_date AND m.player_a_id=p.id AND m.is_mutual AND NOT m.is_provisional
 LEFT JOIN players q ON q.id=m.player_b_id
 WHERE s.drop_id=NEW.id AND s.drop_date=NEW.drop_date AND p.account_id IS NOT NULL AND p.account_id IS DISTINCT FROM q.account_id
 AND NOT s.is_bot_flagged AND s.is_synthetic IS NOT TRUE AND p.is_synthetic IS NOT TRUE
 ORDER BY p.account_id,m.similarity_score DESC NULLS LAST ON CONFLICT DO NOTHING;
 RETURN NULL;
END $$;
-- next
CREATE CONSTRAINT TRIGGER ot_final AFTER UPDATE ON drops DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
 WHEN (NEW.pairing_locked_at IS NOT NULL AND OLD.pairing_locked_at IS NULL) EXECUTE FUNCTION ot_recap();
-- next
CREATE FUNCTION ot_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a text; b text;
BEGIN
 IF TG_TABLE_NAME='hidden_tickets' THEN
  IF NEW.partner IS NOT NULL AND OLD.partner IS NULL THEN
   INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(NEW.account,NEW.partner,'hidden',NEW.day::text) ON CONFLICT DO NOTHING;
  END IF;
 ELSIF TG_TABLE_NAME='twin_keeps' THEN
  SELECT account_id INTO a FROM players WHERE id=NEW.from_player_id;
  SELECT account_id INTO b FROM players WHERE id=NEW.to_player_id;
  IF a IS NOT NULL AND b IS NOT NULL AND a<>b AND NEW.status='pending' THEN
   INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(b,a,'keep',NEW.id) ON CONFLICT DO NOTHING;
  END IF;
 ELSE
  IF TG_TABLE_NAME='ticket_halves' THEN
   SELECT p.account_id,q.account_id INTO a,b FROM orbits o JOIN players p ON p.id=o.player_a_id JOIN players q ON q.id=o.player_b_id WHERE o.id=NEW.orbit AND o.status='active';
   IF a IS NOT NULL AND b IS NOT NULL AND NEW.account IN (a,b) AND a<>b THEN
    INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(CASE WHEN a=NEW.account THEN b ELSE a END,NEW.account,'half',NEW.orbit||':'||NEW.day) ON CONFLICT DO NOTHING;
   END IF;
  ELSE
   SELECT account_id INTO a FROM players WHERE id=NEW.player_a_id;
   SELECT account_id INTO b FROM players WHERE id=NEW.player_b_id;
   IF a IS NOT NULL AND b IS NOT NULL AND a<>b AND NEW.status='active' THEN
    INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(a,b,'orbit',NEW.id),(b,a,'orbit',NEW.id) ON CONFLICT DO NOTHING;
   END IF;
  END IF;
 END IF;
 RETURN NULL;
END $$;
-- next
CREATE TRIGGER ot_hidden AFTER UPDATE OF partner ON hidden_tickets FOR EACH ROW EXECUTE FUNCTION ot_event();
-- next
CREATE TRIGGER ot_half AFTER INSERT ON ticket_halves FOR EACH ROW EXECUTE FUNCTION ot_event();
-- next
CREATE TRIGGER ot_orbit AFTER INSERT ON orbits FOR EACH ROW EXECUTE FUNCTION ot_event();
-- next
CREATE TRIGGER ot_keep AFTER INSERT ON twin_keeps FOR EACH ROW EXECUTE FUNCTION ot_event();
-- next
CREATE TABLE ot_weeks(id bigserial PRIMARY KEY, monday int NOT NULL, games jsonb NOT NULL, actor text NOT NULL, action text NOT NULL, created timestamptz DEFAULT now());
-- next
CREATE INDEX ot_week ON ot_weeks(monday,id DESC);
-- next
CREATE TABLE ot_runs(account text REFERENCES accounts(id) ON DELETE CASCADE, day int, game jsonb NOT NULL, start_at timestamptz, attempts int DEFAULT 0, misses int DEFAULT 0, hinted boolean DEFAULT false, point int[], PRIMARY KEY(account,day));
-- next
CREATE INDEX ot_run_day ON ot_runs(day);
