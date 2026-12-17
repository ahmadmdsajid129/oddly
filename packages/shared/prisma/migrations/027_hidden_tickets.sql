BEGIN;
CREATE TABLE IF NOT EXISTS hidden_tickets (
  account text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  day integer NOT NULL,
  route smallint CHECK (route BETWEEN 0 AND 4),
  moves integer NOT NULL DEFAULT 0,
  last_try timestamptz,
  seeking boolean NOT NULL DEFAULT false,
  partner text REFERENCES accounts(id) ON DELETE SET NULL,
  PRIMARY KEY (account, day),
  UNIQUE(day,partner),
  CHECK (partner <> account)
);
CREATE INDEX IF NOT EXISTS hidden_waiting ON hidden_tickets(day,route) WHERE seeking AND partner IS NULL;
CREATE TABLE IF NOT EXISTS ticket_totals (
  day integer PRIMARY KEY,
  found integer NOT NULL DEFAULT 0,
  solved integer NOT NULL DEFAULT 0,
  counts integer[] NOT NULL DEFAULT ARRAY[0,0,0,0,0]
);
CREATE TABLE IF NOT EXISTS ticket_halves (
  orbit text NOT NULL REFERENCES orbits(id) ON DELETE CASCADE,
  day integer NOT NULL,
  account text NOT NULL,
  sent smallint NOT NULL CHECK (sent BETWEEN 0 AND 4),
  answered boolean NOT NULL DEFAULT false,
  PRIMARY KEY (orbit,day,account),
  FOREIGN KEY(account,day) REFERENCES hidden_tickets(account,day) ON DELETE CASCADE
);
COMMIT;
