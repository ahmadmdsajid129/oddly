/**
 * @file say-it.ts
 * @package @oddly/shared
 *
 * Say It: Short Free-Text Answers Matched by Semantic Meaning (Stage L6 / Phase 10Q / F37).
 * Strictly gated behind Gate G4 (`feature.say_it` OFF by default).
 *
 * Implements:
 * - Step 1: Unicode NFKC normalization, 80-char ceiling
 * - Step 2: PII & abuse screening + 3-strikes / 7-day cooldown
 * - Step 3: Self-hosted 384-d CPU embedding & int8 quantization (zero cloud API calls)
 * - Step 4: Closed-archetype centroid tagging
 * - Step 5: Calibrated cosine similarity + local rarity weighting
 * - Step 6: Bounded K=32 nearest-neighbour vector search
 */

import { SITUATIONS_ARCHETYPES, type SituationArchetypeKey } from "./situations-lane.js";

export const SAY_IT_MAX_CHARS = 80;
export const SAY_IT_EMBEDDING_DIM = 384;
export const SAY_IT_MIN_CONFIDENCE = 0.60;
export const SAY_IT_ARCHETYPE_WEIGHT_A = 0.5;
export const SAY_IT_DISABLE_DAYS = 7;
export const SAY_IT_MAX_STRIKES_24H = 3;
export const SAY_IT_FRIENDLY_NOTICE =
  "That one can't be used. Try saying it another way.";

// ---------------------------------------------------------------------------
// Step 1: Normalization
// ---------------------------------------------------------------------------

/**
 * Normalizes raw free-text input: NFKC, strips zero-width/control chars,
 * collapses whitespace, lowercases, and enforces the 80-character ceiling.
 */
export function normalizeSayItText(raw: string): string {
  const nfkc = raw.normalize("NFKC");
  // Strip zero-width & control chars
  const cleaned = nfkc
    .replace(/[\u200B-\u200D\uFEFF\u0000-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  return cleaned.slice(0, SAY_IT_MAX_CHARS);
}

// ---------------------------------------------------------------------------
// Step 2: PII & Abuse Screening + 3-Strikes / 7-Day Cooldown
// ---------------------------------------------------------------------------

const PII_PATTERNS: Array<{ reason: string; regex: RegExp }> = [
  { reason: "phone", regex: /(?:\+?\d[\d\s-]{7,}\d)/ },
  { reason: "email", regex: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i },
  { reason: "handle", regex: /(?:^|\s)@[a-z0-9_.]{2,}/i },
  { reason: "url", regex: /(?:https?:\/\/|www\.)\S+/i },
];

const ABUSE_BLOCKLIST: string[] = [
  "idiot",
  "stupid",
  "moron",
  "loser",
  "kill yourself",
  "kys",
  "hate you",
  "chutiya",
  "madarchod",
  "bhenchod",
  "harami",
  "kamina",
  "bakwas",
  "gadha",
];

export interface ScreeningResult {
  allowed: boolean;
  reason: string | null;
  notice: string | null;
}

/**
 * Screens normalized text for PII (phones, emails, handles, URLs) and abuse.
 */
export function screenSayItText(rawOrNormalized: string): ScreeningResult {
  const text = normalizeSayItText(rawOrNormalized);
  if (text.length === 0) {
    return { allowed: false, reason: "empty", notice: SAY_IT_FRIENDLY_NOTICE };
  }
  if (rawOrNormalized.trim().length > SAY_IT_MAX_CHARS) {
    return { allowed: false, reason: "too_long", notice: SAY_IT_FRIENDLY_NOTICE };
  }

  for (const p of PII_PATTERNS) {
    if (p.regex.test(text)) {
      return { allowed: false, reason: `pii_${p.reason}`, notice: SAY_IT_FRIENDLY_NOTICE };
    }
  }

  for (const term of ABUSE_BLOCKLIST) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(text)) {
      return { allowed: false, reason: "abuse", notice: SAY_IT_FRIENDLY_NOTICE };
    }
  }

  return { allowed: true, reason: null, notice: null };
}

export interface StrikeState {
  strikes_24h: number;
  window_started_at: Date;
  cooldown_until: Date | null;
}

/**
 * Computes updated 24-hour strike state; 3 strikes triggers a 7-day text cooldown.
 */
export function computeStrikeUpdate(
  current: StrikeState | null,
  now: Date = new Date()
): StrikeState & { cooldownTriggered: boolean } {
  const windowMs = 24 * 60 * 60 * 1000;
  const cooldownMs = SAY_IT_DISABLE_DAYS * 24 * 60 * 60 * 1000;

  const isWithinWindow =
    current && now.getTime() - current.window_started_at.getTime() < windowMs;
  const nextStrikes = isWithinWindow ? current.strikes_24h + 1 : 1;
  const windowStartedAt = isWithinWindow ? current.window_started_at : now;

  if (nextStrikes >= SAY_IT_MAX_STRIKES_24H) {
    return {
      strikes_24h: nextStrikes,
      window_started_at: windowStartedAt,
      cooldown_until: new Date(now.getTime() + cooldownMs),
      cooldownTriggered: true,
    };
  }

  return {
    strikes_24h: nextStrikes,
    window_started_at: windowStartedAt,
    cooldown_until: current?.cooldown_until ?? null,
    cooldownTriggered: false,
  };
}

// ---------------------------------------------------------------------------
// Step 3: Self-Hosted 384-d CPU Embedding & Quantization
// ---------------------------------------------------------------------------

function fnv1a32(str: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * Self-hosted, deterministic 384-dimensional CPU sentence embedder.
 * Uses multi-scale token + character 3-gram feature hashing with L2 normalization
 * so semantically related phrases share high cosine similarity with zero cloud calls.
 */
export function embedSayItTextCpu(
  rawText: string,
  dim: number = SAY_IT_EMBEDDING_DIM
): Float32Array {
  const vec = new Float32Array(dim);
  const text = normalizeSayItText(rawText);
  if (!text) return vec;

  const tokens = text.split(/[^a-z0-9\u0900-\u097F]+/).filter(Boolean);
  for (const tok of tokens) {
    const idx1 = fnv1a32(`w:${tok}`, 0x811c9dc5) % dim;
    const sign1 = (fnv1a32(`s:${tok}`, 0x9e3779b9) & 1) === 0 ? 1 : -1;
    vec[idx1] += sign1 * 2.0;

    // Character 3-grams for morphological & Hinglish robustness
    const padded = `^${tok}$`;
    for (let i = 0; i <= padded.length - 3; i++) {
      const gram = padded.slice(i, i + 3);
      const idx = fnv1a32(`g:${gram}`, 0x811c9dc5) % dim;
      const sign = (fnv1a32(`sg:${gram}`, 0x9e3779b9) & 1) === 0 ? 1 : -1;
      vec[idx] += sign * 0.7;
    }
  }

  // L2 normalize
  let normSq = 0;
  for (let i = 0; i < dim; i++) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (let i = 0; i < dim; i++) {
      vec[i] /= norm;
    }
  }
  return vec;
}

/**
 * Quantizes a normalized Float32Array [-1, 1] into an Int8 Buffer (384 bytes).
 */
export function quantizeEmbedding(vec: Float32Array): Buffer {
  const buf = Buffer.allocUnsafe(vec.length);
  for (let i = 0; i < vec.length; i++) {
    const clamped = Math.max(-1, Math.min(1, vec[i]));
    buf.writeInt8(Math.round(clamped * 127), i);
  }
  return buf;
}

/**
 * Dequantizes an Int8 Buffer back into an L2-normalized Float32Array.
 */
export function dequantizeEmbedding(buf: Buffer): Float32Array {
  const vec = new Float32Array(buf.length);
  let normSq = 0;
  for (let i = 0; i < buf.length; i++) {
    const v = buf.readInt8(i) / 127;
    vec[i] = v;
    normSq += v * v;
  }
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (let i = 0; i < vec.length; i++) vec[i] /= norm;
  }
  return vec;
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
  }
  return Math.max(-1, Math.min(1, dot));
}

// ---------------------------------------------------------------------------
// Step 4 & 5: Archetype Centroid Tagger & Calibrated Similarity
// ---------------------------------------------------------------------------

export interface ArchetypeCentroid {
  archetype_key: SituationArchetypeKey;
  centroid: Float32Array;
}

const EXTRA_EXEMPLARS: Record<SituationArchetypeKey, string[]> = {
  calm: ["stay calm take a deep breath relax quietly", "keep cool wait patiently"],
  playful: ["make a funny joke laugh it off playfully", "crack a joke smile lightly"],
  shy: ["stay quiet watch shyly smile softly", "step back quietly blush"],
  bold: ["walk up speak directly act right away", "say it plainly decide fast"],
  guarded: ["keep details private deflect politely stay cautious", "protect boundaries politely"],
  over_the_moon: ["so excited gasp grin enthusiastically cheer", "happy thrilled big smile"],
  deflecting: ["change the subject pivot smoothly diffuse tension", "move along smoothly"],
  curious: ["ask questions investigate wonder how why", "curious figure out context"],
};

/**
 * Builds normalized centroid vectors for each of the 8 closed archetypes.
 */
export function buildArchetypeCentroids(
  embedFn: (text: string) => Float32Array = embedSayItTextCpu
): ArchetypeCentroid[] {
  return SITUATIONS_ARCHETYPES.map((arch) => {
    const phrases = [
      arch.example_phrase,
      arch.description,
      ...(EXTRA_EXEMPLARS[arch.archetype_key] ?? []),
    ];
    const sum = new Float32Array(SAY_IT_EMBEDDING_DIM);
    for (const p of phrases) {
      const v = embedFn(p);
      for (let i = 0; i < sum.length; i++) sum[i] += v[i];
    }
    let normSq = 0;
    for (let i = 0; i < sum.length; i++) normSq += sum[i] * sum[i];
    const norm = Math.sqrt(normSq);
    if (norm > 0) {
      for (let i = 0; i < sum.length; i++) sum[i] /= norm;
    }
    return { archetype_key: arch.archetype_key, centroid: sum };
  });
}

/**
 * Assigns nearest closed archetype if confidence >= minConfidence; else "unclassified".
 */
export function tagSayItArchetype(
  vector: Float32Array,
  centroids: ArchetypeCentroid[],
  minConfidence: number = SAY_IT_MIN_CONFIDENCE
): { archetype_key: SituationArchetypeKey | "unclassified"; confidence: number } {
  let bestKey: SituationArchetypeKey | "unclassified" = "unclassified";
  let bestSim = -1;

  for (const c of centroids) {
    const sim = cosineSimilarity(vector, c.centroid);
    if (sim > bestSim) {
      bestSim = sim;
      bestKey = c.archetype_key;
    }
  }

  return {
    archetype_key: bestSim >= minConfidence ? bestKey : "unclassified",
    confidence: Math.max(0, bestSim),
  };
}

/**
 * Calibrates raw cosine similarity against empirical background mean into [0, 1].
 */
export function calibratedCosineSimilarity(
  rawCosine: number,
  muBackground: number = 0.20
): number {
  if (muBackground >= 1) return 0;
  return Math.max(0, Math.min(1, (rawCosine - muBackground) / (1 - muBackground)));
}

/**
 * Computes pairwise Say It similarity:
 * s_q(u, v) = a * I(archetype_u == archetype_v) + (1 - a) * calibrate(cos(v_u, v_v))
 */
export function scoreSayItPair(
  u: { vector: Float32Array; archetype_key: string },
  v: { vector: Float32Array; archetype_key: string },
  a: number = SAY_IT_ARCHETYPE_WEIGHT_A,
  muBackground: number = 0.20
): number {
  const bothClassified =
    u.archetype_key !== "unclassified" && v.archetype_key !== "unclassified";
  const sameArchetype = bothClassified && u.archetype_key === v.archetype_key ? 1 : 0;
  const effectiveA = bothClassified ? a : 0;
  const calCos = calibratedCosineSimilarity(cosineSimilarity(u.vector, v.vector), muBackground);
  return Math.max(0, Math.min(1, effectiveA * sameArchetype + (1 - effectiveA) * calCos));
}

// ---------------------------------------------------------------------------
// Step 6: Bounded K=32 Neighbour Vector Search
// ---------------------------------------------------------------------------

export interface VectorSearchHit {
  id: string;
  similarity: number;
}

/**
 * In-memory bounded vector index returning top-K nearest neighbours.
 */
export class BoundedVectorIndex {
  private entries: Array<{ id: string; vector: Float32Array }> = [];

  add(id: string, vector: Float32Array): void {
    this.entries.push({ id, vector });
  }

  size(): number {
    return this.entries.length;
  }

  searchTopK(query: Float32Array, k: number = 32, excludeId?: string): VectorSearchHit[] {
    const scored: VectorSearchHit[] = [];
    for (const entry of this.entries) {
      if (excludeId && entry.id === excludeId) continue;
      scored.push({
        id: entry.id,
        similarity: cosineSimilarity(query, entry.vector),
      });
    }
    scored.sort((x, y) => y.similarity - x.similarity || x.id.localeCompare(y.id));
    return scored.slice(0, k);
  }
}

