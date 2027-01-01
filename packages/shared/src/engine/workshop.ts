import {
  expr, literal, newObject, newProject, newRule, newScene, property, variable,
  type EngineAction, type EngineCondition, type EngineEvent, type EngineInput,
  type EngineObject, type EngineProject, type EngineProof, type EngineRule,
} from "./schema";
import { GameRuntime } from "./runtime";

const defineRule = (
  id: string, event: EngineEvent, actions: EngineAction[],
  conditions: EngineCondition[] = [], target?: string, delay = 0,
): EngineRule => ({ ...newRule(id, event), actions, conditions, target, delay });
const test = (id: string, op: "eq" | "ne" | "gt" | "gte" | "lte", n: number): EngineCondition =>
  ({ kind: "compare", left: variable(id), op, right: literal(n) });
const at = (id: string, n: number): EngineCondition =>
  ({ kind: "compare", left: property(id, "x"), op: "gte", right: literal(n) });
const set = (id: string, value: number): EngineAction =>
  ({ kind: "set", target: variable(id), value: expr(literal(value)) });
const move = (id: string, key: "x" | "y" | "rotation" | "visible" | "scale" | "vx", value: number): EngineAction =>
  ({ kind: "set", target: property(id, key), value: expr(literal(value)) });
const add = (id: string, amount: number): EngineAction =>
  ({ kind: "set", target: variable(id), value: expr(variable(id), "add", literal(amount)) });
const caption = (object: string, text: string): EngineAction => ({ kind: "caption", object, text });
const ink = (object: string, fill: EngineObject["fill"]): EngineAction => ({ kind: "ink", object, fill });
const mark = (key: string, label: string): EngineAction => ({ kind: "mark", key, label });
const finish = (win: boolean, outcome = literal(0)): EngineAction =>
  ({ kind: "finish", win, score: literal(win ? 100 : 0), outcome });
const sceneChange = (level: number, outcome = literal(0)): EngineAction =>
  level === 3 ? finish(true, outcome) : { kind: "scene", scene: "level" + (level + 1) };
const obj = (
  id: string, label: string, x: number, y: number, width: number, height: number,
  fill: EngineObject["fill"], settings: Partial<EngineObject> = {},
): EngineObject => ({
  ...newObject(id, "button"), name: label.slice(0, 40) || id, label, x, y, width, height, fill,
  ...settings,
});
const text = (id: string, label: string, x: number, y: number, width = 700) =>
  obj(id, label, x, y, width, 35, "ink", { shape: "text", interactive: false, announce: id === "note" });

function project(name: string, description: string, variables: string[]): EngineProject {
  return {
    ...newProject(), name, description, entry: "level1", maxTicks: 1200, mode: "duo",
    soloPractice: true, shareReplay: true, featured: true,
    variables: variables.map((id) => ({ id, name: id, initial: 0 })),
    scenes: [],
  };
}

/** These projects use the same editable objects, conditions and actions as a blank Studio document. */
export function oneTripOnly() {
  const game = project("One Trip Only", "Pack everything into one paper bag. Brace it when it wobbles on the way to the door.", ["packed", "trip", "first"]);
  const cargo = [
    ["pear", "Pear", "mint", "ellipse"],
    ["tin", "Tin", "lilac", "rectangle"],
    ["plant", "Plant", "coral", "triangle"],
  ] as const;
  const routes = [
    { name: "Kitchen tile", bump: 410, spill: 550, speed: 8 },
    { name: "The rug buckle", bump: 405, spill: 530, speed: 9 },
    { name: "Doorstep dash", bump: 380, spill: 500, speed: 10 },
  ];
  game.scenes = routes.map(({ name, bump, spill, speed }, index) => {
    const level = index + 1, scene = newScene("level" + level);
    return {
      ...scene, name, level, springs: [{ body: "charm", anchor: "bag", length: 86, strength: 11, damping: 20 }], instructions: "Pack the three items in any order. Carry the bag and brace when it tilts.",
      objects: [
        text("sign", name, 400, 45),
        text("note", "Pick what goes in first.", 400, 85),
        obj("floor", "", 400, 356, 716, 12, "lilac", { shape: "rectangle", interactive: false, layer: 0 }),
        obj("door", "DOOR", 709, 264, 104, 162, "lavender", { shape: "rectangle", interactive: false, layer: 0 }),
        obj("bag", "PAPER BAG", 148, 286, 182, 123, "sun", { interactive: false, shape: "rectangle" }),
        obj("charm", "", 73, 300, 20, 20, "violet", { interactive: false, shape: "star", physics: true, gravity: 1, layer: 4 }),
        obj("spill", "!", 470, 245, 45, 45, "coral", { interactive: false, visible: 0, shape: "ellipse", physics: true, gravity: 2, vx: 13 }),
        ...cargo.map(([id, label, fill, shape], n) =>
          obj(id, label, 215 + n * 185, 150, 100, 58, fill, { shape, layer: 3, group: "bag" })),
        obj("carry", "Carry", 300, 418, 158, 65, "sun", { visible: 0 }),
        obj("brace", "Brace!", 510, 418, 158, 65, "coral", { visible: 0 }),
      ],
      rules: [
        defineRule("reset", "enter", [set("packed", 0), set("trip", 0)]),
        ...cargo.flatMap(([id, label], n) => [
          defineRule("first_" + id, "tap", [set("first", n), mark("first", "Packed " + label.toLowerCase() + " first")], [test("packed", "eq", 0)], id),
          defineRule("pack_" + id, "tap", [
            move(id, "x", 98 + n * 50), move(id, "y", 275), move(id, "scale", 45), add("packed", 1),
          ], [{ kind: "inside", a: id, b: "bag", expected: false }], id),
        ]),
        defineRule("ready", "tick", [move("carry", "visible", 1), caption("note", "All packed. Take it to the door."), set("trip", 1)], [test("packed", "eq", 3), test("trip", "eq", 0)]),
        defineRule("carry", "tap", [set("trip", 2), move("carry", "visible", 0), mark("carry", "Took the whole bag")], [test("trip", "eq", 1)], "carry"),
        defineRule("roll", "tick", [{ kind: "set", target: property("bag", "x"), value: expr(property("bag", "x"), "add", literal(speed)) }],
          [test("trip", "gte", 2), test("trip", "lte", 4), test("trip", "ne", 3)]),
        defineRule("wobble", "tick", [{ kind: "set", target: property("bag", "x"), value: expr(property("bag", "x"), "add", literal(4)) }], [test("trip", "eq", 3)]),
        defineRule("bump", "tick", [set("trip", 3), move("bag", "rotation", 26), move("bag", "scale", 88), move("brace", "visible", 1), caption("note", "WOBBLE! Brace the bag.")], [test("trip", "eq", 2), at("bag", bump)]),
        defineRule("brace", "tap", [set("trip", 4), move("bag", "rotation", 0), move("bag", "scale", 100), move("brace", "visible", 0), ink("bag", "mint"), caption("note", "Nice save."), mark("brace", "Caught the wobble")], [test("trip", "eq", 3)], "brace"),
        defineRule("spill", "tick", [set("trip", 5), move("spill", "visible", 1), move("brace", "visible", 0), ink("bag", "coral"), caption("note", "The bag staged a walkout."), mark("spill", "Missed the wobble")], [test("trip", "eq", 3), at("bag", spill)]),
        defineRule("spill_end", "tick", [set("trip", 6)], [test("trip", "eq", 5)]),
        defineRule("lose", "tick", [finish(false)], [test("trip", "eq", 6)], undefined, 14),
        defineRule("finish", "tick", [mark("door", "Reached the door"), sceneChange(level, variable("first"))], [test("trip", "eq", 4), at("bag", 675)]),
      ],
    };
  });
  return game;
}

export function theMuseumHatesLabels() {
  const game = project("The Museum Hates Labels", "Match mischievous exhibits to the right labels. Wrong labels make the exhibit give away a clue.", ["choice", "fixed", "tries", "first"]);
  const exhibits = [
    { name: "Cup with a secret", clue: "It giggles when you try to drink from it.", shape: "ellipse", label: "Cup?", choices: ["Tea cup", "Laugh trap", "Plant pot"], correct: 1, hint: "Something inside it is laughing." },
    { name: "Shoe on strike", clue: "This shoe refuses to be worn but loves sending letters.", shape: "rectangle", label: "Shoe?", choices: ["Mailbox", "Slipper", "Bookend"], correct: 0, hint: "Look for a slot that fits an envelope." },
    { name: "The cloud that won't float", clue: "Every time someone sighs, this cloud gets heavier.", shape: "ellipse", label: "Cloud?", choices: ["Pillow", "Weather map", "Sigh collector"], correct: 2, hint: "It keeps every sigh it hears." },
  ] as const;
  game.scenes = exhibits.map(({ name, clue, shape, label, choices, correct, hint }, index) => {
    const level = index + 1, scene = newScene("level" + level);
    return {
      ...scene, name, level, instructions: "Pick a label, then tap the exhibit to attach it. Watch how it reacts.",
      objects: [
        text("sign", name, 400, 55),
        text("clue", clue, 400, 110),
        obj("plinth", "", 400, 290, 230, 42, "lilac", { shape: "rectangle", interactive: false, layer: 0 }),
        obj("exhibit", label, 400, 214, 218, 100, "sun", { shape, name: "Exhibit" }),
        text("note", "The museum has opinions.", 400, 330),
        ...choices.map((choice, n) => obj("label" + n, choice, 150 + n * 250, 389, 202, 59, "cream")),
        obj("next", level === 3 ? "Close the museum" : "Next exhibit", 400, 463, 235, 54, "mint", { visible: 0 }),
      ],
      rules: [
        defineRule("reset", "enter", [set("choice", -1), set("fixed", 0), set("tries", 0)]),
        ...choices.flatMap((choice, n) => [
          defineRule("choose" + n, "tap", [set("choice", n), caption("note", "Try " + choice + " on the exhibit.")], [test("fixed", "eq", 0)], "label" + n),
          defineRule("first" + n, "tap", [set("first", n), mark("theory", "First tried " + choice)], [test("tries", "eq", 0), test("choice", "eq", n)], "exhibit"),
        ]),
        defineRule("wrong", "tap", [add("tries", 1), caption("note", hint), move("exhibit", "rotation", -10), ink("exhibit", "coral")], [test("fixed", "eq", 0), test("choice", "gte", 0), test("choice", "ne", correct)], "exhibit"),
        defineRule("right", "tap", [set("fixed", 1), caption("exhibit", choices[correct]), caption("note", "Finally, someone gets me."), move("exhibit", "rotation", 0), ink("exhibit", "mint"), move("next", "visible", 1), mark("solved", "Restored the label")], [test("fixed", "eq", 0), test("choice", "eq", correct)], "exhibit"),
        defineRule("next", "tap", [sceneChange(level, variable("first"))], [test("fixed", "eq", 1)], "next"),
      ],
    };
  });
  return game;
}

export function dontWakeTheHouse() {
  const game = project("Don’t Wake the House", "This paper house listens. Distract the rooms and slip through each door while it’s quiet.", ["armed", "quiet", "remember"]);
  const rooms = [
    { name: "The sleepy hall", clues: "The hall likes the low sound.", props: ["Bell", "Rug"], correct: 1, delay: 8 },
    { name: "The nosy kitchen", clues: "The kitchen listens for hot water.", props: ["Kettle", "Drawer"], correct: 0, delay: 11 },
    { name: "The echo room", clues: "The room wants the sound that calmed the kitchen.", props: ["Drawer", "Kettle"], correct: 1, delay: 14 },
  ];
  game.scenes = rooms.map(({ name, clues, props, correct, delay }, index) => {
    const level = index + 1, scene = newScene("level" + level);
    const accepts = (n: number) => level === 3 ? test("remember", n === 1 ? "eq" : "ne", 0) : test("armed", n === correct ? "eq" : "ne", 0);
    return {
      ...scene, name, level, instructions: "Use one sound to distract the room. Tap the door when it says quiet.",
      objects: [
        text("sign", name, 400, 50), text("clue", clues, 400, 100),
        obj("house", "zzz", 400, 196, 110, 68, "lilac", { interactive: false, shape: "ellipse" }),
        obj("door", "Wait", 400, 325, 170, 90, "lavender", { name: "Door" }),
        text("note", "The house is listening…", 400, 430),
        ...props.map((name, n) => obj("sound" + n, name, 170 + n * 460, 270, 165, 76, n ? "mint" : "sun")),
      ],
      rules: [
        defineRule("reset", "enter", [set("armed", 0), set("quiet", 0)]),
        ...props.flatMap((source, n) => {
          const correctChoice = [test("armed", "eq", 0), accepts(n)];
          const wrongChoice = level === 3
            ? [test("armed", "eq", 0), accepts(1 - n)]
            : n !== correct ? [test("armed", "eq", 0)] : null;
          const target = "sound" + n;
          return [
            defineRule("first" + n, "tap", [mark("first", "Tried " + source.toLowerCase() + " first")], [], target),
            ...(wrongChoice ? [defineRule("wrong" + n, "tap", [caption("note", "The house heard that. Try the other sound."), ink("house", "coral")], wrongChoice, target)] : []),
            defineRule("open" + n, "tap", [set("quiet", 1), caption("door", "Quiet. Go!"), ink("door", "mint"), caption("house", "…"), caption("note", "Quiet now. Tap the door.")], correctChoice, target, delay),
            defineRule("close" + n, "tap", [set("armed", 0), set("quiet", 0), caption("door", "Wait"), ink("door", "lavender"), caption("note", "It’s listening again. Try that sound once more.")], correctChoice, target, delay + 55),
            defineRule("arm" + n, "tap", [set("armed", 1), caption("note", "Wait for the door to turn mint…"), ink("house", "sun"),
              ...(level === 2 ? [set("remember", n)] : [])], correctChoice, target),
          ];
        }),
        defineRule("early", "tap", [caption("note", "The door creaked. Wait for quiet."), mark("creak", "Tried the door early")], [test("quiet", "eq", 0)], "door"),
        defineRule("exit", "tap", [mark("quiet", "Slipped out during quiet"), sceneChange(level)], [test("quiet", "eq", 1)], "door"),
      ],
    };
  });
  return game;
}

export const workshopCollection = [
  { id: "b6e6db44-a9b2-4af7-821a-2333ec830001", create: oneTripOnly },
  { id: "b6e6db44-a9b2-4af7-821a-2333ec830002", create: theMuseumHatesLabels },
  { id: "b6e6db44-a9b2-4af7-821a-2333ec830003", create: dontWakeTheHouse },
] as const;

type TargetPicker = (sceneIndex: number, tick: number, frame: ReturnType<GameRuntime["frame"]>) => string | undefined;
const routes: TargetPicker[] = [
  (_, tick, frame) => ({ 2: "pear", 4: "tin", 6: "plant", 10: "carry" })[tick] ??
    (frame.objects.find((item) => item.id === "brace")?.visible ? "brace" : undefined),
  (level, tick) => ({ 2: "label" + [1, 0, 2][level], 5: "exhibit", 8: "next" })[tick],
  (level, tick, frame) => tick === 2 ? "sound" + [1, 0, 1][level] :
    frame.variables.quiet === 1 ? "door" : undefined,
];

export function workshopProofs(project: EngineProject, index: number): EngineProof[] {
  const route = routes[index];
  if (!route) throw Error("Unknown Workshop playtest route.");
  return [0, 1].map((role) => {
    const run = new GameRuntime(project, role);
    const inputs: EngineInput[] = [];
    for (let tick = 1; tick <= project.maxTicks; tick++) {
      const now = run.frame();
      const target = route(project.scenes.findIndex((s) => s.id === now.scene), now.sceneTick + 1, now);
      const item = now.objects.find((object) => object.id === target && object.visible);
      const input = item ? { kind: "tap" as const, tick, x: item.x, y: item.y } : null;
      if (input) inputs.push(input);
      const frame = run.step(input ? [input] : []);
      if (frame.result?.win) return { role, ticks: tick, inputs };
      if (frame.result) break;
    }
    throw Error(`${project.name} has no winning route for player ${role + 1}.`);
  });
}
