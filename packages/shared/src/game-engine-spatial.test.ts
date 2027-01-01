import { expect, it } from "vitest";
import { depthDelivery, GameRuntime, spatialTap, hitSpatial, validateProject, type EngineInput } from "./engine";

it("uses depth for solid collisions, goals and verified routes", () => {
  const game = depthDelivery();
  function play(inputs: EngineInput["kind"][]) {
    const runtime = new GameRuntime(game);
    const events = inputs.map((kind, i) => ({ kind, tick: i + 1 }) as EngineInput);
    for (const event of events) runtime.step([event]);
    return { frame: runtime.frame(), events };
  }
  const blocked = play(Array.from({ length: 9 }, () => "right"));
  expect(blocked.frame.objects.find((object) => object.id === "crate")?.x).toBeLessThan(330);
  expect(blocked.frame.result).toBeNull();

  const run = play(["forward", "forward", "forward", "right", "right", "right", "right", "right", "right", "right"]);
  expect(run.frame.objects.find((object) => object.id === "crate")?.z).toBe(195);
  expect(run.frame.result?.win).toBe(true);
  const ticks = run.frame.result!.tick;
  const inputs = run.events.filter((event) => event.tick <= ticks);
  expect(validateProject(game, [0, 1].map((role) => ({ role, ticks, inputs }))).errors).toEqual([]);
});

it("routes a projected tap to the front face", () => {
  const object = { ...depthDelivery().scenes[0]!.objects[0]!, interactive: true };
  const point = spatialTap(object);
  expect(hitSpatial([object], point.x, point.y)).toBe(object);
});
