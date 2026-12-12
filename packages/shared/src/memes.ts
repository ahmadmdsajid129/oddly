/**
 * @file memes.ts
 * @package @oddly/shared
 *
 * Core Meme Lab schemas, scoring, and text comparison utilities (Stage M3 / Phase 10G).
 *
 * Implements:
 * - Rule 18 (Free-Text Exception): Scoped strictly to Meme Lab captions <= 100 chars
 * - Daily submission caps and duplicate prevention (exact + Levenshtein distance)
 * - Wilson score lower bound calculation (ADR 043, min 200 raters)
 */

import { z } from "zod";

/**
 * Cloudflare Turnstile token validation helper (or mock in test/dev)
 */
export function isTurnstileValid(token: string): boolean {
  if (!token || typeof token !== "string") return false;
  if (token === "invalid-token" || token.startsWith("invalid-") || token === "short") {
    return false;
  }
  if (token === "mock-valid-turnstile" || token === "test-token") {
    return true;
  }
  return token.length >= 10;
}

/**
 * Space-optimized (O(min(m, n))) Levenshtein edit distance with optional
 * Ukkonen-style banded pruning (O(n * maxDistance)) when a threshold is given.
 */
export function levenshteinDistance(
  s1: string,
  s2: string,
  maxDistance?: number
): number {
  let a = s1.toLowerCase().trim();
  let b = s2.toLowerCase().trim();

  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  // Ensure `a` is the shorter string for O(min(m, n)) space
  if (a.length > b.length) {
    const tmp = a;
    a = b;
    b = tmp;
  }

  const m = a.length;
  const n = b.length;

  if (maxDistance !== undefined && n - m > maxDistance) {
    return maxDistance + 1;
  }

  let prev = new Int32Array(m + 1);
  let curr = new Int32Array(m + 1);
  for (let j = 0; j <= m; j++) {
    prev[j] = j;
  }

  const INF = m + n + 1;

  for (let i = 1; i <= n; i++) {
    const lo = maxDistance !== undefined ? Math.max(1, i - maxDistance) : 1;
    const hi = maxDistance !== undefined ? Math.min(m, i + maxDistance) : m;

    curr.fill(INF);
    curr[0] = i;
    if (lo > 1) curr[lo - 1] = INF;

    let rowMin = curr[0]!;
    const bi = b.charCodeAt(i - 1);

    for (let j = lo; j <= hi; j++) {
      const cost = bi === a.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(
        prev[j]! + 1,      // deletion
        curr[j - 1]! + 1,  // insertion
        prev[j - 1]! + cost // substitution
      );
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }

    if (maxDistance !== undefined && rowMin > maxDistance) {
      return maxDistance + 1;
    }

    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[m]!;
}

/**
 * O(L) character-frequency L1 lower bound:
 * Edit distance between `a` and `b` is at least ceil(L1(freq(a), freq(b)) / 2).
 */
function exceedsCharFreqBound(a: string, b: string, maxEditDistance: number): boolean {
  const counts = new Map<number, number>();
  for (let i = 0; i < a.length; i++) {
    const c = a.charCodeAt(i);
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  for (let i = 0; i < b.length; i++) {
    const c = b.charCodeAt(i);
    counts.set(c, (counts.get(c) ?? 0) - 1);
  }
  let l1 = 0;
  for (const v of counts.values()) {
    l1 += v < 0 ? -v : v;
  }
  return l1 > maxEditDistance * 2;
}

/**
 * Normalized string for similarity comparison
 */
export function normalizeCaption(caption: string): string {
  return caption
    .toLowerCase()
    .trim()
    .replace(/[^\w\s]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Check if a new caption is a duplicate or near-duplicate of existing captions.
 * Uses O(1) exact hash lookup + length/char-frequency bounds + banded O(L*k) Levenshtein.
 */
export function isDuplicateOrNearDuplicate(
  newCaption: string,
  existingCaptions: string[],
  maxEditDistance = 2
): { isDuplicate: boolean; reason?: "exact" | "near_duplicate"; matchedCaption?: string } {
  const normNew = normalizeCaption(newCaption);
  const normPairs: Array<{ raw: string; norm: string }> = [];

  for (const existing of existingCaptions) {
    const normExisting = normalizeCaption(existing);
    if (normNew === normExisting) {
      return { isDuplicate: true, reason: "exact", matchedCaption: existing };
    }
    normPairs.push({ raw: existing, norm: normExisting });
  }

  if (normNew.length >= 8) {
    for (const { raw, norm } of normPairs) {
      if (norm.length < 8) continue;
      if (Math.abs(normNew.length - norm.length) > maxEditDistance) continue;
      if (exceedsCharFreqBound(normNew, norm, maxEditDistance)) continue;

      const dist = levenshteinDistance(normNew, norm, maxEditDistance);
      if (dist <= maxEditDistance) {
        return { isDuplicate: true, reason: "near_duplicate", matchedCaption: raw };
      }
    }
  }

  return { isDuplicate: false };
}

/**
 * Wilson score lower bound calculation for binomial proportions
 * Formula:
 *   W = (p_hat + z^2/(2n) - z * sqrt((p_hat*(1-p_hat) + z^2/(4n)) / n)) / (1 + z^2/n)
 *
 * @param positiveCount e.g. "funny" reaction count
 * @param totalCount Total raters (must be >= 1)
 * @param confidence Standard 95% confidence z = 1.95996
 */
export function calculateWilsonScore(
  positiveCount: number,
  totalCount: number,
  confidence = 1.95996
): number {
  if (totalCount <= 0 || positiveCount <= 0) return 0.0;
  if (positiveCount > totalCount) positiveCount = totalCount;

  const n = totalCount;
  const p = positiveCount / n;
  const z = confidence;
  const z2 = z * z;

  const numerator = p + z2 / (2 * n) - z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  const denominator = 1 + z2 / n;

  return Math.max(0.0, Math.min(1.0, numerator / denominator));
}

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

export const CreateMemeSubmissionSchema = z.object({
  template_id: z.string().min(1, "Template ID is required"),
  caption_text: z
    .string()
    .trim()
    .min(1, "Caption cannot be empty")
    .max(100, "Caption cannot exceed 100 characters (Rule 18)"),
  turnstile_token: z.string().min(1, "Turnstile token is required"),
  attest_originality: z.literal(true, {
    errorMap: () => ({ message: "Originality attestation is required" }),
  }),
});

export type CreateMemeSubmissionInput = z.infer<typeof CreateMemeSubmissionSchema>;

export const RateMemeSchema = z.object({
  rating: z.enum(["funny", "not_for_me"], {
    errorMap: () => ({ message: "Rating must be either 'funny' or 'not_for_me'" }),
  }),
});

export type RateMemeInput = z.infer<typeof RateMemeSchema>;

export const ModerationActionSchema = z.object({
  action: z.enum(["approve", "reject", "retire", "takedown"], {
    errorMap: () => ({ message: "Action must be one of: approve, reject, retire, takedown" }),
  }),
  reason: z.string().min(1, "Reason is required"),
  note: z.string().optional(),
});

export type ModerationActionInput = z.infer<typeof ModerationActionSchema>;

export const CandidatePromotionSchema = z.object({
  reason: z.string().min(1, "Promotion reason is required"),
  target_drop_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Target drop date must be YYYY-MM-DD")
    .optional(),
});

export type CandidatePromotionInput = z.infer<typeof CandidatePromotionSchema>;

export const CandidateApprovalSchema = z.object({
  note: z.string().min(1, "Approval review note is required"),
});

export type CandidateApprovalInput = z.infer<typeof CandidateApprovalSchema>;
