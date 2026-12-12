/**
 * @file situations-lane.ts
 * @package @oddly/shared
 *
 * Situations Lane (Stage L5 / Phase 10P / Rule L7 / Feature F36):
 * - 8 closed non-evaluative behavioral style archetypes
 * - Scene question authoring & Rule L7 editorial safety validator
 * - Situations card-matching engine mapping reaction patterns to dominant style archetype
 *   (strictly zero numerical scores, zero percentages, zero ranks)
 */

export const SITUATIONS_LANE_SLUG = "situations" as const;

export type SituationArchetypeKey =
  | "calm"
  | "playful"
  | "shy"
  | "bold"
  | "guarded"
  | "over_the_moon"
  | "deflecting"
  | "curious";

export interface SituationArchetypeDef {
  archetype_key: SituationArchetypeKey;
  label: string;
  description: string;
  tone_guidance: string;
  example_phrase: string;
  accent_token: "mint" | "sun" | "lavender" | "coral" | "lilac" | "violet";
}

export const SITUATIONS_ARCHETYPES: readonly SituationArchetypeDef[] = [
  {
    archetype_key: "calm",
    label: "The Calm Anchor",
    description:
      "Steady and unfazed when unexpected moments land; you let the dust settle before making a move.",
    tone_guidance: "Grounded, soothing, mature",
    example_phrase: "Take a breath, wait ten seconds, and see what happens.",
    accent_token: "mint",
  },
  {
    archetype_key: "playful",
    label: "The Playful Spark",
    description:
      "Disarms awkwardness with warmth and humor, keeping the room light without punching down.",
    tone_guidance: "Warm, witty, non-sarcastic",
    example_phrase: "Make a quick joke to break the ice and laugh it off.",
    accent_token: "sun",
  },
  {
    archetype_key: "shy",
    label: "The Quiet Observer",
    description:
      "Reads the room first and speaks when ready; thoughtful, observant, and gentle in pace.",
    tone_guidance: "Thoughtful, observant, gentle",
    example_phrase: "Step back, watch how others react, and smile quietly.",
    accent_token: "lavender",
  },
  {
    archetype_key: "bold",
    label: "The Direct Mover",
    description:
      "Cuts cleanly through hesitation and acts with clarity when others are still deciding.",
    tone_guidance: "Clear, decisive, straightforward",
    example_phrase: "Walk right up, speak plainly, and ask directly.",
    accent_token: "coral",
  },
  {
    archetype_key: "guarded",
    label: "The Guarded Shield",
    description:
      "Protects personal boundaries with care, keeping details close while staying polite.",
    tone_guidance: "Careful, self-reliant, cautious",
    example_phrase: "Politely deflect, keep personal details private, and move on.",
    accent_token: "lilac",
  },
  {
    archetype_key: "over_the_moon",
    label: "The Over-the-Moon",
    description:
      "Brings genuine enthusiasm and wears warmth openly when something sparks joy.",
    tone_guidance: "Enthusiastic, expressive, open",
    example_phrase: "Gasp, grin widely, and tell them how excited you are.",
    accent_token: "sun",
  },
  {
    archetype_key: "deflecting",
    label: "The Master Deflector",
    description:
      "Changes the subject smoothly and diffuses tension so everyone stays comfortable.",
    tone_guidance: "Diplomatic, agile, smooth",
    example_phrase: "Acknowledge it smoothly, pivot to something else, and keep moving.",
    accent_token: "mint",
  },
  {
    archetype_key: "curious",
    label: "The Curious Detective",
    description:
      "Wants the full story before reacting, asking thoughtful questions to understand context.",
    tone_guidance: "Inquisitive, engaged, analytical",
    example_phrase: "Ask three quick questions to figure out what is really going on.",
    accent_token: "violet",
  },
] as const;

const ARCHETYPE_BY_KEY = new Map<SituationArchetypeKey, SituationArchetypeDef>(
  SITUATIONS_ARCHETYPES.map((a) => [a.archetype_key, a])
);

export function getSituationArchetype(key: SituationArchetypeKey): SituationArchetypeDef {
  const found = ARCHETYPE_BY_KEY.get(key);
  if (!found) {
    throw new Error(`Unknown situation archetype: ${key}`);
  }
  return found;
}

export interface SceneOptionDraft {
  label: string;
  value: string;
  archetype_key: SituationArchetypeKey;
  weight?: number;
}

export interface SceneQuestionDraft {
  position: number;
  format: "scene";
  scene_asset_key: string;
  prompt: string;
  options: SceneOptionDraft[];
}

export interface SituationsDropDraft {
  drop_date: string;
  lane_slug: typeof SITUATIONS_LANE_SLUG;
  questions: SceneQuestionDraft[];
}

const FORBIDDEN_SHAMING_PATTERNS: RegExp[] = [
  /\bsigma\b/i,
  /\bsimp\b/i,
  /\bbeta\b/i,
  /\balpha\b/i,
  /\bloser\b/i,
  /\bdesperate\b/i,
  /\bcringe\b/i,
  /\bpathetic\b/i,
  /\binferior\b/i,
];

const FORBIDDEN_ROMANCE_PURSUIT_PATTERNS: RegExp[] = [
  /\bflirt(?:y|ing)?\b/i,
  /\bwink(?:s|ed|ing)?\b/i,
  /\bget (?:their|his|her) number\b/i,
  /\basks? a (?:girl|boy) out\b/i,
  /\bkeeps? texting\b/i,
  /\bhook\s?up\b/i,
  /\bkiss(?:es|ing)?\b/i,
  /\bstalk(?:ing|s)?\b/i,
  /\bcoerce|coercion\b/i,
];

const FORBIDDEN_GENDERED_PATTERNS: RegExp[] = [
  /\ba boy asks\b/i,
  /\ba girl asks\b/i,
  /\bhis girlfriend\b/i,
  /\bher boyfriend\b/i,
  /\bman up\b/i,
  /\blady-?like\b/i,
];

const FORBIDDEN_SENSITIVE_PATTERNS: RegExp[] = [
  /\bclinical depression\b/i,
  /\bdepress(?:ed|ion)\b/i,
  /\bsuicid(?:e|al)\b/i,
  /\bself-?harm\b/i,
  /\bbipolar\b/i,
  /\bpolitician\b/i,
  /\belection\b/i,
  /\bvote for\b/i,
  /\bcaste\b/i,
  /\breligion\b/i,
  /\bheckle\b/i,
];

/**
 * Validates a single `scene` question against Rule L7 & Section 9.1 editorial safety rules.
 */
export function validateRuleL7Safety(question: SceneQuestionDraft): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (question.format !== "scene") {
    errors.push(`Question ${question.position} must have format === 'scene'`);
  }
  if (!question.prompt || question.prompt.trim().length < 10) {
    errors.push(`Question ${question.position} prompt is too short`);
  }
  if (!question.scene_asset_key || question.scene_asset_key.trim().length === 0) {
    errors.push(`Question ${question.position} requires a non-empty scene_asset_key`);
  }

  if (!Array.isArray(question.options) || question.options.length < 3 || question.options.length > 5) {
    errors.push(
      `Question ${question.position} must have 3 to 5 reaction options (found ${question.options?.length ?? 0})`
    );
  } else {
    const distinctArchetypes = new Set<SituationArchetypeKey>();
    const distinctValues = new Set<string>();
    for (const opt of question.options) {
      if (!ARCHETYPE_BY_KEY.has(opt.archetype_key)) {
        errors.push(`Option '${opt.value}' uses unknown archetype '${opt.archetype_key}'`);
      } else {
        distinctArchetypes.add(opt.archetype_key);
      }
      if (distinctValues.has(opt.value)) {
        errors.push(`Question ${question.position} has duplicate option value '${opt.value}'`);
      }
      distinctValues.add(opt.value);
    }
    if (distinctArchetypes.size < 2) {
      errors.push(`Question ${question.position} must span at least 2 distinct archetypes`);
    }
  }

  const allText = [question.prompt, ...(question.options ?? []).map((o) => o.label)].join(" ");

  for (const pat of FORBIDDEN_SHAMING_PATTERNS) {
    if (pat.test(allText)) {
      errors.push(`Rule L7 (Zero Shaming): forbidden evaluative term matched (${pat.source})`);
    }
  }
  for (const pat of FORBIDDEN_ROMANCE_PURSUIT_PATTERNS) {
    if (pat.test(allText)) {
      errors.push(`Rule L7 (No Pursuit / Non-Dating): forbidden pattern matched (${pat.source})`);
    }
  }
  for (const pat of FORBIDDEN_GENDERED_PATTERNS) {
    if (pat.test(allText)) {
      errors.push(`Rule L7 (Gender Neutrality): gendered phrasing matched (${pat.source})`);
    }
  }
  for (const pat of FORBIDDEN_SENSITIVE_PATTERNS) {
    if (pat.test(allText)) {
      errors.push(`Section 9.1 (Forbidden Topics): sensitive topic matched (${pat.source})`);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validates a full 5-question Situations Drop against Stage L5 & Rule L7 invariants.
 */
export function validateSituationsDrop(drop: SituationsDropDraft): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];

  if (drop.lane_slug !== SITUATIONS_LANE_SLUG) {
    errors.push(`Situations drop must target lane '${SITUATIONS_LANE_SLUG}'`);
  }
  if (!drop.questions || drop.questions.length !== 5) {
    errors.push(`Situations drop must contain exactly 5 questions (found ${drop.questions?.length ?? 0})`);
    return { valid: false, errors };
  }

  const positions = new Set(drop.questions.map((q) => q.position));
  for (let pos = 1; pos <= 5; pos++) {
    if (!positions.has(pos)) {
      errors.push(`Missing question at position ${pos}`);
    }
  }

  for (const q of drop.questions) {
    const res = validateRuleL7Safety(q);
    errors.push(...res.errors);
  }

  return { valid: errors.length === 0, errors };
}

export type StyleTagLookup = Map<
  string,
  Map<string, { archetype_key: SituationArchetypeKey; weight?: number }>
>;

export interface DominantStyleResult {
  archetype_key: SituationArchetypeKey;
  label: string;
  description: string;
  example_phrase: string;
  accent_token: SituationArchetypeDef["accent_token"];
}

/**
 * Maps a player's Situations reaction picks to their dominant behavioral style archetype.
 * Zero numerical percentages or ranks are returned (Rule L7 §6).
 */
export function computeDominantStyleArchetype(
  picks: Array<{ question_id: string; value: string }>,
  styleTagMap: StyleTagLookup
): DominantStyleResult {
  const scores = new Map<SituationArchetypeKey, number>();
  for (const arch of SITUATIONS_ARCHETYPES) {
    scores.set(arch.archetype_key, 0);
  }

  for (const pick of picks) {
    const qTags = styleTagMap.get(pick.question_id);
    if (!qTags) continue;
    const tag = qTags.get(pick.value);
    if (!tag) continue;
    const prev = scores.get(tag.archetype_key) ?? 0;
    scores.set(tag.archetype_key, prev + (tag.weight ?? 1.0));
  }

  // Deterministic tie-break by canonical SITUATIONS_ARCHETYPES order
  let best = SITUATIONS_ARCHETYPES[0];
  let bestScore = -1;
  for (const arch of SITUATIONS_ARCHETYPES) {
    const s = scores.get(arch.archetype_key) ?? 0;
    if (s > bestScore) {
      bestScore = s;
      best = arch;
    }
  }

  return {
    archetype_key: best.archetype_key,
    label: best.label,
    description: best.description,
    example_phrase: best.example_phrase,
    accent_token: best.accent_token,
  };
}

export interface SituationsMatchHighlight {
  player_style: DominantStyleResult;
  twin_style: DominantStyleResult;
  shared_style: boolean;
  summary_line: string;
}

/**
 * Produces kind, non-evaluative twin comparison copy for Situations results (zero percentages/ranks).
 */
export function formatSituationsMatchHighlight(
  playerPicks: Array<{ question_id: string; value: string }>,
  twinPicks: Array<{ question_id: string; value: string }>,
  styleTagMap: StyleTagLookup
): SituationsMatchHighlight {
  const playerStyle = computeDominantStyleArchetype(playerPicks, styleTagMap);
  const twinStyle = computeDominantStyleArchetype(twinPicks, styleTagMap);
  const shared = playerStyle.archetype_key === twinStyle.archetype_key;

  const summaryLine = shared
    ? `You both move through moments as ${playerStyle.label}.`
    : `Your ${playerStyle.label} energy met their ${twinStyle.label} style.`;

  return {
    player_style: playerStyle,
    twin_style: twinStyle,
    shared_style: shared,
    summary_line: summaryLine,
  };
}

