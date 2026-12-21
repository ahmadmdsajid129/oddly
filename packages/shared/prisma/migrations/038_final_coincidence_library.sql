CREATE TABLE IF NOT EXISTS coincidence_questions (
  id text PRIMARY KEY,
  fingerprint text NOT NULL UNIQUE,
  prompt text NOT NULL,
  option_a text NOT NULL,
  option_b text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved','retired')),
  reserve boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  activated_at timestamptz
);
-- next
CREATE INDEX IF NOT EXISTS coincidence_eligible ON coincidence_questions(reserve,id) WHERE status='approved';
-- next
CREATE TABLE IF NOT EXISTS coincidence_assignments (
  orbit_id text PRIMARY KEY REFERENCES orbits(id) ON DELETE CASCADE,
  question_id text NOT NULL REFERENCES coincidence_questions(id),
  assigned_at timestamptz NOT NULL DEFAULT now()
);
-- next
CREATE TABLE IF NOT EXISTS coincidence_exposures (
  account_id text NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  question_id text NOT NULL REFERENCES coincidence_questions(id),
  reserved_at timestamptz NOT NULL DEFAULT now(),
  seen_at timestamptz,
  PRIMARY KEY(account_id,question_id)
);
-- next
CREATE INDEX IF NOT EXISTS coincidence_exposure_question ON coincidence_exposures(question_id);
-- next
INSERT INTO coincidence_questions(id,fingerprint,prompt,option_a,option_b,status,reserve,activated_at)
VALUES
 ('legacy-0','legacy-0','It''s 2 AM and neither of you can sleep. What are you doing?','Talking about life','Watching something random','approved',true,now()),
 ('legacy-1','legacy-1','You find a free afternoon. Where do you go?','Somewhere familiar','Somewhere new','approved',true,now()),
 ('legacy-2','legacy-2','A song comes on that you both love. What happens?','Sing along','Listen in silence','approved',true,now()),
 ('legacy-3','legacy-3','It starts raining on the way home. What do you do?','Walk in the rain','Find somewhere cozy','approved',true,now()),
 ('legacy-4','legacy-4','You get one unexpected day off. What''s your first move?','Make a little plan','Follow the mood','approved',true,now())
ON CONFLICT(id) DO NOTHING;
-- next
INSERT INTO coincidence_assignments(orbit_id,question_id)
SELECT id,'legacy-' || (SELECT sum(ascii(c)) % 5 FROM regexp_split_to_table(id,'') c)
FROM orbits ON CONFLICT DO NOTHING;
-- next
INSERT INTO coincidence_exposures(account_id,question_id,seen_at)
SELECT DISTINCT p.account_id,a.question_id,now()
FROM coincidence_assignments a JOIN orbits o ON o.id=a.orbit_id
JOIN players p ON p.id IN (o.player_a_id,o.player_b_id)
WHERE p.account_id IS NOT NULL ON CONFLICT DO NOTHING;
