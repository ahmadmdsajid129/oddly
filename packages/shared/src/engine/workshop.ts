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
export const WORKSHOP_LEVELS = 5;
const sceneChange = (level: number, outcome = literal(0)): EngineAction =>
  level === WORKSHOP_LEVELS ? finish(true, outcome) : { kind: "scene", scene: "level" + (level + 1) };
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
    { name: "The double dip", bump: 315, spill: 430, speed: 10 },
    { name: "The bag cries wolf", bump: 320, spill: 425, speed: 12 },
  ];
  game.scenes = routes.map(({ name, bump, spill, speed }, index) => {
    const level = index + 1, scene = newScene("level" + level);
    const secondBump = level === 5 ? 540 : 515;
    const wobble = (state: number, note: string): EngineAction[] => [
      set("trip", state), move("bag", "rotation", 26), move("bag", "scale", 88),
      move("brace", "visible", 1), caption("note", note),
    ];
    const save = (state: number, note: string, key: string): EngineAction[] => [
      set("trip", state), move("bag", "rotation", 0), move("bag", "scale", 100),
      move("brace", "visible", 0), ink("bag", "mint"), caption("note", note), mark(key, "Caught the wobble"),
    ];
    const spillBag: EngineAction[] = [set("trip", 5), move("spill", "visible", 1), move("brace", "visible", 0),
      ink("bag", "coral"), caption("note", "The bag staged a walkout."), mark("spill", "Missed the wobble")];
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
        ...[2, 3, 4, 7, 8, 9].map((state) => defineRule("roll" + state, "tick", [{ kind: "set", target: property("bag", "x"), value: expr(property("bag", "x"), "add", literal(state === 3 || state === 8 ? 4 : speed)) }], [test("trip", "eq", state)])),
        defineRule("bump", "tick", wobble(3, "WOBBLE! Brace the bag."), [test("trip", "eq", 2), at("bag", bump)]),
        defineRule("brace", "tap", save(level >= 4 ? 7 : 4, level >= 4 ? "Saved. Keep watching the bag." : "Nice save.", "brace"), [test("trip", "eq", 3)], "brace"),
        defineRule("spill", "tick", spillBag, [test("trip", "eq", 3), at("bag", spill)]),
        ...(level === 5 ? [
          defineRule("bluff", "tick", [set("trip", 9), move("brace", "visible", 1), caption("note", "The handle rattles. The bag is still upright."), ink("bag", "sun")], [test("trip", "eq", 7), at("bag", 415)]),
          defineRule("flinch", "tap", [set("trip", 5), move("spill", "visible", 1), move("brace", "visible", 0), ink("bag", "coral"), caption("note", "You squeezed an upright bag. Wait for the tilt."), mark("flinch", "Fell for the handle rattle")], [test("trip", "eq", 9)], "brace"),
        ] : []),
        ...(level >= 4 ? [
          defineRule("again", "tick", wobble(8, "The bag really tilted. Brace now!"), [test("trip", "eq", level === 5 ? 9 : 7), at("bag", secondBump)]),
          defineRule("brace_again", "tap", save(4, "Two saves. Now for the door.", "second_save"), [test("trip", "eq", 8)], "brace"),
          defineRule("spill_again", "tick", spillBag, [test("trip", "eq", 8), at("bag", secondBump + (level === 5 ? 76 : 92))]),
        ] : []),
        defineRule("spill_end", "tick", [set("trip", 6)], [test("trip", "eq", 5)]),
        defineRule("lose", "tick", [finish(false)], [test("trip", "eq", 6)], undefined, 14),
        defineRule("finish", "tick", [mark("door", "Reached the door"), sceneChange(level, variable("first"))], [test("trip", "eq", 4), at("bag", 675)]),
      ],
    };
  });
  return game;
}

export function theMuseumHatesLabels() {
  const game = project("The Museum Hates Labels", "Match mischievous exhibits to the right labels. Wrong labels make the exhibit give away a clue.", ["choice", "fixed", "tries", "first", "reverse"]);
  const exhibits = [
    { name: "Cup with a secret", clue: "It giggles when you try to drink from it.", shape: "ellipse", label: "Cup?", choices: ["Tea cup", "Laugh trap", "Plant pot"], correct: 1, hint: "Something inside it is laughing." },
    { name: "Shoe on strike", clue: "This shoe refuses to be worn but loves sending letters.", shape: "rectangle", label: "Shoe?", choices: ["Mailbox", "Slipper", "Bookend"], correct: 0, hint: "Look for a slot that fits an envelope." },
    { name: "The cloud that won't float", clue: "Every time someone sighs, this cloud gets heavier.", shape: "ellipse", label: "Cloud?", choices: ["Pillow", "Weather map", "Sigh collector"], correct: 2, hint: "It keeps every sigh it hears." },
    { name: "The exhibit with an inside job", clue: "At first it counts the footsteps of visitors.", shape: "rectangle", label: "Box?", choices: ["Footstep counter", "Echo cage", "Lost-and-found"], correct: 0, hint: "The box makes one mark for every shoe that passes." },
    { name: "The label that labels you", clue: "It remembers what you thought this wing would hold.", shape: "ellipse", label: "Frame?", choices: ["Expectation mirror", "Portrait of a guess", "Exit sign"], correct: 0, hint: "The glass reflects a thought before it reflects your face." },
  ] as const;
  game.scenes = exhibits.map(({ name, clue, shape, label, choices, correct, hint }, index) => {
    const level = index + 1, scene = newScene("level" + level);
    const reply = level === 4 ? "A tiny creature jumps out and sings your footsteps back. Label the creature." : "The frame turns around. You're the exhibit now. Label what you just made.";
    const revealHint = level === 4 ? "It repeats sounds. It doesn't return the objects that made them." : "The frame has captured your guess. Nobody has left yet.";
    return {
      ...scene, name, level, instructions: "Pick a label, then tap the exhibit to attach it. Watch how it reacts.",
      objects: [
        text("sign", name, 400, 55),
        text("clue", clue, 400, 110),
        obj("plinth", "", 400, 290, 230, 42, "lilac", { shape: "rectangle", interactive: false, layer: 0 }),
        obj("exhibit", label, 400, 214, 218, 100, "sun", { shape, name: "Exhibit" }),
        text("note", "The museum has opinions.", 400, 330),
        ...choices.map((choice, n) => obj("label" + n, choice, 150 + n * 250, 389, 202, 59, "cream")),
        obj("next", level === WORKSHOP_LEVELS ? "Close the museum" : "Next exhibit", 400, 463, 235, 54, "mint", { visible: 0 }),
      ],
      rules: [
        defineRule("reset", "enter", [set("choice", -1), set("fixed", 0), set("tries", 0), set("reverse", 0)]),
        ...choices.flatMap((choice, n) => [
          defineRule("choose" + n, "tap", [set("choice", n), caption("note", "Try " + choice + " on the exhibit.")], [test("fixed", "eq", 0)], "label" + n),
          defineRule("first" + n, "tap", [set("first", n), mark("theory", "First tried " + choice)], [test("tries", "eq", 0), test("choice", "eq", n)], "exhibit"),
        ]),
        defineRule("wrong", "tap", [add("tries", 1), caption("note", hint), move("exhibit", "rotation", -10), ink("exhibit", "coral")], [test("fixed", "eq", 0), test("reverse", "eq", 0), test("choice", "gte", 0), test("choice", "ne", correct)], "exhibit"),
        ...(level >= 4 ? [
          defineRule("second_wrong", "tap", [add("tries", 1), caption("note", revealHint), ink("exhibit", "coral")], [test("fixed", "eq", 0), test("reverse", "eq", 1), test("choice", "gte", 0), test("choice", "ne", 1)], "exhibit"),
          defineRule("turn_art", "tap", [caption("exhibit", level === 4 ? "I heard that!" : "YOU?"), caption("clue", "The first label changed the exhibit."), move("exhibit", "rotation", 10), ink("exhibit", "violet"), move("label0", "x", 650), move("label2", "x", 150)], [test("reverse", "eq", 0), test("choice", "eq", correct)], "exhibit"),
          defineRule("turn", "tap", [set("reverse", 1), set("choice", -1), add("tries", 1), caption("note", reply), mark("turn", "Made the exhibit turn")], [test("reverse", "eq", 0), test("choice", "eq", correct)], "exhibit"),
        ] : []),
        defineRule("right", "tap", [set("fixed", 1), caption("exhibit", choices[level >= 4 ? 1 : correct]), caption("note", "Finally, someone gets me."), move("exhibit", "rotation", 0), ink("exhibit", "mint"), move("next", "visible", 1), mark("solved", "Restored the label")], [test("fixed", "eq", 0), test("reverse", "eq", level >= 4 ? 1 : 0), test("choice", "eq", level >= 4 ? 1 : correct)], "exhibit"),
        defineRule("next", "tap", [sceneChange(level, variable("first"))], [test("fixed", "eq", 1)], "next"),
      ],
    };
  });
  return game;
}

export function dontWakeTheHouse() {
  const game = project("Don’t Wake the House", "Help a little paper ghost sneak through five rooms before the house opens its eyes.", ["armed", "quiet", "remember", "walk", "noise", "patience", "sweep", "sweep_time"]);
  game.variables = game.variables.map((entry) => entry.id === "patience" ? { ...entry, initial: 3 } : entry);
  game.difficulty = { selected: "standard", presets: [
    { id: "steady", name: "Tiptoe", delayPercent: 135, variables: { patience: 4 } },
    { id: "standard", name: "Sneak", delayPercent: 100, variables: {} },
    { id: "sharp", name: "Midnight", delayPercent: 75, variables: { patience: 2 } },
  ] };
  const rooms = [
    { style: "hall", name: "The sleepy hall", clue: "The rug muffles footsteps. Tap it, then the green door.", props: ["Bell", "Rug"], art: ["bell", "rug"], correct: 1, delay: 8 },
    { style: "kitchen", name: "The nosy kitchen", clue: "The kettle's whisper hides your steps. Pick the door or the pantry hatch.", props: ["Kettle", "Drawer"], art: ["kettle", "drawer"], correct: 0, delay: 11 },
    { style: "landing", name: "The echo landing", clue: "The landing remembers the sound that calmed the kitchen.", props: ["Drawer", "Kettle"], art: ["drawer", "kettle"], correct: 1, delay: 14 },
    { style: "attic", name: "The lying attic", clue: "The house can fake a green light. Watch the latch open for real.", props: ["Rain stick", "Chimes"], art: ["rain", "chimes"], correct: 0, delay: 35 },
    { style: "bedroom", name: "The last door", clue: "Let the clock chime, then catch its echo with the curtain.", props: ["Clock", "Curtain"], art: ["clock", "curtain"], correct: 1, delay: 10 },
    { style: "pantry", name: "The pantry shortcut", clue: "The dangling chimes can cover your footsteps between the shelves.", props: ["Drawer", "Chimes"], art: ["drawer", "chimes"], correct: 1, delay: 12 },
  ] as const;
  const walkRule = defineRule("walk", "tick",
    [{ kind: "set", target: property("ghost", "x"), value: expr(property("ghost", "x"), "add", literal(26)) }],
    [test("walk", "gt", 0), test("quiet", "eq", 1), test("sweep", "ne", 1), test("sweep", "ne", 2)]);
  game.mechanics = [{ id: "sneak", name: "Cross while quiet", rules: [walkRule] }];
  game.scenes = rooms.map(({ style, name, clue, props, art, correct, delay }, index) => {
    const level = index === 5 ? 3 : index + 1;
    const patrol = style === "attic" || style === "bedroom";
    const scene = newScene(style === "pantry" ? "pantry" : "level" + level);
    const instructions = level === 1 ? "Get the ghost through the hall. Tap the rug, then the open door." : "Use the room’s clue, then sneak through when the latch opens.";
    return {
      ...scene, name, level, scenery: style, checkpoint: true, instructions,
      objects: [
        text("sign", name, 400, 76),
        { ...text("clue", clue, 400, 119), announce: true },
        obj("house", "", 568, 184, 110, 72, "paper", { prop: "watcher", interactive: false }),
        obj("door", "Locked", 674, 286, 125, 190, "lavender", { name: "Door", prop: "door" }),
        ...(style === "kitchen" ? [obj("hatch", "Pantry", 545, 324, 85, 106, "lavender", { name: "Pantry hatch", prop: "hatch" })] : []),
        ...(patrol ? [obj("hide", "Hide!", 395, 394, 110, 65, "coral", { name: "Hide", prop: "rug", visible: 0, layer: 6 })] : []),
        obj("ghost", "", 111, 352, 70, 75, "paper", { prop: "runner", interactive: false, layer: 5 }),
        text("note", level === 1 ? "Try the rug. The bell will make noise." : "The eye is shut. Find the sound that will keep it that way.", 400, 464),
        ...props.map((label, n) => obj("sound" + n, label, 268 + n * 158, 323, 99, 78, "sun", { prop: art[n] })),
      ],
      rules: [
        defineRule("reset", "enter", [set("armed", 0), set("quiet", 0), set("walk", 0), set("noise", 0), set("sweep", 0), set("sweep_time", 0)]),
        ...(style === "bedroom" ? [
          defineRule("clock", "tap", [set("armed", 2), { kind: "sound", sound: "tap" }, caption("note", "Now pull the curtain to swallow the echo."), mark("chime", "Let the clock chime")], [test("armed", "eq", 0)], "sound0"),
          defineRule("early_curtain", "tap", [caption("note", "There's no echo yet. Start with the clock.")], [test("armed", "eq", 0)], "sound1"),
        ] : []),
        ...props.flatMap((source, n) => {
          const correctCondition = style === "landing" ? test("remember", n === 1 ? "eq" : "ne", 0) : test("armed", n === correct ? "eq" : "ne", style === "bedroom" ? 2 : 0);
          const ready = [test("armed", "eq", style === "bedroom" ? 2 : 0), correctCondition];
          const target = "sound" + n;
          const wrong = style === "landing" ? [test("armed", "eq", 0), test("remember", n === 1 ? "ne" : "eq", 0)]
            : n !== correct && style !== "bedroom" ? [test("armed", "eq", 0)] : null;
          const reaction = [
            defineRule("first" + n, "tap", [mark("first", "Tried " + source.toLowerCase() + " first")], [], target),
            ...(wrong ? [defineRule("wrong" + n, "tap", [add("noise", 1), ink("house", "coral"), caption("note", "The eye opened! Try the other prop."), { kind: "sound", sound: "pop" }], wrong, target)] : []),
          ];
          if (n !== correct) return reaction;
          return [...reaction,
            ...(style === "attic" && n === correct ? [defineRule("recording", "tap", [caption("door", "Quiet?"), ink("door", "sun"), caption("note", "It's a fake signal. The latch is still closed.")], ready, target, 8)] : []),
            defineRule("open" + n, "tap", [set("quiet", 1), caption("door", "Sneak out"), ink("door", "mint"), ink("house", "paper"), caption("note", "Quiet now. Tap the door."),
              ...(style === "kitchen" ? [ink("hatch", "mint")] as EngineAction[] : [])], ready, target, delay),
            defineRule("close" + n, "tap", [set("armed", style === "bedroom" ? 2 : 0), set("quiet", 0), caption("door", "Locked"), ink("door", "lavender"), ink("house", "coral"),
              caption("note", "The eye is open again. Try the quiet prop once more."), ...(style === "kitchen" ? [ink("hatch", "lavender")] as EngineAction[] : [])], ready, target, Math.min(100, delay + (level === 1 ? 90 : patrol ? 78 : 62))),
            defineRule("arm" + n, "tap", [set("armed", 1), caption("note", "Stay still. Watch the latch…"), ink("house", "paper"), { kind: "sound", sound: "tap" },
              ...(style === "kitchen" ? [set("remember", n)] : [])], ready, target),
          ];
        }),
        defineRule("early", "tap", [add("noise", 1), ink("house", "coral"), caption("note", "The latch rattled. Use a prop before you touch the door."), mark("creak", "Rattled the locked latch")], [test("quiet", "eq", 0)], "door"),
        defineRule("sneak", "tap", [set("walk", 1), caption("note", "Shhh… you're crossing the room.")], [test("quiet", "eq", 1), test("walk", "eq", 0)], "door"),
        ...(style === "kitchen" ? [defineRule("shortcut", "tap", [set("walk", 2), caption("note", "Sneaking through the pantry hatch…")], [test("quiet", "eq", 1), test("walk", "eq", 0)], "hatch"),
          defineRule("into_pantry", "tick", [mark("route", "Took the pantry hatch"), { kind: "scene", scene: "pantry" }], [test("walk", "eq", 2), at("ghost", 544)])] : []),
        ...(patrol ? [
          defineRule("sweep", "tick", [set("sweep", 1), move("hide", "visible", 1), ink("house", "coral"), caption("note", "The eye is scanning. Tap Hide!")], [test("walk", "eq", 1), test("quiet", "eq", 1), test("sweep", "eq", 0), at("ghost", 345)]),
          defineRule("sweep_time", "tick", [add("sweep_time", 1)], [test("sweep", "eq", 1)]),
          defineRule("spotted", "tick", [set("walk", -1), set("sweep", 3), caption("note", "Spotted! Back to this room’s checkpoint.")], [test("sweep", "eq", 1), test("sweep_time", "gte", 29)]),
          defineRule("emerge", "tap", [set("sweep", 3), ink("house", "paper"), move("ghost", "visible", 1), caption("note", "The eye looked away. Keep sneaking.")], [test("sweep", "eq", 1)], "hide", 8),
          defineRule("hide", "tap", [set("sweep", 2), move("hide", "visible", 0), move("ghost", "visible", 0), caption("note", "Under the rug… hold still.")], [test("sweep", "eq", 1)], "hide"),
        ] : []),
        defineRule("caught", "tick", [set("walk", -1), ink("house", "coral"), caption("note", "Caught! Back to this room’s checkpoint.")], [test("walk", "gt", 0), test("quiet", "eq", 0)]),
        defineRule("reset_walk", "tick", [{ kind: "retry" }], [test("walk", "eq", -1)], undefined, 12),
        defineRule("too_loud", "tick", [set("walk", -1), caption("note", "Too much noise! Back to the checkpoint.")], [test("walk", "gte", 0), { kind: "compare", left: variable("noise"), op: "gte", right: variable("patience") }]),
        walkRule,
        defineRule("exit", "tick", [mark("quiet", "Snuck through the open door"), sceneChange(level)], [test("walk", "eq", 1), at("ghost", 670)]),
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
    ([3, 8].includes(frame.variables.trip ?? 0) ? "brace" : undefined),
  (level, tick) => {
    const steps: Partial<Record<number, string>> = level >= 3
      ? { 2: "label0", 5: "exhibit", 8: "label1", 11: "exhibit", 14: "next" }
      : { 2: "label" + [1, 0, 2][level], 5: "exhibit", 8: "next" };
    return steps[tick];
  },
  (level, tick, frame) => frame.variables.sweep === 1 ? "hide" : tick === 2 ? "sound" + [1, 0, 1, 0, 0, 1][level] :
    level === 4 && tick === 4 ? "sound1" : frame.variables.quiet === 1 && frame.variables.walk === 0 ? "door" : undefined,
];

export function workshopProofs(project: EngineProject, index: number): EngineProof[] {
  const route = routes[index];
  if (!route) throw Error("Unknown Workshop playtest route.");
  return [0, 1].map((role) => {
    const run = new GameRuntime(project, role);
    const inputs: EngineInput[] = [];
    for (let tick = 1; tick <= project.maxTicks; tick++) {
      const now = run.frame();
      let target = route(project.scenes.findIndex((s) => s.id === now.scene), now.sceneTick + 1, now);
      if (index === 2 && role === 1 && now.scene === "level2" && target === "door") target = "hatch";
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
