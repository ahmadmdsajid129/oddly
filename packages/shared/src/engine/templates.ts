import {
  newProject,
  newObject,
  newRule,
  literal,
  input,
  property,
  variable,
  expr,
  type EngineProject,
  type EngineRule,
  type EngineProof,
} from "./schema";

export function inkDelivery(): EngineProject {
  const game = newProject(), scene = game.scenes[0]!;
  game.name = "Ink delivery";
  game.description = "Draw a paper ramp and send a loose bead into its delivery slot.";
  game.mode = "duo";
  game.soloPractice = true;
  game.shareReplay = true;
  game.maxTicks = 600;
  scene.instructions = "Draw a gentle ramp from underneath the bead toward the delivery slot. The bead drops when your first stroke lands.";
  scene.inkBoard = { strokes: 2, length: 560, thickness: 10 };
  scene.objects = [
    { ...newObject("bead"), name: "Waiting bead", label: "•", x: 230, y: 100, width: 36, height: 36,
      fill: "sun", physics: true, gravity: 5, visible: 0, layer: 4 },
    { ...newObject("delivery", "rectangle"), name: "Delivery slot", label: "Deliver here", x: 545, y: 350,
      width: 115, height: 74, fill: "mint", interactive: false },
    { ...newObject("label", "text"), name: "Release marker", label: "Bead drops here ↓", x: 230, y: 50,
      width: 210, height: 32, fill: "ink", interactive: false },
  ];
  scene.rules = [
    { ...newRule("release", "draw"), actions: [{ kind: "set", target: property("bead", "visible"), value: expr(literal(1)) }] },
    { ...newRule("deliver", "tick"), conditions: [{ kind: "overlap", a: "bead", b: "delivery", expected: true }],
      actions: [{ kind: "finish", win: true, score: literal(100), outcome: literal(0) }] },
    { ...newRule("lost", "tick"), conditions: [{ kind: "compare", left: property("bead", "y"), op: "gte", right: literal(475) }],
      actions: [{ kind: "finish", win: false, score: literal(0), outcome: literal(0) }] },
  ];
  return game;
}

export function depthDelivery(): EngineProject {
  const game = newProject(), scene = game.scenes[0]!;
  game.name = "The third aisle";
  game.description = "Deliver the crate to a loading bay across a stockroom with two aisles at different depths.";
  game.mode = "duo";
  game.soloPractice = true;
  game.shareReplay = true;
  game.maxTicks = 900;
  scene.volume = true;
  scene.instructions = "Move the crate right. If the stock blocks it, move forward a few times to use the far aisle.";
  scene.objects = [
    { ...newObject("crate", "rectangle"), name: "Crate", label: "Crate", x: 200, y: 260, z: 60,
      width: 65, height: 65, depth: 55, fill: "sun", physics: true },
    { ...newObject("stock", "rectangle"), name: "Stock", label: "Stock", x: 365, y: 250, z: 60,
      width: 85, height: 100, depth: 100, fill: "coral", solid: true },
    { ...newObject("bay", "rectangle"), name: "Loading bay", label: "Deliver", x: 570, y: 260, z: 210,
      width: 105, height: 85, depth: 70, fill: "mint" },
  ];
  const controls = [["left", "vx", -45], ["right", "vx", 45], ["forward", "vz", 45], ["back", "vz", -45]] as const;
  scene.rules = [
    ...controls.map(([event, axis, speed]): EngineRule => ({ ...newRule(event, event), actions: [
      { kind: "set", target: property("crate", axis), value: expr(literal(speed)) },
    ] })),
    { ...newRule("deliver", "tick"), conditions: [{ kind: "overlap", a: "crate", b: "bay", expected: true }],
      actions: [{ kind: "finish", win: true, score: literal(100), outcome: literal(0) }] },
    { ...newRule("brake", "tick"), actions: [
      { kind: "set", target: property("crate", "vx"), value: expr(literal(0)) },
      { kind: "set", target: property("crate", "vz"), value: expr(literal(0)) },
    ] },
  ];
  return game;
}

export function inkCutouts(): EngineProject {
  const game = newProject(), scene = game.scenes[0]!;
  game.name = "Catch the Cutout";
  game.description = "Draw an odd shape above the chute and let it tumble through before your ink runs out.";
  game.mode = "duo";
  game.soloPractice = true;
  game.shareReplay = true;
  game.partyRace = true;
  game.maxTicks = 800;
  scene.instructions = "Draw above the dotted line. Your shape will drift right and spin. Get a piece into the mint chute.";
  scene.inkBoard = { strokes: 3, length: 750, thickness: 10, ceiling: 205, moving: { gravity: 3, spin: 3, bounce: 32, drift: 2 } };
  scene.objects = [
    { ...newObject("shelf_a", "rectangle"), name: "Left shelf", label: "Shelf", x: 210, y: 270,
      width: 175, height: 25, fill: "coral", solid: true, interactive: false },
    { ...newObject("shelf_b", "rectangle"), name: "Right shelf", label: "Shelf", x: 605, y: 265,
      width: 155, height: 25, fill: "coral", solid: true, interactive: false },
    { ...newObject("chute", "rectangle"), name: "Mint chute", label: "Chute", x: 440, y: 420,
      width: 110, height: 54, fill: "mint", interactive: false },
  ];
  scene.rules = [{ ...newRule("chute", "tick"), conditions: [{ kind: "inkOverlap", object: "chute", expected: true }],
    actions: [{ kind: "finish", win: true, score: literal(100), outcome: literal(0) }] }];
  return game;
}

/** Editable examples composed solely from public scene primitives. */
export function delayedMirror(): EngineProject {
  const p = newProject(),
    s = p.scenes[0]!;
  p.name = "Delayed mirror";
  p.description = "Move the sun and wait for the reflected moon. Land both on their paper targets.";
  p.maxTicks = 400;
  p.variables = [{ id: "points", name: "Accuracy", initial: 100 }];
  s.instructions =
    "Use Left or Right to move the sun. The moon follows after four ticks. Avoid the coral barrier and land on both targets.";
  s.objects = [
    { ...newObject("sun"), name: "Sun", label: "☀", x: 200, y: 250, fill: "sun", layer: 4 },
    { ...newObject("moon"), name: "Moon", label: "☾", x: 600, y: 250, fill: "lilac", layer: 4 },
    {
      ...newObject("lefttarget", "rectangle"),
      name: "Sun target",
      x: 300,
      y: 250,
      width: 90,
      height: 90,
      fill: "mint",
      interactive: false,
      layer: 0,
    },
    {
      ...newObject("righttarget", "rectangle"),
      name: "Moon target",
      x: 500,
      y: 250,
      width: 90,
      height: 90,
      fill: "mint",
      interactive: false,
      layer: 0,
    },
    {
      ...newObject("barrier", "rectangle"),
      name: "Barrier",
      x: 400,
      y: 250,
      width: 35,
      height: 160,
      fill: "coral",
      interactive: false,
      solid: true,
      layer: 2,
    },
  ];
  const move = (id: string, event: "left" | "right", dx: number): EngineRule => ({
    ...newRule(id, event),
    actions: [
      {
        kind: "set",
        target: property("sun", "x"),
        value: expr(property("sun", "x"), "add", literal(dx)),
      },
      {
        kind: "set",
        target: variable("points"),
        value: expr(variable("points"), "subtract", literal(5)),
      },
    ],
  });
  const follow = (id: string, event: "left" | "right"): EngineRule => ({
    ...newRule(id, event),
    delay: 4,
    actions: [
      {
        kind: "set",
        target: property("moon", "x"),
        value: expr(property("sun", "x"), "reflect", literal(800)),
      },
    ],
  });
  s.rules = [
    move("moveleft", "left", -100),
    follow("followleft", "left"),
    move("moveright", "right", 100),
    follow("followright", "right"),
    {
      ...newRule("suncrash", "tick"),
      conditions: [{ kind: "overlap", a: "sun", b: "barrier", expected: true }],
      actions: [{ kind: "finish", win: false, score: variable("points"), outcome: literal(0) }],
    },
    {
      ...newRule("mooncrash", "tick"),
      conditions: [{ kind: "overlap", a: "moon", b: "barrier", expected: true }],
      actions: [{ kind: "finish", win: false, score: variable("points"), outcome: literal(0) }],
    },
    {
      ...newRule("match", "tick"),
      conditions: [
        { kind: "overlap", a: "sun", b: "lefttarget", expected: true },
        { kind: "overlap", a: "moon", b: "righttarget", expected: true },
      ],
      actions: [
        { kind: "sound", sound: "chime" },
        { kind: "finish", win: true, score: variable("points"), outcome: literal(2) },
      ],
    },
  ];
  return p;
}
export const mirrorProof: EngineProof = { role: 0, ticks: 5, inputs: [{ kind: "right", tick: 1 }] };

export function visualChoice(): EngineProject {
  const p = newProject(),
    s = p.scenes[0]!;
  p.name = "Find the odd symbol";
  p.description = "Choose the shape that differs from the others.";
  s.instructions = "Tap the different shape.";
  for (let i = 0; i < 5; i++) {
    const id = `tile${i + 1}`;
    s.objects.push({
      ...newObject(id, i === 3 ? "triangle" : "ellipse"),
      name: `Piece ${i + 1}`,
      x: 100 + i * 150,
      y: 250,
      width: 110,
      height: 110,
      fill: i === 3 ? "mint" : "violet",
    });
    s.rules.push({
      ...newRule(`choose${i + 1}`, "tap"),
      target: id,
      actions: [
        { kind: "finish", win: i === 3, score: literal(i === 3 ? 100 : 0), outcome: literal(i) },
      ],
    });
  }
  return p;
}
export const choiceProof: EngineProof = {
  role: 0,
  ticks: 1,
  inputs: [{ kind: "tap", tick: 1, x: 550, y: 250 }],
};

export function visualRotation(): EngineProject {
  const p = newProject(),
    s = p.scenes[0]!;
  p.name = "Paper rotation";
  p.description = "Rotate the triangle until it points like its twin.";
  s.instructions = "Use Left and Right to rotate. Press Wait to check your angle.";
  s.objects = [
    {
      ...newObject("piece", "triangle"),
      name: "Turn this",
      x: 250,
      y: 230,
      width: 150,
      height: 150,
      fill: "violet",
    },
    {
      ...newObject("target", "triangle"),
      name: "Target",
      x: 550,
      y: 230,
      width: 150,
      height: 150,
      rotation: 90,
      fill: "coral",
      interactive: false,
    },
  ];
  s.rules = [
    {
      ...newRule("left", "left"),
      actions: [
        {
          kind: "set",
          target: property("piece", "rotation"),
          value: expr(property("piece", "rotation"), "subtract", literal(30)),
        },
      ],
    },
    {
      ...newRule("right", "right"),
      actions: [
        {
          kind: "set",
          target: property("piece", "rotation"),
          value: expr(property("piece", "rotation"), "add", literal(30)),
        },
      ],
    },
    {
      ...newRule("check", "wait"),
      conditions: [
        {
          kind: "compare",
          left: property("piece", "rotation"),
          op: "eq",
          right: property("target", "rotation"),
        },
      ],
      actions: [{ kind: "finish", win: true, score: literal(100), outcome: literal(1) }],
    },
  ];
  return p;
}
export const rotationProof: EngineProof = {
  role: 0,
  ticks: 4,
  inputs: [
    { kind: "right", tick: 1 },
    { kind: "right", tick: 2 },
    { kind: "right", tick: 3 },
    { kind: "wait", tick: 4 },
  ],
};

export function draftFromDescription(description: string): EngineProject {
  const text = description.toLowerCase();
  const project = /mirror|reflect|follow|delay/.test(text)
    ? delayedMirror()
    : /rotate|angle|turn/.test(text)
      ? visualRotation()
      : /odd|choice|symbol|spot|different/.test(text)
        ? visualChoice()
        : newProject();
  project.description = description.trim().slice(0, 240) || project.description;
  return project;
}

/** Two roles contribute to a single score on one deterministic board. */
export function splitControl(): EngineProject {
  const p = newProject(),
    scene = p.scenes[0]!;
  p.name = "Meet in the middle";
  p.description = "Move each half of the ticket into the shared target.";
  p.mode = "duo";
  p.live = true;
  p.variables = [
    { id: "leftready", name: "Left ready", initial: 0 },
    { id: "rightready", name: "Right ready", initial: 0 },
  ];
  scene.instructions =
    "Player one presses Right. Player two presses Left. Both ticket halves need to meet.";
  scene.objects = [
    { ...newObject("left"), label: "1", x: 150, y: 250, fill: "violet" },
    { ...newObject("right"), label: "2", x: 650, y: 250, fill: "coral" },
    {
      ...newObject("target", "rectangle"),
      label: "Meet",
      x: 400,
      y: 250,
      width: 150,
      height: 100,
      fill: "mint",
      layer: 0,
      interactive: false,
    },
  ];
  scene.rules = [
    {
      ...newRule("moveone", "right"),
      conditions: [{ kind: "compare", left: input("role"), op: "eq", right: literal(0) }],
      actions: [
        { kind: "set", target: property("left", "x"), value: expr(literal(365)) },
        { kind: "set", target: variable("leftready"), value: expr(literal(1)) },
      ],
    },
    {
      ...newRule("movetwo", "left"),
      conditions: [{ kind: "compare", left: input("role"), op: "eq", right: literal(1) }],
      actions: [
        { kind: "set", target: property("right", "x"), value: expr(literal(435)) },
        { kind: "set", target: variable("rightready"), value: expr(literal(1)) },
      ],
    },
    {
      ...newRule("finish", "tick"),
      conditions: [
        { kind: "compare", left: variable("leftready"), op: "eq", right: literal(1) },
        { kind: "compare", left: variable("rightready"), op: "eq", right: literal(1) },
      ],
      actions: [{ kind: "finish", win: true, score: literal(100), outcome: literal(1) }],
    },
  ];
  return p;
}
export const splitProof: EngineProof = {
  role: 0,
  ticks: 2,
  inputs: [
    { kind: "right", tick: 1, actor: 0 },
    { kind: "left", tick: 2, actor: 1 },
  ],
};

export function privateLiveExample(): EngineProject {
  return { ...splitControl(), maxTicks: 1200 };
}
