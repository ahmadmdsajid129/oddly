CREATE TABLE party_rooms (
 id text PRIMARY KEY,
 creator text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 host text REFERENCES accounts(id) ON DELETE SET NULL,
 kind text NOT NULL CHECK(kind IN ('friends','twins')),
 capacity smallint NOT NULL CHECK(capacity BETWEEN 2 AND 6),
 invite_hash text UNIQUE,
 phase text NOT NULL DEFAULT 'lobby' CHECK(phase IN ('lobby','play','reveal','finished')),
 match_no smallint NOT NULL DEFAULT 1,
 round_no smallint NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL
);
CREATE INDEX party_rooms_creator ON party_rooms(creator,created_at DESC);
CREATE INDEX party_rooms_expiry ON party_rooms(expires_at);
CREATE TABLE party_members (
 room_id text NOT NULL REFERENCES party_rooms(id) ON DELETE CASCADE,
 account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 seat smallint NOT NULL CHECK(seat BETWEEN 1 AND 24),
 status text NOT NULL CHECK(status IN ('waiting','active','left','removed')),
 ready boolean NOT NULL DEFAULT false,
 sharing boolean NOT NULL DEFAULT false,
 rematch boolean NOT NULL DEFAULT false,
 seen_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(room_id,account_id),
 UNIQUE(room_id,seat)
);
CREATE INDEX party_members_account ON party_members(account_id,room_id) WHERE status IN ('waiting','active');
CREATE TABLE party_rounds (
 room_id text REFERENCES party_rooms(id) ON DELETE CASCADE,
 match_no smallint NOT NULL,
 round_no smallint NOT NULL,
 version smallint NOT NULL,
 game text NOT NULL,
 board jsonb NOT NULL,
 roster smallint[] NOT NULL,
 opens_at timestamptz NOT NULL,
 closes_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','sealed','skipped')),
 PRIMARY KEY(room_id,match_no,round_no)
);
CREATE TABLE party_inputs (
 room_id text NOT NULL,
 match_no smallint NOT NULL,
 round_no smallint NOT NULL,
 account_id text NOT NULL,
 value jsonb NOT NULL,
 submitted_at timestamptz NOT NULL,
 PRIMARY KEY(room_id,match_no,round_no,account_id),
 FOREIGN KEY(room_id,match_no,round_no) REFERENCES party_rounds(room_id,match_no,round_no) ON DELETE CASCADE,
 FOREIGN KEY(room_id,account_id) REFERENCES party_members(room_id,account_id) ON DELETE CASCADE
);
CREATE TABLE party_marks (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 room_id text NOT NULL,
 account_id text NOT NULL,
 mark text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(room_id,account_id) REFERENCES party_members(room_id,account_id) ON DELETE CASCADE
);
CREATE INDEX party_marks_room ON party_marks(room_id,id DESC);
CREATE TABLE party_reminders (
 account_id text PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
 enabled_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE duo_feedback (
 orbit_id text NOT NULL REFERENCES orbits(id) ON DELETE CASCADE,
 account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 day integer NOT NULL,
 rating smallint NOT NULL CHECK(rating BETWEEN 1 AND 5),
 PRIMARY KEY(orbit_id,account_id,day)
);
INSERT INTO app_config(id,key,value,updated_at) VALUES
 ('party-room-cap','party.friends_capacity','6'::jsonb,now()),
 ('party-hour','party.hour_ist','21'::jsonb,now())
 ON CONFLICT(key) DO NOTHING;
