BEGIN;
CREATE TABLE IF NOT EXISTS engine_projects (
 id text PRIMARY KEY, head text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS engine_revisions (
 id text PRIMARY KEY, project_id text NOT NULL REFERENCES engine_projects(id), parent_id text REFERENCES engine_revisions(id),
 action text NOT NULL CHECK(action IN ('draft','approve','publish','rollback','retire')),
 document jsonb NOT NULL, proofs jsonb NOT NULL DEFAULT '[]', engine_version integer NOT NULL,
 actor text NOT NULL, note text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS engine_revisions_history ON engine_revisions(project_id,created_at DESC,id);
CREATE TABLE IF NOT EXISTS engine_publications (
 project_id text NOT NULL REFERENCES engine_projects(id), day date NOT NULL, revision_id text NOT NULL REFERENCES engine_revisions(id), active boolean NOT NULL,
 PRIMARY KEY(project_id,day)
);
CREATE TABLE IF NOT EXISTS engine_rooms (
 id text PRIMARY KEY, project_id text NOT NULL REFERENCES engine_projects(id), revision_id text NOT NULL REFERENCES engine_revisions(id),
 day date NOT NULL, orbit_id text NOT NULL, account_a text NOT NULL REFERENCES accounts(id), account_b text NOT NULL REFERENCES accounts(id),
 created_at timestamptz NOT NULL DEFAULT now(), CHECK(account_a<>account_b), UNIQUE(project_id,day,orbit_id)
);
CREATE INDEX IF NOT EXISTS engine_rooms_a ON engine_rooms(account_a);
CREATE INDEX IF NOT EXISTS engine_rooms_b ON engine_rooms(account_b);
CREATE TABLE IF NOT EXISTS engine_attempts (
 id text PRIMARY KEY, account_id text NOT NULL REFERENCES accounts(id), project_id text NOT NULL REFERENCES engine_projects(id), revision_id text NOT NULL REFERENCES engine_revisions(id),
 room_id text REFERENCES engine_rooms(id) ON DELETE CASCADE, role smallint NOT NULL CHECK(role IN (0,1)),
 day date NOT NULL, request_id text NOT NULL, started_at timestamptz NOT NULL DEFAULT clock_timestamp(), deadline_at timestamptz NOT NULL,
 result jsonb, inputs jsonb, finished_at timestamptz, UNIQUE(account_id,request_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS engine_one_room_attempt ON engine_attempts(room_id,account_id) WHERE room_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS engine_attempts_owner ON engine_attempts(account_id,day DESC,project_id);
ALTER TABLE content_engagement DROP CONSTRAINT IF EXISTS content_engagement_surface_check;
ALTER TABLE content_engagement ADD CONSTRAINT content_engagement_surface_check CHECK(surface IN ('drop','coincidence','ghost','perception','hidden','duo','friend','navigation','engine'));
COMMIT;
