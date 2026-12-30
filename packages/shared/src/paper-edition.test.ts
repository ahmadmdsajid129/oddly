import { describe, expect, it } from "vitest";
import {
  authoredPaperEdition,
  generatePaperItem,
  paperAccuracy,
  paperEdition,
  perceptionEdition,
  perceptionMechanics,
  paperMechanics,
  paperStudioTemplate,
  paperSync,
  projectSchema,
  sprintWinner,
} from "./engine";

describe("competitive paper editions", () => {
  it("rotates 36 distinct Perception mechanics and pinpoints one answer per seeded puzzle", () => {
    const counts = new Map<string, number>();
    const invalid: string[] = [];
    for (let day = 0; day < 36; day++) {
      const edition = perceptionEdition(day, 31415);
      expect(edition).toEqual(perceptionEdition(day, 31415));
      expect(authoredPaperEdition(projectSchema.parse(paperStudioTemplate("perception", day)))).toHaveLength(5);
      for (const item of edition) counts.set(item.mechanic!, (counts.get(item.mechanic!) ?? 0) + 1);
      for (let seed = 1; seed <= 1000; seed++) {
        for (const item of perceptionEdition(day, seed * 1679)) {
          if (new Set(item.options).size !== 4 || item.options.length !== 4 || !item.options[item.correct])
            invalid.push(item.mechanic!);
        }
      }
    }
    expect(invalid).toEqual([]);
    expect(counts.size).toBe(perceptionMechanics.length);
    expect(perceptionMechanics).toHaveLength(36);
    expect([...counts.values()]).toEqual(Array(36).fill(5));
  });
  it("generates 1,000 valid instances per template and balances mechanics over a cycle", () => {
    const counts = new Map<string, number>();
    for (let day = 0; day < 30; day++) {
      const items = paperEdition(day, day * 1237);
      expect(items).toHaveLength(5);
      for (const item of items) counts.set(item.name, (counts.get(item.name) ?? 0) + 1);
    }
    expect(counts.size).toBe(30);
    expect([...counts.values()]).toEqual(Array(30).fill(5));
    let invalid = 0;
    for (let i = 0; i < paperMechanics.length; i++) {
      for (let seed = 0; seed < 1000; seed++) {
        const { options, correct, prompt } = generatePaperItem(i, seed * 1679);
        if (options.length !== 4 || new Set(options).size !== 4 || !options[correct] || !prompt)
          invalid++;
      }
    }
    expect(invalid).toBe(0);
  });

  it("counts accuracy before speed, tolerates close timings, and separates Sync from accuracy", () => {
    expect(sprintWinner({ score: 4, elapsed: 6000 }, { score: 3, elapsed: 1500 }, true)).toBe(0);
    expect(sprintWinner({ score: 4, elapsed: 6100 }, { score: 4, elapsed: 6000 }, true)).toBeNull();
    expect(sprintWinner({ score: 4, elapsed: 7100 }, { score: 4, elapsed: 6000 }, true)).toBe(1);
    expect(
      sprintWinner({ score: 4, elapsed: 7100 }, { score: 4, elapsed: 6000 }, false)
    ).toBeNull();
    const items = paperEdition(421);
    const picks = items.map((item) => item.correct);
    expect(paperAccuracy(items, picks)).toBe(100);
    expect(paperSync(items, [], [])).toEqual({ common: 0, score: null });
    expect(paperSync(items, picks, picks)).toEqual({ common: 5, score: 100 });
    expect(paperSync(items, picks.slice(0, 1), picks)).toEqual({ common: 1, score: 100 });
  });

  it("compiles editable Studio editions with sealed rules and rejects an ambiguous answer", () => {
    const project = projectSchema.parse(paperStudioTemplate("sprint", 3));
    const items = authoredPaperEdition(project);
    expect(items).toHaveLength(5);
    expect(items?.every((item) => !("rules" in item))).toBe(true);
    const first = project.scenes[0]!;
    for (const rule of first.rules) {
      const action = rule.actions[0];
      if (action?.kind === "finish") action.win = true;
    }
    expect(authoredPaperEdition(project)).toBeNull();
  });
});
