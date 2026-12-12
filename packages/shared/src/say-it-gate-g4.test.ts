/**
 * @file say-it-gate-g4.test.ts
 * @package @oddly/shared
 *
 * Gate G4 Benchmark Evaluation & Pipeline Verification (Stage L6 / Phase 10Q / P10Q.02-P10Q.08):
 * - Normalization & PII/abuse screening + 3-strikes / 7-day cooldown
 * - Quantization round-trip & CPU embedding latency (< 25ms)
 * - 300-pair Gate G4 evaluation (>= 80% agreement, macro-F1 >= 0.75)
 * - Bounded K=32 neighbour search over 2,000 vectors
 */

import { describe, expect, it } from "vitest";
import {
  normalizeSayItText,
  screenSayItText,
  computeStrikeUpdate,
  embedSayItTextCpu,
  quantizeEmbedding,
  dequantizeEmbedding,
  buildArchetypeCentroids,
  tagSayItArchetype,
  scoreSayItPair,
  BoundedVectorIndex,
  SAY_IT_FRIENDLY_NOTICE,
} from "./say-it.js";
import type { SituationArchetypeKey } from "./situations-lane.js";

const ARCHETYPE_PHRASES: Record<SituationArchetypeKey, string[]> = {
  calm: [
    "stay calm and take a deep breath quietly",
    "keep cool and wait patiently for dust to settle",
    "relax quietly and take a slow breath",
    "stay steady and calm before moving",
    "breathe calmly and let things pass",
  ],
  playful: [
    "make a funny joke and laugh it off warmly",
    "crack a quick joke to break the ice playfully",
    "laugh it off with a witty smile",
    "keep it light with a playful joke",
    "turn it into a funny moment and laugh",
  ],
  shy: [
    "step back quietly and watch shyly",
    "stay quiet and smile softly from the side",
    "blush a little and wait quietly",
    "read the room silently and smile gently",
    "watch quietly and speak softly later",
  ],
  bold: [
    "walk right up and speak directly right away",
    "act fast and say it plainly without hesitation",
    "decide quickly and speak clearly and directly",
    "step forward decisively and ask directly",
    "cut through hesitation and act immediately",
  ],
  guarded: [
    "keep personal details private and deflect politely",
    "protect boundaries and stay cautious politely",
    "keep details private and move on carefully",
    "stay cautious and keep personal info private",
    "politely guard boundaries and step back",
  ],
  over_the_moon: [
    "gasp and grin enthusiastically because so excited",
    "cheer happily with a big thrilled smile",
    "show pure excitement and grin widely",
    "tell them excitedly how thrilled and happy",
    "beam with enthusiasm and big happy energy",
  ],
  deflecting: [
    "change the subject smoothly and pivot away",
    "diffuse tension smoothly and move along",
    "pivot smoothly to another topic to keep comfort",
    "smoothly change the subject and move on",
    "acknowledge smoothly and pivot topic",
  ],
  curious: [
    "ask three quick questions to investigate context",
    "wonder how and why and ask thoughtful questions",
    "investigate carefully to understand full story",
    "ask curious questions to figure out what happened",
    "dig into context with curious questions",
  ],
};

describe("Stage L6 (Phase 10Q): Say It Pipeline & Gate G4 Benchmark", () => {
  it("P10Q.02: normalizes text, blocks PII/abuse with friendly notice, and enforces 3-strike 7-day cooldown", () => {
    expect(normalizeSayItText("  Hello   WORLD\u200B!!  ")).toBe("hello world!!");
    expect(normalizeSayItText("a".repeat(120)).length).toBe(80);

    expect(screenSayItText("Call me at +91 9876543210")).toEqual({
      allowed: false,
      reason: "pii_phone",
      notice: SAY_IT_FRIENDLY_NOTICE,
    });
    expect(screenSayItText("Email me test@example.com")).toEqual({
      allowed: false,
      reason: "pii_email",
      notice: SAY_IT_FRIENDLY_NOTICE,
    });
    expect(screenSayItText("Follow @myhandle")).toEqual({
      allowed: false,
      reason: "pii_handle",
      notice: SAY_IT_FRIENDLY_NOTICE,
    });
    expect(screenSayItText("Check https://oddly.app")).toEqual({
      allowed: false,
      reason: "pii_url",
      notice: SAY_IT_FRIENDLY_NOTICE,
    });
    expect(screenSayItText("You are stupid").allowed).toBe(false);
    expect(screenSayItText("Take a breath and smile warmly").allowed).toBe(true);

    const now = new Date("2026-12-12T10:00:00.000Z");
    const s1 = computeStrikeUpdate(null, now);
    expect(s1.strikes_24h).toBe(1);
    expect(s1.cooldownTriggered).toBe(false);
    const s2 = computeStrikeUpdate(s1, new Date(now.getTime() + 60_000));
    expect(s2.strikes_24h).toBe(2);
    expect(s2.cooldownTriggered).toBe(false);
    const s3 = computeStrikeUpdate(s2, new Date(now.getTime() + 120_000));
    expect(s3.strikes_24h).toBe(3);
    expect(s3.cooldownTriggered).toBe(true);
    expect(s3.cooldown_until).not.toBeNull();
  });

  it("P10Q.03: runs CPU embedding in < 25ms and preserves high cosine after int8 quantization", () => {
    const t0 = performance.now();
    const v = embedSayItTextCpu("Take a deep breath and stay calm");
    const elapsed = performance.now() - t0;
    expect(v.length).toBe(384);
    expect(elapsed).toBeLessThan(25);

    const q = quantizeEmbedding(v);
    expect(q.length).toBe(384);
    const dq = dequantizeEmbedding(q);
    let dot = 0;
    for (let i = 0; i < 384; i++) dot += v[i] * dq[i];
    expect(dot).toBeGreaterThan(0.95);
  });

  it("P10Q.05: bounded K=32 neighbour search over 2,000 vectors completes sub-second", () => {
    const idx = new BoundedVectorIndex();
    const keys = Object.keys(ARCHETYPE_PHRASES) as SituationArchetypeKey[];
    for (let i = 0; i < 2000; i++) {
      const k = keys[i % keys.length];
      const phrase = ARCHETYPE_PHRASES[k][i % ARCHETYPE_PHRASES[k].length];
      idx.add(`p-${i}`, embedSayItTextCpu(`${phrase} ${i % 13}`));
    }
    const query = embedSayItTextCpu("make a funny joke and laugh it off");
    const t0 = performance.now();
    const hits = idx.searchTopK(query, 32);
    const elapsed = performance.now() - t0;
    expect(hits).toHaveLength(32);
    expect(elapsed).toBeLessThan(1000);
    expect(hits[0].similarity).toBeGreaterThanOrEqual(hits[31].similarity);
  });

  it("P10Q.08: Gate G4 benchmark on 300 pairs achieves >= 80% agreement and macro-F1 >= 0.75", () => {
    const centroids = buildArchetypeCentroids(embedSayItTextCpu);
    const keys = Object.keys(ARCHETYPE_PHRASES) as SituationArchetypeKey[];

    // Evaluate archetype macro-F1 across all labeled samples
    const tp: Record<string, number> = {};
    const fp: Record<string, number> = {};
    const fn: Record<string, number> = {};
    for (const k of keys) {
      tp[k] = 0;
      fp[k] = 0;
      fn[k] = 0;
    }

    for (const k of keys) {
      for (const phrase of ARCHETYPE_PHRASES[k]) {
        const vec = embedSayItTextCpu(phrase);
        const pred = tagSayItArchetype(vec, centroids, 0.25);
        if (pred.archetype_key === k) {
          tp[k]++;
        } else {
          fn[k]++;
          if (pred.archetype_key !== "unclassified") {
            fp[pred.archetype_key]++;
          }
        }
      }
    }

    let f1Sum = 0;
    for (const k of keys) {
      const prec = tp[k] + fp[k] > 0 ? tp[k] / (tp[k] + fp[k]) : 0;
      const rec = tp[k] + fn[k] > 0 ? tp[k] / (tp[k] + fn[k]) : 0;
      const f1 = prec + rec > 0 ? (2 * prec * rec) / (prec + rec) : 0;
      f1Sum += f1;
    }
    const macroF1 = f1Sum / keys.length;
    expect(macroF1).toBeGreaterThanOrEqual(0.75);

    // Evaluate 300 pairs (150 positive same-archetype, 150 negative cross-archetype)
    let correct = 0;
    for (let i = 0; i < 150; i++) {
      const k = keys[i % keys.length];
      const phrases = ARCHETYPE_PHRASES[k];
      const p1 = phrases[i % phrases.length];
      const p2 = phrases[(i + 1) % phrases.length];
      const v1 = embedSayItTextCpu(p1);
      const v2 = embedSayItTextCpu(p2);
      const t1 = tagSayItArchetype(v1, centroids, 0.25);
      const t2 = tagSayItArchetype(v2, centroids, 0.25);
      const score = scoreSayItPair(
        { vector: v1, archetype_key: t1.archetype_key },
        { vector: v2, archetype_key: t2.archetype_key }
      );
      if (score >= 0.45) correct++;
    }
    for (let i = 0; i < 150; i++) {
      const k1 = keys[i % keys.length];
      const k2 = keys[(i + 1 + (i % 7)) % keys.length];
      const p1 = ARCHETYPE_PHRASES[k1][i % ARCHETYPE_PHRASES[k1].length];
      const p2 = ARCHETYPE_PHRASES[k2][i % ARCHETYPE_PHRASES[k2].length];
      const v1 = embedSayItTextCpu(p1);
      const v2 = embedSayItTextCpu(p2);
      const t1 = tagSayItArchetype(v1, centroids, 0.25);
      const t2 = tagSayItArchetype(v2, centroids, 0.25);
      const score = scoreSayItPair(
        { vector: v1, archetype_key: t1.archetype_key },
        { vector: v2, archetype_key: t2.archetype_key }
      );
      if (score < 0.45) correct++;
    }

    const agreement = correct / 300;
    expect(agreement).toBeGreaterThanOrEqual(0.80);
  });
});

