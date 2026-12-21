ALTER TABLE coincidence_questions
  ADD COLUMN IF NOT EXISTS language text NOT NULL DEFAULT 'en',
  ADD COLUMN IF NOT EXISTS topic text NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS concept_tokens text[] NOT NULL DEFAULT '{}';
-- next
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS coincidence_language text NOT NULL DEFAULT 'en';
-- next
UPDATE coincidence_questions SET concept_tokens=ARRAY(
  SELECT DISTINCT word FROM regexp_split_to_table(lower(prompt || ' ' || option_a || ' ' || option_b), '[^[:alnum:]]+') word
  WHERE length(word)>=3 AND word NOT IN ('the','you','your','what','are','and','with','have','would','will','that','for','this','when','which')
) WHERE cardinality(concept_tokens)=0;
-- next
CREATE INDEX IF NOT EXISTS coincidence_concepts ON coincidence_questions USING gin(concept_tokens);
-- next
CREATE INDEX IF NOT EXISTS coincidence_language_eligible ON coincidence_questions(language,reserve,id) WHERE status='approved';
