import { expect, it } from "vitest";
import { GameRuntime, validateProject, inspectProofSeeds, workshopCollection, workshopProofs } from "./engine";

it("replays all three levels of each original Workshop game in both seats", () => {
  for (const [i, game] of workshopCollection.entries()) {
    const document = game.create();
    const proofs = workshopProofs(document, i);
    const validated = validateProject(document, proofs);
    expect(validated.errors).toEqual([]);
    for (const result of validated.results) {
      expect(result.win).toBe(true);
      expect(new Set(result.marks?.map((mark) => mark.scene))).toEqual(new Set(["level1", "level2", "level3"]));
    }
    expect(inspectProofSeeds(document, proofs).every((run) => run.passed)).toBe(true);
  }
});

it("records a paper-bag spill and moves the spring charm through the scene", () => {
  const doc = workshopCollection[0].create();
  const proof = workshopProofs(doc, 0)[0]!;
  const inputs = proof.inputs.filter((item) => item.tick <= 10);
  const runtime = new GameRuntime(doc);
  for (let tick = 1; tick < 180; tick++) {
    const frame = runtime.step(inputs.filter((input) => input.tick === tick));
    if (!frame.result) continue;
    expect(frame.result.win).toBe(false);
    expect(frame.result.marks?.some((mark) => mark.label === "Missed the wobble")).toBe(true);
    expect(frame.objects.find((item) => item.id === "charm")!.x).toBeGreaterThan(300);
    return;
  }
  throw Error("The spill should settle promptly.");
});
