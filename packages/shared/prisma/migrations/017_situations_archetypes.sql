-- ============================================================================
-- Oddly Stage L5 (Phase 10P): Situations Lane — Cards First (P10P.01)
-- 017_situations_archetypes.sql
-- Expand-only migration:
--   1. Creates text_archetypes with the 8 closed non-evaluative behavioral archetypes
--   2. Creates style_tags mapping question reaction options to archetypes
-- ============================================================================

BEGIN;

-- 1. text_archetypes — 8 closed non-evaluative style labels (Rule L7)
CREATE TABLE IF NOT EXISTS text_archetypes (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  archetype_key VARCHAR(40) NOT NULL UNIQUE,
  label VARCHAR(80) NOT NULL,
  description TEXT NOT NULL,
  tone_guidance TEXT NOT NULL,
  example_phrase TEXT NOT NULL,
  accent_token VARCHAR(30) NOT NULL DEFAULT 'lavender',
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_text_archetypes_active ON text_archetypes(is_active, sort_order);

-- Seed the 8 closed non-evaluative archetypes idempotently
INSERT INTO text_archetypes (id, archetype_key, label, description, tone_guidance, example_phrase, accent_token, sort_order)
VALUES
  ('00000000-0000-4000-b000-000000000001', 'calm', 'The Calm Anchor', 'Steady and unfazed when unexpected moments land; you let the dust settle before making a move.', 'Grounded, soothing, mature', 'Take a breath, wait ten seconds, and see what happens.', 'mint', 1),
  ('00000000-0000-4000-b000-000000000002', 'playful', 'The Playful Spark', 'Disarms awkwardness with warmth and humor, keeping the room light without punching down.', 'Warm, witty, non-sarcastic', 'Make a quick joke to break the ice and laugh it off.', 'sun', 2),
  ('00000000-0000-4000-b000-000000000003', 'shy', 'The Quiet Observer', 'Reads the room first and speaks when ready; thoughtful, observant, and gentle in pace.', 'Thoughtful, observant, gentle', 'Step back, watch how others react, and smile quietly.', 'lavender', 3),
  ('00000000-0000-4000-b000-000000000004', 'bold', 'The Direct Mover', 'Cuts cleanly through hesitation and acts with clarity when others are still deciding.', 'Clear, decisive, straightforward', 'Walk right up, speak plainly, and ask directly.', 'coral', 4),
  ('00000000-0000-4000-b000-000000000005', 'guarded', 'The Guarded Shield', 'Protects personal boundaries with care, keeping details close while staying polite.', 'Careful, self-reliant, cautious', 'Politely deflect, keep personal details private, and move on.', 'lilac', 5),
  ('00000000-0000-4000-b000-000000000006', 'over_the_moon', 'The Over-the-Moon', 'Brings genuine enthusiasm and wears warmth openly when something sparks joy.', 'Enthusiastic, expressive, open', 'Gasp, grin widely, and tell them how excited you are.', 'sun', 6),
  ('00000000-0000-4000-b000-000000000007', 'deflecting', 'The Master Deflector', 'Changes the subject smoothly and diffuses tension so everyone stays comfortable.', 'Diplomatic, agile, smooth', 'Acknowledge it smoothly, pivot to something else, and keep moving.', 'mint', 7),
  ('00000000-0000-4000-b000-000000000008', 'curious', 'The Curious Detective', 'Wants the full story before reacting, asking thoughtful questions to understand context.', 'Inquisitive, engaged, analytical', 'Ask three quick questions to figure out what is really going on.', 'violet', 8)
ON CONFLICT (archetype_key) DO NOTHING;

-- 2. style_tags — maps scene question reaction options to one of the 8 closed archetypes
CREATE TABLE IF NOT EXISTS style_tags (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  question_id TEXT NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  option_value VARCHAR(120) NOT NULL,
  archetype_id TEXT NOT NULL REFERENCES text_archetypes(id) ON DELETE CASCADE,
  weight DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_style_tags_question_option_archetype UNIQUE (question_id, option_value, archetype_id)
);

CREATE INDEX IF NOT EXISTS idx_style_tags_question ON style_tags(question_id);
CREATE INDEX IF NOT EXISTS idx_style_tags_archetype ON style_tags(archetype_id);

COMMIT;

