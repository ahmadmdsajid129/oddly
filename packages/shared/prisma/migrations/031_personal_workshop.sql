CREATE TABLE IF NOT EXISTS personal_workshop (
 account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
 kind text NOT NULL CHECK (kind IN ('avatar','replay','capsule','achievement')),
 scope text NOT NULL,
 data jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY (account_id,kind,scope)
);
