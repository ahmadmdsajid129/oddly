import { expect, it } from "vitest";
import { bindMechanic, catchTheCutout, cutoutProofStroke, GameRuntime, mechanicObjects, validateProject, inspectProofSeeds, workshopCollection, workshopProofs } from "./engine";

it("replays all five levels of each original Workshop game in both seats", () => {
  for (const [i, game] of workshopCollection.entries()) {
    const document = game.create();
    const proofs = workshopProofs(document, i);
    const validated = validateProject(document, proofs);
    expect(validated.errors).toEqual([]);
    for (const [role, result] of validated.results.entries()) {
      expect(result.win).toBe(true);
      expect(new Set(result.marks?.map((mark) => mark.scene))).toEqual(new Set(["level1", "level2", i === 2 && role === 1 ? "pantry" : "level3", "level4", "level5"]));
    }
    expect(inspectProofSeeds(document, proofs).every((run) => run.passed)).toBe(true);
  }
});

it("binds reusable motion to a different prop and verifies all three house presets", () => {
  const house = workshopCollection[2].create();
  const pack = house.mechanics![0]!;
  expect(mechanicObjects(pack.rules)).toEqual(["ghost"]);
  expect(bindMechanic(pack.rules, { ghost: "cat" }, () => "catwalk")[0]).toMatchObject({
    id: "catwalk", actions: [{ target: { id: "cat" }, value: { a: { id: "cat" } } }],
  });
  const timings = house.difficulty!.presets.map(({ id }) => {
    const variant = { ...house, difficulty: { ...house.difficulty!, selected: id } };
    const proofs = workshopProofs(variant, 2);
    expect(validateProject(variant, proofs).errors).toEqual([]);
    return proofs[0]!.ticks;
  });
  expect(new Set(timings).size).toBe(3);
});

it("keeps the run clock when a checkpoint resets the room", () => {
  const run = new GameRuntime(workshopCollection[2].create());
  run.step();
  const bell = run.frame().objects.find(({ id }) => id === "sound0")!;
  run.step([{ kind: "tap", tick: 2, x: bell.x, y: bell.y }]);
  expect(run.frame().variables.noise).toBe(1);
  const retried = run.step([{ kind: "retry", tick: 3 }]);
  expect(retried).toMatchObject({ tick: 3, sceneTick: 0, variables: { noise: 0 }, checkpoint: { scene: "level1", retries: 1 } });
});

it("shreds the wrong delivery, then restores ink without resetting the race clock", () => {
  const game = { ...catchTheCutout(), entry: "level3" };
  const run = new GameRuntime(game);
  run.step();
  let frame = run.step([{ kind: "draw", tick: 2, points: cutoutProofStroke(627) }]);
  for (let t = 0; t < 34 && frame.variables.stamp === 0; t++) frame = run.step();
  expect(frame.objects.find((object) => object.id === "note")?.label).toContain("Shredded");
  expect(frame.ink?.placed).toBe(1);
  const shreddedAt = frame.tick;
  for (let t = 0; t < 22 && !frame.checkpoint?.retries; t++) frame = run.step();
  expect(frame).toMatchObject({ scene: "level3", checkpoint: { retries: 1 }, ink: { remaining: 370, placed: 0 } });
  expect(frame.tick).toBeGreaterThan(shreddedAt);
  frame = run.step([{ kind: "draw", tick: frame.tick + 1, points: cutoutProofStroke(386) }]);
  for (let t = 0; t < 35 && frame.scene === "level3"; t++) frame = run.step();
  expect(frame.scene).toBe("level4");
});

it("requires a new first delivery after the two stamps in the previous room", () => {
  const course = catchTheCutout();
  const proof = workshopProofs(course, 3)[0]!;
  const run = new GameRuntime(course);
  let flipped = false;
  for (let tick = 1; tick <= proof.ticks; tick++) {
    const frame = run.step(proof.inputs.filter((input) => input.tick === tick));
    if (frame.scene === "level5" && frame.objects.find((object) => object.id === "first_bin")?.label === "Sent") {
      flipped = true;
    }
  }
  expect(flipped).toBe(true);
  expect(run.frame().result?.win).toBe(true);
});

it("asks for an observation before showing labels and requires the cloud experiments in order", () => {
  const game = workshopCollection[1].create();
  const runtime = new GameRuntime({ ...game, entry: "level3" });
  function tap(id: string) {
    const frame = runtime.frame(), object = frame.objects.find((item) => item.id === id)!;
    return runtime.step([{ kind: "tap", tick: frame.tick + 1, x: object.x, y: object.y }]);
  }
  runtime.step();
  expect(tap("tool1").variables.observed).toBe(0);
  expect(tap("label2").variables.choice).toBe(-1);
  expect(tap("tool0").variables.observed).toBe(1);
  expect(tap("tool1").objects.find(({ id }) => id === "label2")?.visible).toBe(1);
  tap("label0");
  expect(tap("exhibit").objects.find(({ id }) => id === "note")?.label).toMatch(/spat/);
  tap("label2");
  expect(tap("exhibit").objects.find(({ id }) => id === "next")?.visible).toBe(1);
});

it("records a paper-bag spill and moves the spring charm through the scene", () => {
  const doc = workshopCollection[0].create();
  const proof = workshopProofs(doc, 0)[0]!;
  const inputs = proof.inputs.filter((item) => item.tick <= 10);
  const runtime = new GameRuntime(doc);
  let thrown = false;
  for (let tick = 1; tick < 180; tick++) {
    const frame = runtime.step(inputs.filter((input) => input.tick === tick));
    if (frame.objects.find(({ id }) => id === "spill_pear")?.visible) {
      expect(frame.objects.find((item) => item.id === "charm")!.x).toBeGreaterThan(300);
      thrown = true;
    }
    if (!frame.checkpoint?.retries) continue;
    expect(thrown).toBe(true);
    expect(frame).toMatchObject({ scene: "level1", sceneTick: 0, result: null });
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
  const spilled = tap(bag, "brace");
  expect(spilled.objects.find(({ id }) => id === "note")?.label).toMatch(/False alarm/);
  for (let i = 0; i < 30 && !bag.frame().checkpoint?.retries; i++) bag.step();
  expect(bag.frame().checkpoint).toEqual({ scene: "level5", retries: 1 });

  house.step();
  tap(house, "sound0");
  for (let i = 0; i < 8; i++) house.step();
  expect(house.frame().objects.find((item) => item.id === "door")?.label).toBe("Quiet?");
  expect(tap(house, "door").scene).toBe("level4");
  for (let i = 0; i < 30 && !house.frame().variables.quiet; i++) house.step();
  expect(tap(house, "door").scene).toBe("level4");
  for (let i = 0; i < 15 && house.frame().variables.sweep !== 1; i++) house.step();
  expect(house.frame().variables.sweep).toBe(1);
  tap(house, "hide");
  for (let i = 0; i < 30 && house.frame().scene === "level4"; i++) house.step();
  expect(house.frame().scene).toBe("level5");
});
