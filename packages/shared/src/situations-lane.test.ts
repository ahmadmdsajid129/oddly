/**
 * @file situations-lane.test.ts
 * @package @oddly/shared
 *
 * Comprehensive verification suite for Phase 10P (Stage L5: Situations Lane — Cards First):
 * - P10P.01: 8 closed non-evaluative archetypes in DB (`text_archetypes`)
 * - P10P.02: Rule L7 editorial safety validator (rejects all 5 guideline failure cases)
 * - P10P.03: Dominant style archetype mapping (zero numerical scores/ranks)
 * - P10P.04: Situations tactile Satori share card rendering (zero rank/percent)
 * - P10P.05: 10 seeded Rule L7 compliant Situations Drops (50 `scene` questions)
 */

import { describe, expect, it } from "vitest";
import {
  SITUATIONS_ARCHETYPES,
  validateRuleL7Safety,
  validateSituationsDrop,
  computeDominantStyleArchetype,
  formatSituationsMatchHighlight,
  type SceneQuestionDraft,
  type StyleTagLookup,
  type SituationArchetypeKey,
} from "./situations-lane.js";
import { SEED_SITUATIONS_LANE_DROPS } from "./seeds/situations-lane-drops.js";
import { buildSituationsCardFrontTree, renderSituationsShareCardPng } from "./share-cards.js";
import { PrismaClient } from "../generated/client/index.js";

describe("Stage L5 (Phase 10P): Situations Lane — Cards First", () => {
  describe("P10P.01: 8 Closed Non-Evaluative Archetypes", () => {
    it("defines exactly 8 closed behavioral style archetypes", () => {
      expect(SITUATIONS_ARCHETYPES).toHaveLength(8);
      const keys = SITUATIONS_ARCHETYPES.map((a) => a.archetype_key);
      expect(keys).toEqual([
        "calm",
        "playful",
        "shy",
        "bold",
        "guarded",
        "over_the_moon",
        "deflecting",
        "curious",
      ]);
    });

    it("verifies text_archetypes table has all 8 closed archetypes in Postgres", async () => {
      const dbUrl = process.env.DATABASE_URL;
      if (!dbUrl) return;
      const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });
      try {
        const rows = await prisma.textArchetype.findMany({ orderBy: { sort_order: "asc" } });
        expect(rows).toHaveLength(8);
        expect(rows.map((r) => r.archetype_key)).toEqual([
          "calm",
          "playful",
          "shy",
          "bold",
          "guarded",
          "over_the_moon",
          "deflecting",
          "curious",
        ]);
      } finally {
        await prisma.$disconnect();
      }
    });
  });

  describe("P10P.02: Rule L7 Editorial Safety Validation Engine", () => {
    const baseOptions: SceneQuestionDraft["options"] = [
      { label: "Take a breath and stay steady", value: "a", archetype_key: "calm" },
      { label: "Crack a warm joke", value: "b", archetype_key: "playful" },
      { label: "Ask a thoughtful question", value: "c", archetype_key: "curious" },
    ];

    it("rejects all 5 disallowed scenario patterns from docs/situations-lane-guidelines.md", () => {
      const rejectedDrafts: SceneQuestionDraft[] = [
        {
          position: 1,
          format: "scene",
          scene_asset_key: "bad-1",
          prompt: "Someone gives you a flirty wink across the bar. What is your move to get their number?",
          options: baseOptions,
        },
        {
          position: 2,
          format: "scene",
          scene_asset_key: "bad-2",
          prompt: "A friend confesses they are struggling with deep clinical depression. How do you fix them?",
          options: baseOptions,
        },
        {
          position: 3,
          format: "scene",
          scene_asset_key: "bad-3",
          prompt: "Your colleague is yelled at. Are you a Sigma who stays silent or a Beta who cries?",
          options: baseOptions,
        },
        {
          position: 4,
          format: "scene",
          scene_asset_key: "bad-4",
          prompt: "A politician visits your campus. How do you heckle them?",
          options: baseOptions,
        },
        {
          position: 5,
          format: "scene",
          scene_asset_key: "bad-5",
          prompt: "A boy asks a girl out and she says no, but he keeps texting her all night.",
          options: baseOptions,
        },
      ];

      for (const draft of rejectedDrafts) {
        const res = validateRuleL7Safety(draft);
        expect(res.valid, `Expected rejection for: ${draft.prompt}`).toBe(false);
        expect(res.errors.length).toBeGreaterThan(0);
      }
    });
  });

  describe("P10P.03: Dominant Style Archetype Engine", () => {
    it("maps reaction patterns to dominant style archetype with zero numerical scores or ranks", () => {
      const styleTagMap: StyleTagLookup = new Map([
        ["q1", new Map<string, { archetype_key: SituationArchetypeKey }>([["a", { archetype_key: "calm" }], ["b", { archetype_key: "playful" }]])],
        ["q2", new Map<string, { archetype_key: SituationArchetypeKey }>([["a", { archetype_key: "calm" }], ["b", { archetype_key: "bold" }]])],
        ["q3", new Map<string, { archetype_key: SituationArchetypeKey }>([["a", { archetype_key: "curious" }], ["b", { archetype_key: "calm" }]])],
      ]);

      const playerPicks = [
        { question_id: "q1", value: "a" },
        { question_id: "q2", value: "a" },
        { question_id: "q3", value: "b" },
      ];
      const twinPicks = [
        { question_id: "q1", value: "b" },
        { question_id: "q2", value: "a" },
        { question_id: "q3", value: "b" },
      ];

      const style = computeDominantStyleArchetype(playerPicks, styleTagMap);
      expect(style.archetype_key).toBe("calm");
      expect(style.label).toBe("The Calm Anchor");

      const highlight = formatSituationsMatchHighlight(playerPicks, twinPicks, styleTagMap);
      expect(highlight.shared_style).toBe(true);
      expect(highlight.summary_line).toContain("The Calm Anchor");
      expect(highlight.summary_line).not.toMatch(/\d+%/);
    });
  });

  describe("P10P.04: Situations Share Card (Zero Rank / Zero Percent)", () => {
    it("renders valid PNG with archetype label and zero percentage or rank text", async () => {
      const vdom = buildSituationsCardFrontTree(
        {
          shortId: "sit123",
          archetypeLabel: "The Calm Anchor",
          styleDescription: "Steady and unfazed when unexpected moments land.",
          twinSummary: "You both move through moments as The Calm Anchor.",
        },
        "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
      );
      const serialized = JSON.stringify(vdom);
      expect(serialized).toContain("The Calm Anchor");
      expect(serialized.replace(/"100%"/g, "")).not.toMatch(/\d+%/);

      const png = await renderSituationsShareCardPng({
        shortId: "sit123",
        archetypeLabel: "The Calm Anchor",
        styleDescription: "Steady and unfazed when unexpected moments land.",
        twinSummary: "You both move through moments as The Calm Anchor.",
      });
      expect(Buffer.isBuffer(png)).toBe(true);
      expect(png.subarray(0, 4).toString("hex")).toBe("89504e47");
    });
  });

  describe("P10P.05: 10 Rule L7 Compliant Situations Drops (50 scene questions)", () => {
    it("contains 10 drops with 50 scene questions and 0 Rule L7 violations", () => {
      expect(SEED_SITUATIONS_LANE_DROPS).toHaveLength(10);
      let totalQuestions = 0;

      for (const drop of SEED_SITUATIONS_LANE_DROPS) {
        const res = validateSituationsDrop(drop);
        expect(
          res.valid,
          `Drop ${drop.drop_date} failed Rule L7 validation: ${res.errors.join("; ")}`
        ).toBe(true);
        totalQuestions += drop.questions.length;
      }

      expect(totalQuestions).toBe(50);
    });
  });
});

