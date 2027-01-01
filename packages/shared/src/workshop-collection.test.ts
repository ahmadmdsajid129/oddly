import { expect, it } from "vitest";
import { GameRuntime, validateProject, inspectProofSeeds, workshopCollection, workshopProofs } from "./engine";

it("replays all five levels of each original Workshop game in both seats", () => {
  for (const [i, game] of workshopCollection.entries()) {
    const document = game.create();
    const proofs = workshopProofs(document, i);
    const validated = validateProject(document, proofs);
    expect(validated.errors).toEqual([]);
    for (const result of validated.results) {
      expect(result.win).toBe(true);
      expect(new Set(result.marks?.map((mark) => mark.scene))).toEqual(new Set(["level1", "level2", "level3", "level4", "level5"]));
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

it("punishes the fake wobble and offers a second chance after the false quiet signal", () => {
  const bag = new GameRuntime({ ...workshopCollection[0].create(), entry: "level5" });
  const house = new GameRuntime({ ...workshopCollection[2].create(), entry: "level4" });
  function tap(run: GameRuntime, id: string) {
    const frame = run.frame();
    const object = frame.objects.find((item) => item.id === id && item.visible)!;
    return run.step([{ kind: "tap", tick: frame.tick + 1, x: object.x, y: object.y }]);
  }
  bag.step();
  for (const item of ["pear", "tin", "plant", "carry"]) tap(bag, item);
  for (let i = 0; i < 80 && bag.frame().variables.trip !== 3; i++) bag.step();
  tap(bag, "brace");
  for (let i = 0; i < 30 && bag.frame().variables.trip !== 9; i++) bag.step();
  tap(bag, "brace");
  for (let i = 0; i < 20 && !bag.frame().result; i++) bag.step();
  expect(bag.frame().result).toMatchObject({ win: false, marks: expect.arrayContaining([
    expect.objectContaining({ label: "Fell for the handle rattle" }),
  ]) });

  house.step();
  tap(house, "sound0");
  for (let i = 0; i < 8; i++) house.step();
  expect(house.frame().objects.find((item) => item.id === "door")?.label).toBe("Quiet?");
  expect(tap(house, "door").scene).toBe("level4");
  for (let i = 0; i < 30 && !house.frame().variables.quiet; i++) house.step();
  expect(tap(house, "door").scene).toBe("level5");
});
