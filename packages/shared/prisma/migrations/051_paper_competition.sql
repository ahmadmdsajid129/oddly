CREATE TABLE paper_editions (
 kind text NOT NULL CHECK(kind IN ('sprint','perception')),
 day date NOT NULL,
 revision_id text REFERENCES engine_revisions(id) ON DELETE SET NULL,
 items jsonb NOT NULL CHECK(jsonb_array_length(items)=5),
 PRIMARY KEY(kind,day)
);
CREATE TABLE paper_rooms (
 id text PRIMARY KEY,
 token_hash text UNIQUE,
 orbit_id text REFERENCES orbits(id) ON DELETE CASCADE,
 host text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 guest text REFERENCES accounts(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('sprint','perception')),
 mode text NOT NULL CHECK(mode IN ('async','live','calm')),
 items jsonb NOT NULL CHECK(jsonb_array_length(items)=5),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NOT NULL,
 revoked_at timestamptz,
 host_ready boolean NOT NULL DEFAULT false,
 guest_ready boolean NOT NULL DEFAULT false,
 starts_at timestamptz,
 host_share boolean NOT NULL DEFAULT false,
 guest_share boolean NOT NULL DEFAULT false,
 host_rematch boolean NOT NULL DEFAULT false,
 guest_rematch boolean NOT NULL DEFAULT false,
 host_connect boolean NOT NULL DEFAULT false,
 guest_connect boolean NOT NULL DEFAULT false,
 rematch text REFERENCES paper_rooms(id) ON DELETE SET NULL,
 friend_orbit text REFERENCES orbits(id) ON DELETE SET NULL,
 CHECK(host <> guest)
);
CREATE INDEX paper_rooms_host ON paper_rooms(host,created_at DESC);
CREATE INDEX paper_rooms_guest ON paper_rooms(guest,created_at DESC);
CREATE INDEX paper_rooms_expiry ON paper_rooms(expires_at);
CREATE TABLE paper_runs (
 id text PRIMARY KEY,
 account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 room_id text REFERENCES paper_rooms(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('sprint','perception')),
 day date,
 items jsonb CHECK(jsonb_array_length(items)=5),
 answers jsonb NOT NULL DEFAULT '[]' CHECK(jsonb_array_length(answers)<=5),
 round_at timestamptz NOT NULL,
 finish_by timestamptz NOT NULL,
 elapsed integer NOT NULL DEFAULT 0,
 score integer,
 finished_at timestamptz,
 CHECK(room_id IS NOT NULL OR day IS NOT NULL OR items IS NOT NULL)
);
CREATE UNIQUE INDEX paper_runs_room_account ON paper_runs(room_id,account_id) WHERE room_id IS NOT NULL;
CREATE UNIQUE INDEX paper_runs_daily_account ON paper_runs(account_id,kind,day) WHERE day IS NOT NULL;
CREATE INDEX paper_runs_daily_scores ON paper_runs(kind,day,score DESC) WHERE score IS NOT NULL AND day IS NOT NULL;
CREATE INDEX paper_runs_practice ON paper_runs(account_id,round_at) WHERE items IS NOT NULL;
CREATE TABLE paper_pair_consent (
 orbit_id text NOT NULL REFERENCES orbits(id) ON DELETE CASCADE,
 account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 day date NOT NULL,
 PRIMARY KEY(orbit_id,account_id,day)
);
