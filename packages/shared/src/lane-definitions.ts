/**
 * @file lane-definitions.ts
 * @package @oddly/shared
 *
 * Authoritative lane definitions, display names, and descriptions (Stage C0 / P10V.22).
 * Resolves raw i18n keys (e.g. lane.everyday.name) into honest human copy.
 */

export interface LaneDefinition {
  slug: string;
  name: string;
  description: string;
}

export const LANE_DEFINITIONS: Record<string, { name: string; description: string }> = {
  everyday: {
    name: "Everyday",
    description: "Daily life dilemmas, food, small habits, light 'would you rather'",
  },
  memes: {
    name: "Memes",
    description: "Internet culture, meme templates, caption pairing",
  },
  food: {
    name: "Food & Habits",
    description: "Taste nuances, daily routines, sleep, study/work quirks",
  },
  gaming: {
    name: "Gaming",
    description: "Playstyles, genres, rage moments, gaming debates",
  },
  work: {
    name: "Work & Study",
    description: "Office etiquette, study routines, career dilemmas",
  },
  movies: {
    name: "Movies & TV",
    description: "Pop culture, plot debates, cinema habits",
  },
  music: {
    name: "Music & Audio",
    description: "Soundtracks, listening habits, concert culture",
  },
  situations: {
    name: "Situations",
    description: "Real-life social dilemmas, awkward moments, empathy",
  },
  deep: {
    name: "Deep Takes",
    description: "Philosophical questions, existential reflections",
  },
};

export function getLaneDefinition(
  slug: string,
  fallbackName?: string,
  fallbackDesc?: string
): { name: string; description: string } {
  const normalized = (slug || "").toLowerCase();
  const def = LANE_DEFINITIONS[normalized];
  if (def) {
    return def;
  }
  const rawName = fallbackName
    ? fallbackName.replace(/^lane\./, "").replace(/\.name$/, "")
    : slug;
  const capitalized = rawName ? rawName.charAt(0).toUpperCase() + rawName.slice(1) : "Lane";
  return {
    name: capitalized,
    description: fallbackDesc || "",
  };
}

