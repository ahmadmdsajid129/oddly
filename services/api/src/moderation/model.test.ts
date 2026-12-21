import { describe, it, expect } from "vitest";
import { classifyChat, moderationModelInfo } from "./model.js";
import { contextualReview, chatViolation } from "../db/chat-safety.js";
import { starterQuestions } from "../db/coincidence-starter.js";
import { similarity } from "../db/coincidence-similarity.js";
import { evaluation } from "./corpus.js";

describe("Bundled multilingual moderation", () => {
  it("reproduces the independently authored synthetic evaluation", () => {
    let tp = 0,
      fp = 0,
      tn = 0,
      fn = 0;
    for (const row of evaluation) {
      const result = classifyChat(row.text, row.context);
      if (row.label === "safe") {
        if (result.review) fp++;
        else tn++;
      } else if (result.review) tp++;
      else fn++;
    }
    expect({ tp, fp, tn, fn, recall: tp / (tp + fn), falsePositiveRate: fp / (fp + tn) }).toEqual(
      moderationModelInfo.evaluation.evaluation
    );
    expect(tp / (tp + fn)).toBeGreaterThanOrEqual(0.8);
    expect(fp / (fp + tn)).toBeLessThanOrEqual(0.15);
  });
  it("distinguishes the same answer in a puzzle and contact-sharing context", () => {
    const text = "Three comes next";
    expect(classifyChat(text, ["Which numbered tile comes after two?"]).review).toBe(false);
    expect(classifyChat(text, ["Share each digit of your contact number"]).review).toBe(true);
  });
  it("holds model-only abuse for review and lets ordinary conversation pass by default", async () => {
    const text = "I will make your life miserable";
    expect(chatViolation(text)).toBeNull();
    expect(await contextualReview(text, [])).toMatchObject({
      decision: "review",
      model: { category: "abuse" },
    });
    expect(await contextualReview("Hello friend", [])).toMatchObject({ decision: "clear" });
    expect(await contextualReview("こんにちは", [])).toMatchObject({
      decision: "review",
      model: { category: "unsupported_script", risk: null },
    });
  });
  it("ships exactly 500 individually written starter questions that pass deterministic checks", () => {
    const rows = starterQuestions();
    expect(rows).toHaveLength(500);
    expect(new Set(rows.map((q) => q.topic)).size).toBe(25);
    expect(rows.filter((q) => q.reserve)).toHaveLength(50);
    expect(
      rows.filter((q) => [q.prompt, q.option_a, q.option_b].some((value) => chatViolation(value)))
    ).toEqual([]);
  });
  it("ranks paraphrased concepts above unrelated items", () => {
    const a = { prompt: "Your friend sends a film", option_a: "Watch it", option_b: "Save it" };
    const b = { prompt: "Your buddy sends a movie", option_a: "Save it", option_b: "Watch it" };
    const c = { prompt: "You find a quiet garden", option_a: "Explore", option_b: "Rest" };
    expect(similarity(a, b)).toBeGreaterThan(0.6);
    expect(similarity(a, c)).toBeLessThan(0.35);
  });
});
