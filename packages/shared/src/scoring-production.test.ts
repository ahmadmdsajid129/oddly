/**
 * @file scoring-production.test.ts
 * @package @oddly/shared
 *
 * Tests for P10V.07 / Rule 37: Authoritative production similarity formula.
 * Format-aware, symmetric, weighted by information content, zero Dice path.
 */

import { describe, expect, it } from "vitest";
import {
  computeProductionSymmetricSimilarity,
  slider7Similarity,
  rank3Similarity,
  pick2of6Similarity,
} from "./formats.js";
import { submissionSimilarity } from "./scoring.js";

describe("P10V.07 / Rule 37: Authoritative Production Scoring Formula", () => {
  describe("Format 4: slider7 discrete spectrum", () => {
    it("evaluates identical answers as 1.0", () => {
      expect(slider7Similarity(4, 4)).toBe(1.0);
      expect(slider7Similarity(1, 1)).toBe(1.0);
      expect(slider7Similarity(7, 7)).toBe(1.0);
    });

    it("evaluates 1 step off as 5/6 (approx 0.8333)", () => {
      const sim = slider7Similarity(3, 4);
      expect(sim).toBeCloseTo(5 / 6, 4);
    });

    it("evaluates 2 steps off as 4/6 (approx 0.6667)", () => {
      const sim = slider7Similarity(2, 4);
      expect(sim).toBeCloseTo(4 / 6, 4);
    });

    it("evaluates 6 steps off (polar opposites 1 and 7) as 0.0", () => {
      expect(slider7Similarity(1, 7)).toBe(0.0);
      expect(slider7Similarity(7, 1)).toBe(0.0);
    });

    it("is strictly symmetric", () => {
      for (let i = 1; i <= 7; i++) {
        for (let j = 1; j <= 7; j++) {
          expect(slider7Similarity(i, j)).toBe(slider7Similarity(j, i));
        }
      }
    });
  });

  describe("Format 3: rank3 permutation ranking", () => {
    it("evaluates identical order as 1.0", () => {
      expect(rank3Similarity(["A", "B", "C"], ["A", "B", "C"])).toBe(1.0);
    });

    it("evaluates 1 swap as 2/3 (approx 0.6667)", () => {
      // 1 inversion: ["B", "A", "C"] vs ["A", "B", "C"]
      const sim = rank3Similarity(["A", "B", "C"], ["B", "A", "C"]);
      expect(sim).toBeCloseTo(2 / 3, 4);
    });

    it("evaluates completely reversed order as 0.0", () => {
      // 3 inversions: ["C", "B", "A"] vs ["A", "B", "C"]
      expect(rank3Similarity(["A", "B", "C"], ["C", "B", "A"])).toBe(0.0);
    });

    it("is strictly symmetric", () => {
      const perms = [
        ["A", "B", "C"],
        ["A", "C", "B"],
        ["B", "A", "C"],
        ["B", "C", "A"],
        ["C", "A", "B"],
        ["C", "B", "A"],
      ];
      for (const p1 of perms) {
        for (const p2 of perms) {
          expect(rank3Similarity(p1, p2)).toBe(rank3Similarity(p2, p1));
        }
      }
    });
  });

  describe("Format 2: pick2of6 Jaccard subset", () => {
    it("evaluates identical subset as 1.0", () => {
      expect(pick2of6Similarity(["A", "B"], ["A", "B"])).toBe(1.0);
    });

    it("evaluates 1 shared choice out of 2 as 1/3 (approx 0.3333)", () => {
      // intersection = 1, union = 3 -> 1/3
      const sim = pick2of6Similarity(["A", "B"], ["B", "C"]);
      expect(sim).toBeCloseTo(1 / 3, 4);
    });

    it("evaluates disjoint choices as 0.0", () => {
      expect(pick2of6Similarity(["A", "B"], ["C", "D"])).toBe(0.0);
    });
  });

  describe("Information content weighting", () => {
    it("weights rare answers higher than common answers", () => {
      const q1Id = "q-rare";
      const q2Id = "q-common";

      const questions = [
        { id: q1Id, format: "pick1" },
        { id: q2Id, format: "pick1" },
      ];

      // Player A and Player B match on the rare question only
      const answersMatchRareA = [
        { question_id: q1Id, value: "rare_val" },
        { question_id: q2Id, value: "opt_a" },
      ];
      const answersMatchRareB = [
        { question_id: q1Id, value: "rare_val" },
        { question_id: q2Id, value: "opt_b" },
      ];

      // Player C and Player D match on the common question only
      const answersMatchCommonA = [
        { question_id: q1Id, value: "opt_x" },
        { question_id: q2Id, value: "common_val" },
      ];
      const answersMatchCommonB = [
        { question_id: q1Id, value: "opt_y" },
        { question_id: q2Id, value: "common_val" },
      ];

      const weightsA = new Map([
        [q1Id, 3.5], // max information bits for rare
        [q2Id, 1.0], // common
      ]);
      const weightsB = new Map([
        [q1Id, 3.5],
        [q2Id, 1.0],
      ]);

      const simRareMatch = computeProductionSymmetricSimilarity(
        answersMatchRareA,
        answersMatchRareB,
        questions,
        weightsA,
        weightsB
      );

      const simCommonMatch = computeProductionSymmetricSimilarity(
        answersMatchCommonA,
        answersMatchCommonB,
        questions,
        weightsA,
        weightsB
      );

      // Matching on the rare question must yield strictly higher overall similarity
      expect(simRareMatch).toBeGreaterThan(simCommonMatch);
      expect(simRareMatch).toBeCloseTo(3.5 / (3.5 + 1.0), 4);
      expect(simCommonMatch).toBeCloseTo(1.0 / (3.5 + 1.0), 4);
    });
  });

  describe("submissionSimilarity delegation", () => {
    it("uses the production formula with slider step and rank partial credit", () => {
      const subA = [
        { question_id: "q-1", value: 3 }, // slider
        { question_id: "q-2", value: ["A", "B", "C"] }, // rank3
      ];
      const subB = [
        { question_id: "q-1", value: 4 }, // slider 1 step off (5/6 ≈ 0.833)
        { question_id: "q-2", value: ["B", "A", "C"] }, // rank3 1 swap (2/3 ≈ 0.667)
      ];

      const score = submissionSimilarity(subA, subB);
      // Expected: (5/6 + 2/3) / 2 = (5/6 + 4/6) / 2 = 9/12 = 0.75
      expect(score).toBeCloseTo(0.75, 2);
    });

    it("verifies mathematical symmetry S(u, v) === S(v, u) on 1,000 random pairs", () => {
      const formats = ["pick1", "slider7", "rank3", "pick2of6"];
      const items = ["A", "B", "C", "D", "E", "F"];

      let maxDiff = 0;

      for (let i = 0; i < 1000; i++) {
        const answersA: Array<{ question_id: string; value: any }> = [];
        const answersB: Array<{ question_id: string; value: any }> = [];
        const weightsA = new Map<string, number>();
        const weightsB = new Map<string, number>();

        for (let q = 0; q < 5; q++) {
          const qId = `q-${q}`;
          const format = formats[q % formats.length];

          if (format === "slider7") {
            answersA.push({ question_id: qId, value: Math.floor(Math.random() * 7) + 1 });
            answersB.push({ question_id: qId, value: Math.floor(Math.random() * 7) + 1 });
          } else if (format === "rank3") {
            const shufA = [...items.slice(0, 3)].sort(() => Math.random() - 0.5);
            const shufB = [...items.slice(0, 3)].sort(() => Math.random() - 0.5);
            answersA.push({ question_id: qId, value: shufA });
            answersB.push({ question_id: qId, value: shufB });
          } else if (format === "pick2of6") {
            const shufA = [...items].sort(() => Math.random() - 0.5).slice(0, 2);
            const shufB = [...items].sort(() => Math.random() - 0.5).slice(0, 2);
            answersA.push({ question_id: qId, value: shufA });
            answersB.push({ question_id: qId, value: shufB });
          } else {
            answersA.push({ question_id: qId, value: items[Math.floor(Math.random() * items.length)] });
            answersB.push({ question_id: qId, value: items[Math.floor(Math.random() * items.length)] });
          }

          weightsA.set(qId, Math.random() * 2.5 + 1.0);
          weightsB.set(qId, Math.random() * 2.5 + 1.0);
        }

        const scoreAB = computeProductionSymmetricSimilarity(answersA, answersB, undefined, weightsA, weightsB);
        const scoreBA = computeProductionSymmetricSimilarity(answersB, answersA, undefined, weightsB, weightsA);

        const diff = Math.abs(scoreAB - scoreBA);
        if (diff > maxDiff) maxDiff = diff;
      }

      expect(maxDiff).toBeLessThan(1e-12);
    });
  });
});
