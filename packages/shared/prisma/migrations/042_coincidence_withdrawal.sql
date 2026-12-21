ALTER TABLE coincidence_questions DROP CONSTRAINT IF EXISTS coincidence_questions_status_check;
-- next
ALTER TABLE coincidence_questions ADD CONSTRAINT coincidence_questions_status_check CHECK(status IN ('draft','approved','retired','withdrawn'));
-- next
CREATE TABLE IF NOT EXISTS coincidence_withdrawals (
 orbit_id text NOT NULL REFERENCES orbits(id) ON DELETE CASCADE,
 question_id text NOT NULL REFERENCES coincidence_questions(id),
 withdrawn_at timestamptz NOT NULL DEFAULT now(),
 reason text NOT NULL,
 PRIMARY KEY(orbit_id,question_id)
);
