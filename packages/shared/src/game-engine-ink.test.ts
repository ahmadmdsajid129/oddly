import { expect, it } from "vitest";
import { GameRuntime, inkCutouts, inkDelivery, inputSchema, validateProject, type EngineInput } from "./engine";

it("turns a drawn ramp into deterministic geometry and verifies a winning replay", () => {
  const game = inkDelivery();
  const event: EngineInput = { kind: "draw", tick: 2, points: [{ x: 180, y: 205 }, { x: 620, y: 405 }] };
  const runtime = new GameRuntime(game);
  runtime.step();
  runtime.step([event]);
  for (let i = 0; i < 100 && !runtime.frame().result; i++) runtime.step();
  const frame = runtime.frame();
  expect(frame.ink?.strokes).toHaveLength(1);
  expect(frame.result?.win).toBe(true);
  expect(validateProject(game, [0, 1].map((role) => ({ role, ticks: frame.tick, inputs: [event] }))).errors).toEqual([]);
});

it("enforces stroke budgets and bounds on untrusted replay inputs", () => {
  const game = inkDelivery();
  game.scenes[0]!.inkBoard = { strokes: 1, length: 100, thickness: 10 };
  const runtime = new GameRuntime(game);
  const start = { x: 100, y: 300 };
  runtime.step([{ kind: "draw", tick: 1, points: [start, { x: 220, y: 300 }] }]);
  expect(runtime.frame().ink?.remaining).toBe(100);
  runtime.step([{ kind: "draw", tick: 2, points: [start, { x: 130, y: 300 }] }]);
  runtime.step([{ kind: "draw", tick: 3, points: [start, { x: 150, y: 300 }] }]);
  expect(runtime.frame().ink).toMatchObject({ remaining: 70, strokes: [[start, { x: 130, y: 300 }]] });
  expect(inputSchema.safeParse({ kind: "draw", tick: 1, points: Array.from({ length: 17 }, () => start) }).success).toBe(false);
});

it("keeps the shape's drawn contour while the piece drifts, spins and enters the chute", () => {
  const game = inkCutouts();
  const runtime = new GameRuntime(game);
  runtime.step([{ kind: "draw", tick: 1, points: [{ x: 425, y: 405 }, { x: 463, y: 435 }] }]);
  expect(runtime.frame().ink?.placed).toBe(0);
  const event: EngineInput = { kind: "draw", tick: 2, points: [
    { x: 360, y: 105 }, { x: 408, y: 128 }, { x: 399, y: 164 }, { x: 366, y: 146 }, { x: 360, y: 105 },
  ] };
  const initial = runtime.step([event]).ink?.strokes[0];
  for (let i = 0; i < 100 && !runtime.frame().result; i++) runtime.step();
  const finished = runtime.frame();
  expect(finished.ink?.strokes[0]).toHaveLength(event.points.length);
  expect(finished.ink?.strokes[0]).not.toEqual(initial);
  expect(finished.result?.win).toBe(true);
  expect(validateProject(game, [0, 1].map((role) => ({ role, ticks: finished.tick, inputs: [event] }))).errors).toEqual([]);
});
