import { describe, it, expect } from "vitest";
import { defaultLevel } from "./daily-games";
import { recipe } from "./tickets";
import type { EngineScene, EngineInput } from "./engine";
import {
  GameRuntime,
  splitControl,
  splitProof,
  liveFrame,
  appendComponent,
  adaptDailyLevel,
  adaptHiddenTwin,
  adaptDuoChallenge,
  replayProject,
  validateProject,
  compileProject,
  delayedMirror,
  visualChoice,
  visualRotation,
  mirrorProof,
  choiceProof,
  rotationProof,
  newProject,
  newObject,
  newRule,
  newScene,
  expr,
  literal,
  property,
  variable,
  input,
  MAX_OPERATIONS,
  searchShortProof,
  EngineSession,
} from "./engine/index.js";

describe("Declarative Studio engine", () => {
  it("imports all supported Hidden Twin recipe kinds, including authored nodes and scenes", () => {
    const graph = {
      ...recipe(17, 74),
      title: "Node puzzle",
      graph: {
        version: 1,
        nodes: [
          { id: 0, op: "start", x: 0, y: 0, n: 1, next: 1 },
          { id: 1, op: "pick", x: 100, y: 0, n: 1, next: 2 },
          { id: 2, op: "end", x: 200, y: 0, n: 1 },
        ],
      },
    };
    const scene = {
      ...recipe(18, 74),
      title: "Turn puzzle",
      scene: {
        version: 1,
        instructions: "Move and wait",
        objects: [{ name: "Sun", shape: "☀", x: 0, y: 1 }],
        vars: [0, 0, 0],
        rules: [
          {
            event: "Right",
            when: "Always",
            left: 0,
            right: 0,
            op: "Add",
            target: 0,
            source: -1,
            amount: 1,
            delay: 0,
          },
          {
            event: "Wait",
            when: "Always",
            left: 0,
            right: 0,
            op: "Win",
            target: 0,
            source: 0,
            amount: 0,
            delay: 0,
          },
        ],
      },
      proofs: Array.from({ length: 5 }, (_, i) => [...Array(i).fill(1), 4]),
    };
    const tap = (s: EngineScene, target: string, tick: number): EngineInput => {
      const o = s.objects.find((x) => x.id === target)!;
      return { kind: "tap", x: o.x, y: o.y, tick };
    };
    for (const file of [
      ...Array.from({ length: 17 }, (_, i) => i)
        .filter((i) => i !== 7)
        .map((i) => recipe(i, 74)),
      graph,
      scene,
    ]) {
      const project = adaptHiddenTwin(file);
      expect(compileProject(project).errors, String(file.kind)).toEqual([]);
      for (let stamp = 0; stamp < 5; stamp++) {
        const target = project.scenes[stamp + 1]!;
        const inputs = [
          tap(project.scenes[0]!, "open" + stamp, 1),
          ...target.rules.map((r, i) => tap(target, r.target!, i + 2)),
        ];
        expect(
          replayProject(project, { role: 0, ticks: inputs.length, inputs }).frame?.result
        ).toMatchObject({ win: true, outcome: stamp });
      }
    }
  });
  it("imports winning, separately replayable halves for all four Daily Duo recipes", () => {
    for (const kind of ["circuit", "mirror", "rule", "words"] as const) {
      const project = adaptDuoChallenge({ game: "duo", kind, seed: 4294967295 });
      const proofs = [0, 1].map((role) => {
        const scene = project.scenes[role + 1]!;
        const rules =
          kind === "words" ? scene.rules.filter((r) => r.id.endsWith("_0")) : scene.rules;
        const inputs = rules.map((r, i) => {
          const o = scene.objects.find((x) => x.id === r.target)!;
          return { kind: "tap" as const, x: o.x, y: o.y, tick: i + 2 };
        });
        return { role, inputs, ticks: inputs.length + 1 };
      });
      expect(validateProject(project, proofs).errors, kind).toEqual([]);
    }
  });
  it("converts legacy Ghost and Perception course parameters into valid editable practice", () => {
    for (const game of ["ghost", "perception"] as const) {
      const project = adaptDailyLevel(defaultLevel(game, 12345));
      expect(compileProject(project).errors).toEqual([]);
      let tick = 0;
      const inputs = project.scenes.flatMap((scene) => {
        tick += Math.max(0, ...scene.timeline.map((key) => key.tick));
        return scene.rules.map((rule) => {
          const button = scene.objects.find((object) => object.id === rule.target)!;
          return { kind: "tap" as const, x: button.x, y: button.y, tick: ++tick };
        });
      });
      expect(replayProject(project, { role: 0, ticks: tick, inputs }).frame?.result?.win).toBe(
        true
      );
    }
  });
  it("imports reusable graph components with isolated references and replays pinch input", () => {
    const first = visualChoice(),
      second = delayedMirror(),
      added = appendComponent(first, second, "puzzle");
    expect(added.document.scenes).toHaveLength(2);
    expect(compileProject(added.document).errors).toEqual([]);
    const replay = { ...added.document, entry: added.entry };
    expect(replayProject(replay, mirrorProof).valid).toBe(true);
    const p = newProject(),
      s = p.scenes[0]!;
    s.rules = [
      {
        ...newRule("pinch", "pinch"),
        conditions: [{ kind: "compare", left: input("dx"), op: "gte", right: literal(20) }],
        actions: [{ kind: "finish", win: true, score: literal(100), outcome: literal(0) }],
      },
    ];
    expect(
      replayProject(p, {
        role: 0,
        ticks: 1,
        inputs: [{ kind: "pinch", tick: 1, x: 400, y: 250, delta: 25 }],
      }).valid
    ).toBe(true);
  });
  it("requires both authenticated actor roles for the live split-control project", () => {
    const p = splitControl();
    expect(validateProject(p, [splitProof]).errors).toEqual([]);
    expect(
      liveFrame(
        p,
        [
          { kind: "left", tick: 1, actor: 0 },
          { kind: "right", tick: 2, actor: 1 },
        ],
        2
      ).result
    ).toBeNull();
    expect(liveFrame(p, splitProof.inputs, 2).result).toMatchObject({ win: true, score: 100 });
    expect(
      validateProject(p, [
        { ...splitProof, inputs: splitProof.inputs.map((i) => ({ ...i, actor: 0 })) },
      ]).errors.length
    ).toBeGreaterThan(0);
    expect(
      replayProject(visualChoice(), {
        ...choiceProof,
        inputs: choiceProof.inputs.map((i) => ({ ...i, actor: 1 })),
      }).valid
    ).toBe(false);
  });

  it("keeps 200 independently replayed player attempts deterministic and isolated", () => {
    const runs = Array.from({ length: 200 }, (_, i) =>
      i % 2 === 0
        ? ([delayedMirror(), mirrorProof] as const)
        : ([visualChoice(), choiceProof] as const)
    );
    const timings: number[] = [];
    for (const [project, proof] of runs) {
      const start = performance.now();
      const result = replayProject(project, proof);
      timings.push(performance.now() - start);
      expect(result.valid && result.frame?.result?.win).toBe(true);
    }
    timings.sort((a, b) => a - b);
    console.info(
      `Engine replay sample: 200 independent attempts, p95 ${timings[189]!.toFixed(3)} ms`
    );
  });
  it("executes an authored delayed mirror with exact delayed capture, collisions, score and stamp", () => {
    const p = delayedMirror(),
      run = new GameRuntime(p);
    expect(compileProject(p).errors).toEqual([]);
    let frame = run.step([{ kind: "right", tick: 1 }]);
    expect(frame.objects.find((o) => o.id === "sun")?.x).toBe(300);
    expect(frame.objects.find((o) => o.id === "moon")?.x).toBe(600);
    expect(frame.pending).toBe(1);
    for (let i = 2; i <= 4; i++) expect(run.step().result).toBeNull();
    frame = run.step();
    expect(frame.objects.find((o) => o.id === "moon")?.x).toBe(500);
    expect(frame.result).toMatchObject({ win: true, score: 95, outcome: 2, tick: 5 });
    expect(replayProject(p, mirrorProof)).toMatchObject({
      valid: true,
      frame: { result: frame.result },
    });
    const crash = replayProject(p, {
      role: 0,
      ticks: 2,
      inputs: [
        { kind: "right", tick: 1 },
        { kind: "right", tick: 2 },
      ],
    });
    expect(crash.frame?.result?.win).toBe(false);
    expect(validateProject(p, [mirrorProof]).errors).toEqual([]);
  });
  it("uses the same primitives for visual choices and rotation puzzles", () => {
    expect(validateProject(visualChoice(), [choiceProof]).results[0]).toMatchObject({
      win: true,
      score: 100,
      outcome: 3,
    });
    expect(validateProject(visualRotation(), [rotationProof]).results[0]).toMatchObject({
      win: true,
      score: 100,
      outcome: 1,
    });
    const pair = {
      ...visualChoice(),
      mode: "duo" as const,
      duoGoal: { kind: "different-outcome" as const, target: 0 },
    };
    expect(validateProject(pair, [choiceProof, { ...choiceProof, role: 1 }]).errors).toHaveLength(
      1
    );
    expect(
      validateProject({ ...pair, duoGoal: { kind: "same-outcome", target: 0 } }, [
        choiceProof,
        { ...choiceProof, role: 1 },
      ]).errors
    ).toEqual([]);
    expect(
      replayProject(visualChoice(), {
        role: 0,
        ticks: 1,
        inputs: [{ kind: "tap", tick: 1, x: 100, y: 250 }],
      }).frame?.result?.win
    ).toBe(false);
  });
  it("supports deterministic generators, timers, scene transitions and role-scoped branches", () => {
    const p = newProject();
    p.mode = "duo";
    p.variables = [{ id: "draw", name: "Seeded roll", initial: 0 }];
    const s = p.scenes[0]!,
      next = newScene("second");
    p.scenes.push(next);
    s.rules = [
      {
        ...newRule("generate", "enter"),
        actions: [
          {
            kind: "set",
            target: variable("draw"),
            value: expr(literal(50), "random", literal(90)),
          },
        ],
      },
      { ...newRule("transition", "wait"), actions: [{ kind: "scene", scene: "second" }] },
    ];
    next.timeline = [{ tick: 1, target: variable("draw"), value: 75 }];
    next.rules = [
      {
        ...newRule("win", "tick"),
        conditions: [{ kind: "compare", left: input("role"), op: "eq", right: literal(1) }],
        actions: [{ kind: "finish", win: true, score: variable("draw"), outcome: literal(4) }],
      },
      {
        ...newRule("other", "tick"),
        conditions: [{ kind: "compare", left: input("role"), op: "eq", right: literal(0) }],
        actions: [{ kind: "finish", win: true, score: literal(50), outcome: literal(0) }],
      },
    ];
    expect(compileProject(p).errors).toEqual([]);
    const proof = { role: 1, ticks: 2, inputs: [{ kind: "wait" as const, tick: 1 }] };
    expect(replayProject(p, proof)).toEqual(replayProject(p, proof));
    expect(replayProject(p, proof).frame?.result).toMatchObject({ score: 75, outcome: 4 });
    expect(validateProject(p, [proof]).errors).toHaveLength(1);
    expect(validateProject(p, [proof, { ...proof, role: 0 }]).errors).toEqual([]);
  });
  it("rejects malformed references, out-of-order input, fabricated terminal tick and missing proof", () => {
    const p = delayedMirror();
    expect(replayProject(p, { ...mirrorProof, ticks: 4 }).valid).toBe(false);
    expect(replayProject(p, { ...mirrorProof, ticks: 6 }).valid).toBe(false);
    expect(
      replayProject(p, {
        ...mirrorProof,
        inputs: [
          { kind: "right", tick: 2 },
          { kind: "left", tick: 1 },
        ],
      }).valid
    ).toBe(false);
    expect(
      replayProject(p, {
        ...mirrorProof,
        inputs: Array.from({ length: 5 }, () => ({ kind: "right", tick: 1 })),
      }).valid
    ).toBe(false);
    expect(validateProject(p, []).errors).toHaveLength(1);
    p.scenes[0]!.objects = p.scenes[0]!.objects.filter((o) => o.id !== "moon");
    expect(compileProject(p).errors.some((e) => e.includes("moon"))).toBe(true);
  });
  it("runs bounded physics, drag, overlap conditions and timeout", () => {
    const p = newProject();
    p.maxTicks = 20;
    const s = p.scenes[0]!;
    s.objects = [
      {
        ...newObject("ball"),
        x: 100,
        y: 100,
        physics: true,
        vx: 20,
        bounce: 100,
        width: 40,
        height: 40,
      },
      {
        ...newObject("wall", "rectangle"),
        x: 170,
        y: 100,
        width: 20,
        height: 100,
        solid: true,
        interactive: false,
      },
    ];
    s.rules = [
      {
        ...newRule("drag", "drag"),
        target: "ball",
        actions: [{ kind: "set", target: property("ball", "x"), value: expr(input("x")) }],
      },
      {
        ...newRule("win", "wait"),
        conditions: [{ kind: "compare", left: literal(0), op: "eq", right: literal(1) }],
      },
    ];
    const r = new GameRuntime(p);
    r.step([{ kind: "press", tick: 1, x: 100, y: 100 }]);
    expect(r.step([{ kind: "drag", tick: 2, x: 130, y: 100 }]).objects[0]?.vx).toBe(-20);
    for (let i = 3; i <= 20; i++) r.step();
    expect(r.frame().result?.reason).toBe("timeout");
    expect(r.frame().operations).toBeLessThan(MAX_OPERATIONS);
  });
  it("supports interpolated timelines, derived gestures and bounded proof suggestions", () => {
    const mirror = delayedMirror(),
      found = searchShortProof(mirror);
    expect(found).not.toBeNull();
    expect(replayProject(mirror, found!).frame?.result?.win).toBe(true);
    const p = newProject(),
      s = p.scenes[0]!;
    s.objects = [{ ...newObject("tile"), x: 100, y: 100 }];
    p.variables = [{ id: "counter", name: "Counter", initial: 0 }];
    s.timeline = [{ tick: 4, target: variable("counter"), value: 100, curve: "linear" }];
    s.rules = [
      {
        ...newRule("held", "hold"),
        target: "tile",
        actions: [{ kind: "finish", win: true, score: variable("counter"), outcome: literal(0) }],
      },
    ];
    const game = new GameRuntime(p);
    expect(game.step([{ kind: "press", tick: 1, x: 100, y: 100 }]).variables.counter).toBe(25);
    for (let t = 2; t <= 6; t++) game.step();
    expect(game.frame().result).toMatchObject({ win: true, score: 100, tick: 6 });
    s.rules = [
      {
        ...newRule("swipe", "swipe"),
        target: "tile",
        conditions: [{ kind: "compare", left: input("dx"), op: "gte", right: literal(60) }],
      },
    ];
    expect(
      replayProject(p, {
        role: 0,
        ticks: 2,
        inputs: [
          { kind: "press", tick: 1, x: 100, y: 100 },
          { kind: "release", tick: 2, x: 180, y: 100 },
        ],
      }).valid
    ).toBe(true);
  });
  it("restores an unfinished local checkpoint by replaying inputs, not trusting saved score", () => {
    const project = delayedMirror(),
      first = new EngineSession(project, 0, () => {});
    first.enqueue({ kind: "right" });
    first.step();
    first.step();
    const next = new EngineSession(project, 0, () => {});
    expect(next.restore(first.proof())).toBe(true);
    for (let i = 0; i < 3; i++) next.step();
    expect(next.frame.result).toMatchObject({ win: true, score: 95, tick: 5 });
    expect(replayProject(project, next.proof()).valid).toBe(true);
  });
});
