ALTER TABLE paper_rooms DROP CONSTRAINT paper_rooms_mode_check;
ALTER TABLE paper_rooms ADD CONSTRAINT paper_rooms_mode_check CHECK(mode IN ('async','live','calm','predict'));
ALTER TABLE paper_runs ADD COLUMN guesses jsonb CHECK(jsonb_array_length(guesses)=5);
