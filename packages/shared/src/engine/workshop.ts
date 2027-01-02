import {
  expr, literal, newObject, newProject, newRule, newScene, property, variable,
  type EngineAction, type EngineCondition, type EngineEvent, type EngineInput,
  type EngineObject, type EngineProject, type EngineProof, type EngineRule, type InkPoint,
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
  const game = project("One Trip Only", "Get all three groceries home in one bag. Watch the floor, steady the load, and leave nothing behind.", ["packed", "trip", "first", "gust", "gust_ticks"]);
  const cargo = [
    ["pear", "Pear", "mint"], ["tin", "Tin", "lilac"], ["plant", "Plant", "coral"],
  ] as const;
  const routes = [
    { scenery: "market", name: "Closing time", bump: 392, spill: 552, speed: 9, clue: "Pack the pear, tin and plant, then carry the bag across the market." },
    { scenery: "stairs", name: "Ground floor, please", bump: 388, spill: 530, speed: 10, clue: "The stairs shake everything. Put the heavy tin on the bottom first." },
    { scenery: "breezeway", name: "The windy shortcut", bump: 399, spill: 526, speed: 10, clue: "Cross the passage before the draft gets under the paper bag." },
    { scenery: "lift", name: "Wrong floor", bump: 311, spill: 443, speed: 11, clue: "An elevator ride should be easy. Keep an eye on the handle." },
    { scenery: "stoop", name: "The bag cries wolf", bump: 321, spill: 448, speed: 11, clue: "You're home. A rattle and a real tilt can look alike at first." },
  ] as const;
  game.scenes = routes.map(({ scenery, name, bump, spill, speed, clue }, index) => {
    const level = index + 1, scene = newScene("level" + level);
    const secondBump = level === 5 ? 546 : 491;
    const secondControl = level === 4 ? "switch_grip" : "brace";
    const wobble = (state: number, note: string, control = "brace"): EngineAction[] => [
      set("trip", state), move("bag", "rotation", 22), move(control, "visible", 1), caption("note", note),
      { kind: "sound", sound: "tap" },
    ];
    const save = (state: number, note: string, key: string, control = "brace"): EngineAction[] => [
      set("trip", state), move("bag", "rotation", 0), move(control, "visible", 0),
      ink("bag", "mint"), caption("note", note), mark(key, "Caught the wobble"),
    ];
    const spillBag: EngineAction[] = [
      set("trip", 5), move("brace", "visible", 0), move("switch_grip", "visible", 0),
      move("shutter", "visible", 0), ink("bag", "coral"),
      caption("note", "Groceries everywhere! Back to the counter."), mark("spill", "Missed the wobble"),
    ];
    const startAtBag = (id: string, dx: number): EngineAction => ({
      kind: "set", target: property(id, "x"), value: expr(property("bag", "x"), "add", literal(dx)),
    });
    return {
      ...scene, name, level, scenery, checkpoint: true,
      instructions: level === 1 ? "Get every grocery to the exit. Tap the items to pack them, then watch for a tilt." : "Carry every grocery to the exit. React to what the room does.",
      springs: [{ body: "charm", anchor: "bag", length: 86, strength: 11, damping: 20 }],
      objects: [
        text("sign", name, 400, 36), text("clue", clue, 400, 83),
        text("note", level === 2 ? "Tin first, then the other two." : "Tap the three groceries to put them in the bag.", 400, 467),
        obj("door", "Exit", 718, 286, 93, 172, "mint", { prop: "door", interactive: false, layer: 0 }),
        obj("courier", "", 77, 308, 88, 118, "paper", { prop: "courier", interactive: false, group: "bag", layer: 1 }),
        obj("bag", "", 151, 309, 138, 122, "sun", { prop: "bag", interactive: false, layer: 2 }),
        obj("charm", "", 79, 311, 19, 19, "violet", { interactive: false, shape: "star", physics: true, gravity: 1, layer: 4 }),
        ...cargo.map(([id, label, fill], n) => obj(id, label, 212 + n * 184, 190, 82, 73, fill, { prop: id, layer: 3, group: "bag" })),
        ...cargo.map(([id, , fill], n) => obj("spill_" + id, "", 350, 267, 42, 42, fill,
          { prop: id, visible: 0, interactive: false, physics: true, gravity: 3, vx: (n - 1) * 11 + 6, vy: -10 - n * 5, layer: 5 })),
        obj("carry", "Carry", 300, 414, 152, 56, "sun", { visible: 0 }),
        obj("brace", "Brace!", 528, 414, 152, 56, "coral", { visible: 0 }),
        obj("switch_grip", "Switch grip", 528, 414, 152, 56, "mint", { visible: 0 }),
        obj("shutter", "Shut window", 486, 259, 118, 105, "lavender", { prop: "window", visible: 0, layer: 5 }),
      ],
      rules: [
        defineRule("reset", "enter", [set("packed", 0), set("trip", 0), set("gust", 0), set("gust_ticks", 0)]),
        ...cargo.flatMap(([id, label], n) => {
          const empty = test("packed", "eq", 0);
          const ordered = level === 2 && id !== "tin" ? [test("packed", "gt", 0)] : [];
          return [
            ...(ordered.length ? [defineRule("order_" + id, "tap", [caption("note", "The tin belongs on the bottom. Pack it first.")], [empty], id)] : [
              defineRule("first_" + id, "tap", [set("first", n), mark("first", "Packed " + label.toLowerCase() + " first")], [empty], id),
            ]),
            defineRule("pack_" + id, "tap", [
              move(id, "x", 110 + n * 41), move(id, "y", id === "tin" ? 314 : 282), move(id, "scale", 44),
              caption(id, ""), add("packed", 1),
            ], [...ordered, { kind: "inside", a: id, b: "bag", expected: false }], id),
          ];
        }),
        defineRule("ready", "tick", [move("carry", "visible", 1), caption("note", "Everything is packed. Pick up the bag."), set("trip", 1)], [test("packed", "eq", 3), test("trip", "eq", 0)]),
        defineRule("carry", "tap", [set("trip", 2), move("carry", "visible", 0), mark("carry", "Took the whole bag"), caption("note", "Watch the bag as you cross the floor.")], [test("trip", "eq", 1)], "carry"),
        ...[2, 3, 4, 7, 9, 8].map((state) => defineRule("roll" + state, "tick", [startAtBag("bag", state === 3 || state === 8 ? 3 : speed)], [test("trip", "eq", state)])),
        ...(level === 3 ? [
          defineRule("gust", "tick", [set("trip", 10), set("gust", 1), move("shutter", "visible", 1), move("bag", "rotation", -12), caption("note", "The window blew open! Shut it before you cross.")], [test("trip", "eq", 2), test("gust", "eq", 0), at("bag", 309)]),
          defineRule("gust_clock", "tick", [add("gust_ticks", 1)], [test("trip", "eq", 10)]),
          defineRule("gust_spill", "tick", spillBag, [test("trip", "eq", 10), test("gust_ticks", "gte", 70)]),
          defineRule("shut", "tap", [move("shutter", "visible", 0), move("bag", "rotation", 0), set("trip", 2), caption("note", "Draft stopped. Keep carrying."), mark("gust", "Shut the windy window")], [test("trip", "eq", 10)], "shutter"),
        ] : []),
        defineRule("bump", "tick", wobble(3, "The bag tilted! Brace now."), [test("trip", "eq", 2), at("bag", bump)]),
        defineRule("brace", "tap", save(level >= 4 ? 7 : 4, level >= 4 ? "First save. Keep watching the handle." : "Nice save. Head for the exit.", "brace"), [test("trip", "eq", 3)], "brace"),
        defineRule("spill", "tick", spillBag, [test("trip", "eq", 3), at("bag", spill)]),
        ...(level === 5 ? [
          defineRule("bluff", "tick", [set("trip", 9), move("brace", "visible", 1), caption("note", "The handle rattles. The bag is still upright."), ink("bag", "sun")], [test("trip", "eq", 7), at("bag", 412)]),
          defineRule("flinch", "tap", [set("trip", 5), caption("note", "False alarm! You squeezed the bag before it tilted."), mark("flinch", "Fell for the handle rattle")], [test("trip", "eq", 9)], "brace"),
        ] : []),
        ...(level >= 4 ? [
          defineRule("again", "tick", wobble(8, level === 4 ? "The elevator dropped! Switch grip." : "The bag really tilted. Brace now!", secondControl), [test("trip", "eq", level === 5 ? 9 : 7), at("bag", secondBump)]),
          defineRule("brace_again", "tap", save(4, "Two saves. Now for the exit.", "second_save", secondControl), [test("trip", "eq", 8)], secondControl),
          defineRule("spill_again", "tick", spillBag, [test("trip", "eq", 8), at("bag", secondBump + 101)]),
        ] : []),
        defineRule("spill_goods", "tick", cargo.flatMap(([id], n) => [move(id, "visible", 0), startAtBag("spill_" + id, (n - 1) * 32)]), [test("trip", "eq", 5)]),
        defineRule("spill_anim", "tick", [...cargo.map(([id]) => move("spill_" + id, "visible", 1)), move("brace", "visible", 0), ink("bag", "coral"), set("trip", 6), { kind: "sound", sound: "pop" }], [test("trip", "eq", 5)]),
        defineRule("retry_spill", "tick", [{ kind: "retry" }], [test("trip", "eq", 6)], undefined, 24),
        defineRule("finish", "tick", [mark("door", "Reached the exit with all three groceries"), sceneChange(level, variable("first"))], [test("trip", "eq", 4), at("bag", 692)]),
      ],
    };
  });
  return game;
}


export function theMuseumHatesLabels() {
  const game = project("The Museum Hates Labels", "You're the night curator. Test five exhibits and write labels the objects will actually accept.", ["choice", "fixed", "tries", "first", "reverse", "observed"]);
  const exhibits = [
    { scenery: "curios", name: "The cup that heckles", clue: "This cup has a secret. See what happens when the gallery bell rings.", art: "cup", tools: ["Ring bell", "Offer a note"], rightTool: 0,
      labels: ["Tea cup", "Laugh trap", "Plant pot"], correct: 1, reaction: "HA!", evidence: "The bell rings. A tiny laugh answers from inside the cup." },
    { scenery: "post", name: "Special delivery", clue: "A shoe with a slot in its sole. What could fit through it?", art: "shoe", tools: ["Ring bell", "Offer a letter"], rightTool: 1,
      labels: ["Mailbox", "Slipper", "Bookend"], correct: 0, reaction: "POSTED", evidence: "It gulps the letter and stamps it. It won't let anyone put a foot inside." },
    { scenery: "weather", name: "A cloud on the scale", clue: "Sigh at the cloud. Then weigh it and see what's changed.", art: "cloud", tools: ["Sigh", "Weigh it"], rightTool: 1,
      labels: ["Pillow", "Weather map", "Sigh collector"], correct: 2, reaction: "+1 SIGH", evidence: "The scale sank after your sigh. The cloud is keeping something it hears." },
    { scenery: "echo", name: "Something in the box", clue: "Try making a sound near the box. Listen for the thing it counts.", art: "musicbox", tools: ["Stomp twice", "Offer a letter"], rightTool: 0,
      labels: ["Footstep counter", "Echo cage", "Lost-and-found"], correct: 0, reaction: "II", evidence: "Two stomps, two notches. Something inside is counting your steps." },
    { scenery: "mirrors", name: "The mirror takes notes", clue: "This mirror has been watching every guess. Give it one of your own.", art: "mirror", tools: ["Look away", "Make a guess"], rightTool: 1,
      labels: ["Expectation mirror", "Portrait of a guess", "Exit sign"], correct: 0, reaction: "I SEE", evidence: "Your guess comes back as a drawing. Your reflection stays missing." },
  ] as const;
  game.scenes = exhibits.map(({ scenery, name, clue, art, tools, rightTool, labels, correct, reaction, evidence }, index) => {
    const level = index + 1, scene = newScene("level" + level);
    const reply = level === 4 ? "A creature jumps out and sings your footsteps back. Give the creature a label." : "The mirror turns around. You're the exhibit now. Label the drawing of your guess.";
    const after = level === 4 ? "The creature repeats what it hears. It isn't returning any lost property." : "The mirror framed your guess. Nobody has left the gallery.";
    return {
      ...scene, name, level, scenery, checkpoint: true,
      instructions: level === 1 ? "Test the cup. Pick a label, then tap the exhibit to stick it on." : "Run a test, read the reaction, then attach the label that fits.",
      objects: [
        text("sign", name, 400, 77), text("clue", clue, 400, 101),
        text("note", "Try one of the experiments on either side of the exhibit.", 400, 476),
        obj("exhibit", "", 400, 215, 157, 117, "sun", { name: "Exhibit", prop: art, layer: 3 }),
        obj("guest", "", 400, 213, 144, 123, "lilac", { prop: level === 4 ? "echo" : "courier", visible: 0, interactive: false, layer: 5 }),
        obj("reaction", reaction, 495, 168, 54, 42, "sun", { prop: "reaction", visible: 0, interactive: false, layer: 6 }),
        ...tools.map((tool, n) => obj("tool" + n, tool, 224 + n * 353, 262, 86, 58, "paper", { prop: tool === "Ring bell" ? "bell" : "plaque" })),
        ...labels.map((label, n) => obj("label" + n, label, 154 + n * 246, 396, 136, 62, "cream", { prop: "plaque", visible: 0 })),
        obj("next", level === WORKSHOP_LEVELS ? "Close the museum" : "Next exhibit", 400, 408, 224, 56, "mint", { visible: 0 }),
      ],
      rules: [
        defineRule("reset", "enter", [set("choice", -1), set("fixed", 0), set("tries", 0), set("reverse", 0), set("observed", 0)]),
        ...(level === 3 ? [
          defineRule("sigh", "tap", [set("observed", 1), move("exhibit", "scale", 112), caption("note", "It swelled when you sighed. Now weigh it."), { kind: "sound", sound: "tap" }], [test("observed", "eq", 0)], "tool0"),
          defineRule("weigh_first", "tap", [caption("note", "Nothing on the scale yet. Try sighing first.")], [test("observed", "eq", 0)], "tool1"),
        ] : [defineRule("other_test", "tap", [caption("note", "No reaction yet. Try the other experiment.")], [test("observed", "eq", 0)], "tool" + (1 - rightTool))]),
        defineRule("test", "tap", [
          set("observed", 2), move("exhibit", "rotation", level === 2 ? -18 : 9), move("reaction", "visible", 1),
          ...labels.map((_, n) => move("label" + n, "visible", 1)),
          caption("clue", evidence), caption("note", "Pick a label that explains what you just saw."),
        ], [test("observed", "eq", level === 3 ? 1 : 0)], "tool" + rightTool),
        ...labels.map((label, n) => defineRule("choose" + n, "tap", [
          set("choice", n),
          caption("note", "Tap the exhibit to attach “" + label + "”."),
        ], [test("observed", "eq", 2), test("fixed", "eq", 0)], "label" + n)),
        defineRule("first", "tap", [{ kind: "set", target: variable("first"), value: expr(variable("choice")) }, mark("theory", "Attached a first label")],
          [test("tries", "eq", 0), test("choice", "gte", 0), test("fixed", "eq", 0)], "exhibit"),
        defineRule("wrong", "tap", [add("tries", 1), caption("note", "It spat that label back. Check what the experiment showed."), move("exhibit", "rotation", -10), { kind: "sound", sound: "pop" }], [test("fixed", "eq", 0), test("reverse", "eq", 0), test("choice", "gte", 0), test("choice", "ne", correct)], "exhibit"),
        ...(level >= 4 ? [
          defineRule("second_wrong", "tap", [caption("note", after)], [test("fixed", "eq", 0), test("reverse", "eq", 1), test("choice", "gte", 0), test("choice", "ne", 1)], "exhibit"),
          defineRule("turn_art", "tap", [move("guest", "visible", 1), move("exhibit", "scale", 55), caption("reaction", level === 4 ? "ECHO!" : "YOU?"), move("label0", "x", 646), move("label2", "x", 154)], [test("reverse", "eq", 0), test("choice", "eq", correct)], "exhibit"),
          defineRule("turn", "tap", [set("reverse", 1), set("choice", -1), add("tries", 1), caption("clue", reply), caption("note", "A different exhibit needs a different label."), mark("turn", "The exhibit changed after the first label")], [test("reverse", "eq", 0), test("choice", "eq", correct)], "exhibit"),
        ] : []),
        defineRule("right", "tap", [set("fixed", 1), caption("reaction", "ACCEPTED"), ink("reaction", "mint"), caption("note", "It kept the label. This wing is done."), move("exhibit", "rotation", 0), move("next", "visible", 1), mark("solved", "The exhibit accepted its label")], [test("fixed", "eq", 0), test("reverse", "eq", level >= 4 ? 1 : 0), test("choice", "eq", level >= 4 ? 1 : correct)], "exhibit"),
        defineRule("close_tags", "tick", labels.map((_, n) => move("label" + n, "visible", 0)), [test("fixed", "eq", 1)]),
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


const cutoutRooms = [
  { scenery: "printshop", name: "First proof", goal: "Draw a small hook above the dashed line. Let it fall into the mint chute.", drift: 0, chute: 397, launch: [396], gates: [318, 476] },
  { scenery: "windtunnel", name: "Special delivery", goal: "The fan blows right. Release your shape to the left of the chute.", drift: 6, chute: 534, launch: [425], gates: [390, 560] },
  { scenery: "shredroom", name: "Rejected scraps", goal: "The fan pulls left. Aim for the mint corner and stay clear of the red teeth.", drift: -5, chute: 282, launch: [386], gates: [215, 415] },
  { scenery: "stampworks", name: "Double post", goal: "Two chutes, two pieces. Stamp both sides to ship your parcel.", drift: 0, chute: 558, launch: [233, 558], gates: [330, 474] },
  { scenery: "switchyard", name: "Return to sender", goal: "Deliver to the chute under the railway sign. Watch the sign after the first delivery.", drift: 4, chute: 546, launch: [206, 467], gates: [338, 428] },
] as const;

// A compact bent strip is one solution. Other strokes are simulated by the same runtime.
export function cutoutProofStroke(x: number): InkPoint[] {
  return [{ x: x - 22, y: 132 }, { x: x + 16, y: 146 }, { x: x + 8, y: 171 }, { x: x - 15, y: 155 }];
}

export const CUTOUT_ID = "b6e6db44-a9b2-4af7-821a-2333ec830004";

export function catchTheCutout(): EngineProject {
  const game = project("Catch the Cutout", "Draw a scrap and guide it through a paper factory that keeps changing the delivery rules.", ["stamp"]);
  game.partyRace = true;
  game.scenes = cutoutRooms.map(({ scenery, name, goal, drift, chute, gates }, index) => {
    const level = index + 1;
    const pair = level >= 4;
    const finishX = chute;
    const firstX = level === 4 ? 233 : 288;
    const overlap = (object: string): EngineCondition => ({ kind: "inkOverlap", object, expected: true });
    const bin = (id: string, x: number, label: string, fill: EngineObject["fill"]) =>
      obj(id, label, x, 425, level === 1 ? 130 : 83, 55, fill, { interactive: false, shape: "rectangle" });
    const plank = (id: string, x: number) =>
      obj(id, "", x, 267, 61, 29, "sun", { interactive: false, solid: true, shape: "rectangle" });
    const objects = [
      plank("left_gate", gates[0]), plank("right_gate", gates[1]),
      bin("delivery", finishX, level === 4 ? "Stamp 2" : level === 5 ? "Spare" : "Chute", level === 5 ? "paper" : "mint"),
      text("note", level === 5 ? "Platform 1 is accepting parcels." : "", 400, 475),
    ];
    const rules = [
      ...(pair ? [defineRule("stamp", "tick", [
        set("stamp", 1), caption("first_bin", "Sent"), ink("first_bin", "lilac"),
        ink("delivery", "mint"), caption("delivery", level === 5 ? "Platform 2" : "Stamp 2"),
        caption("note", level === 5 ? "Track switched! Send the next piece to Platform 2." : "First stamp sealed. Fill the other chute."),
        { kind: "sound", sound: "tap" },
      ], [test("stamp", "eq", 0), overlap("first_bin")])] : []),
      defineRule("deliver", "tick", [
        mark("level" + level, name), set("stamp", 0), { kind: "sound", sound: "chime" }, sceneChange(level),
      ], [test("stamp", "eq", pair ? 1 : 0), overlap("delivery")]),
    ];
    if (pair) objects.push(bin("first_bin", firstX, level === 4 ? "Stamp 1" : "Platform 1", "mint"));
    if (level === 3) {
      objects.push(obj("shredder", "Shredder", 525, 393, 190, 59, "coral", { interactive: false, shape: "rectangle" }));
      rules.unshift(
        defineRule("shred", "tick", [
          set("stamp", -1), caption("note", "Shredded! Draw farther left for the mint chute."),
          { kind: "sound", sound: "pop" },
        ], [test("stamp", "eq", 0), overlap("shredder")]),
        defineRule("clear_scraps", "tick", [add("stamp", -1)], [test("stamp", "lte", -1)]),
        defineRule("fresh_sheet", "tick", [{ kind: "retry" }], [test("stamp", "lte", -20)]),
      );
    }
    return {
      ...newScene("level" + level), name, level, scenery, instructions: goal, checkpoint: true,
      inkBoard: {
        strokes: pair ? 4 : 3, length: pair ? 550 : 370, thickness: 12, ceiling: 207,
        moving: { gravity: 3, spin: level === 1 ? 1 : 5, bounce: 30, drift },
      },
      objects, rules,
    };
  });
  return game;
}

export const workshopCollection = [
  { id: "b6e6db44-a9b2-4af7-821a-2333ec830001", create: oneTripOnly },
  { id: "b6e6db44-a9b2-4af7-821a-2333ec830002", create: theMuseumHatesLabels },
  { id: "b6e6db44-a9b2-4af7-821a-2333ec830003", create: dontWakeTheHouse },
  { id: CUTOUT_ID, create: catchTheCutout },
] as const;

type TargetPicker = (sceneIndex: number, tick: number, frame: ReturnType<GameRuntime["frame"]>) => string | undefined;
const routes: TargetPicker[] = [
  (level, tick, frame) => ({ 2: level === 1 ? "tin" : "pear", 4: level === 1 ? "pear" : "tin", 6: "plant", 10: "carry" })[tick] ??
    (frame.variables.trip === 10 ? "shutter" : frame.variables.trip === 8 && level === 3 ? "switch_grip" :
      [3, 8].includes(frame.variables.trip ?? 0) ? "brace" : undefined),
  (level, tick) => {
    const steps: Partial<Record<number, string>> = {
      2: "tool" + [0, 1, 0, 0, 1][level],
      ...(level === 2 ? { 4: "tool1" } : {}),
      8: "label" + [1, 0, 2, 0, 0][level], 11: "exhibit",
      ...(level >= 3 ? { 14: "label1", 17: "exhibit", 21: "next" } : { 15: "next" }),
    };
    return steps[tick];
  },
  (level, tick, frame) => frame.variables.sweep === 1 ? "hide" : tick === 2 ? "sound" + [1, 0, 1, 0, 0, 1][level] :
    level === 4 && tick === 4 ? "sound1" : frame.variables.quiet === 1 && frame.variables.walk === 0 ? "door" : undefined,
];

export function workshopProofs(project: EngineProject, index: number): EngineProof[] {
  const route = routes[index];
  const cutout = index === 3;
  if (!route && !cutout) throw Error("Unknown Workshop playtest route.");
  return [0, 1].map((role) => {
    const run = new GameRuntime(project, role);
    const inputs: EngineInput[] = [];
    for (let tick = 1; tick <= project.maxTicks; tick++) {
      const now = run.frame();
      const sceneIndex = project.scenes.findIndex((s) => s.id === now.scene);
      let target = route?.(sceneIndex, now.sceneTick + 1, now);
      if (index === 2 && role === 1 && now.scene === "level2" && target === "door") target = "hatch";
      const item = now.objects.find((object) => object.id === target && object.visible);
      const launches = cutout ? cutoutRooms[sceneIndex]?.launch : undefined;
      const launch = now.sceneTick === 1 ? launches?.[0] : now.sceneTick === 26 ? launches?.[1] : undefined;
      const input = launch !== undefined ? { kind: "draw" as const, tick, points: cutoutProofStroke(launch) } :
        item ? { kind: "tap" as const, tick, x: item.x, y: item.y } : null;
      if (input) inputs.push(input);
      const frame = run.step(input ? [input] : []);
      if (frame.result?.win) return { role, ticks: tick, inputs };
      if (frame.result) break;
    }
    throw Error(`${project.name} has no winning route for player ${role + 1}.`);
  });
}
