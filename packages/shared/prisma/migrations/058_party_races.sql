ALTER TABLE party_rooms DROP CONSTRAINT IF EXISTS party_rooms_capacity_check;
ALTER TABLE party_rooms ADD CONSTRAINT party_rooms_capacity_check CHECK(capacity BETWEEN 2 AND 8);
UPDATE app_config SET value='8'::jsonb,updated_at=now()
WHERE key='party.friends_capacity' AND value='6'::jsonb;
