import { z } from "zod";

export const ENGINE_VERSION = 1;
export const stageCameras = ["front", "left", "right", "overhead"] as const;
export const stageMeshes = ["box", "gem", "column", "ramp", "sphere", "character", "lantern"] as const;
export const houseScenery = ["hall", "kitchen", "landing", "attic", "bedroom", "pantry"] as const;
export const carryScenery = ["market", "stairs", "breezeway", "lift", "stoop"] as const;
export const museumScenery = ["curios", "post", "weather", "echo", "mirrors"] as const;
export const cutoutScenery = ["printshop", "windtunnel", "shredroom", "stampworks", "switchyard"] as const;
export const sceneryStyles = [...houseScenery, ...carryScenery, ...museumScenery, ...cutoutScenery] as const;
export const houseProps = ["runner", "door", "hatch", "watcher", "bell", "rug", "kettle", "drawer", "rain", "chimes", "clock", "curtain"] as const;
export const illustratedProps = [...houseProps, "courier", "bag", "pear", "tin", "plant", "window", "plaque", "cup", "shoe", "cloud", "musicbox", "mirror", "echo", "reaction"] as const;
export const TICK_MS = 50;
export const WIDTH = 800;
export const HEIGHT = 500;
export const DEPTH = 300;
export const MAX_TICKS = 1200;
export const MAX_INPUTS = 1200;
export const MAX_OPERATIONS = 150_000;
export const MAX_INK_POINTS = 16;
const integer = (min: number, max: number) => z.number().int().min(min).max(max);
const id = z.string().regex(/^[a-z][a-z0-9_-]{0,39}$/);
const number = integer(-100_000, 100_000);
export const inkTokens = [
  "ink",
  "paper",
  "cream",
  "violet",
  "lavender",
  "coral",
  "mint",
  "sun",
  "lilac",
] as const;
export const numericProperties = [
  "x",
  "y",
  "z",
  "width",
  "height",
  "rotation",
  "yaw",
  "pitch",
  "vx",
  "vy",
  "vz",
  "visible",
  "layer",
  "scale",
] as const;
export const shapeKinds = [
  "rectangle",
  "ellipse",
  "triangle",
  "line",
  "text",
  "button",
  "star",
  "path",
  "image",
] as const;
export const eventKinds = [
  "enter",
  "tick",
  "tap",
  "press",
  "drag",
  "release",
  "hold",
  "swipe",
  "pinch",
  "draw",
  "left",
  "right",
  "up",
  "down",
  "forward",
  "back",
  "jump",
  "wait",
] as const;
export const operators = ["eq", "ne", "lt", "lte", "gt", "gte"] as const;
export const mathOperators = [
  "value",
  "add",
  "subtract",
  "multiply",
  "divide",
  "modulo",
  "min",
  "max",
  "reflect",
  "random",
] as const;
const machineInput = z.enum([
  "x",
  "y",
  "tick",
  "sceneTick",
  "role",
  "targetX",
  "targetY",
  "dx",
  "dy",
  "heldTicks",
]);
export const reference = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("number"), value: number }).strict(),
  z.object({ kind: z.literal("variable"), id }).strict(),
  z.object({ kind: z.literal("property"), id, property: z.enum(numericProperties) }).strict(),
  z.object({ kind: z.literal("input"), field: machineInput }).strict(),
]);
export const writable = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("variable"), id }).strict(),
  z.object({ kind: z.literal("property"), id, property: z.enum(numericProperties) }).strict(),
]);
export const expression = z
  .object({ op: z.enum(mathOperators), a: reference, b: reference })
  .strict();
export const condition = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("compare"),
      left: reference,
      op: z.enum(operators),
      right: reference,
    })
    .strict(),
  z.object({ kind: z.literal("overlap"), a: id, b: id, expected: z.boolean() }).strict(),
  z.object({ kind: z.literal("contact"), a: id, b: id, expected: z.boolean() }).strict(),
  z.object({ kind: z.literal("inside"), a: id, b: id, expected: z.boolean() }).strict(),
  z.object({ kind: z.literal("inkOverlap"), object: id, expected: z.boolean() }).strict(),
  z.object({ kind: z.literal("lit"), object: id, expected: z.boolean() }).strict(),
]);
export const action = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("set"), target: writable, value: expression }).strict(),
  z.object({ kind: z.literal("scene"), scene: id }).strict(),
  z.object({ kind: z.literal("checkpoint") }).strict(),
  z.object({ kind: z.literal("retry") }).strict(),
  z
    .object({ kind: z.literal("finish"), win: z.boolean(), score: reference, outcome: reference })
    .strict(),
  z.object({ kind: z.literal("sound"), sound: z.union([z.enum(["chime", "tap", "pop"]), z.string().regex(/^asset:[a-z][a-z0-9_-]{0,39}$/)]) }).strict(),
  z.object({ kind: z.literal("caption"), object: id, text: z.string().max(100) }).strict(),
  z.object({ kind: z.literal("ink"), object: id, fill: z.enum(inkTokens) }).strict(),
  z.object({ kind: z.literal("mark"), key: id, label: z.string().trim().min(1).max(80) }).strict(),
]);
const point = z.tuple([integer(0, WIDTH), integer(0, HEIGHT)]);
const object = z
  .object({
    id,
    name: z.string().trim().min(1).max(40),
    shape: z.enum(shapeKinds),
    label: z.string().max(100),
    x: integer(0, WIDTH),
    y: integer(0, HEIGHT),
    z: integer(0, DEPTH).optional(),
    depth: integer(4, DEPTH).optional(),
    mesh: z.enum(stageMeshes).optional(),
    yaw: integer(-360, 360).optional(),
    pitch: integer(-360, 360).optional(),
    lamp: z.object({ radius: integer(20, 450), strength: integer(15, 100), shadows: z.boolean().optional() }).strict().optional(),
    castsShadow: z.boolean().optional(),
    characterClip: integer(0, 3).optional(),
    animations: z.object({ idle: integer(0, 3).optional(), walk: integer(0, 3).optional(),
      jump: integer(0, 3).optional() }).strict().optional(),
    jumpHeight: integer(20, 120).optional(),
    width: integer(4, WIDTH),
    height: integer(4, HEIGHT),
    rotation: integer(-360, 360),
    vx: integer(-100, 100),
    vy: integer(-100, 100),
    vz: integer(-100, 100).optional(),
    visible: integer(0, 1),
    layer: integer(0, 63),
    scale: integer(25, 200),
    fill: z.enum(inkTokens),
    stroke: z.enum(inkTokens),
    solid: z.boolean(),
    interactive: z.boolean(),
    announce: z.boolean().optional(),
    prop: z.enum(illustratedProps).optional(),
    physics: z.boolean(),
    gravity: integer(-10, 10),
    friction: integer(0, 100),
    bounce: integer(0, 100),
    bounded: z.boolean(),
    asset: id.optional(),
    flipX: z.boolean().optional(),
    flipY: z.boolean().optional(),
    mask: z.enum(["rectangle", "ellipse", "triangle"]).optional(),
    crop: z
      .object({
        left: integer(0, 99),
        top: integer(0, 99),
        right: integer(1, 100),
        bottom: integer(1, 100),
      })
      .strict()
      .refine((c) => c.left < c.right && c.top < c.bottom)
      .optional(),
    group: id.optional(),
  })
  .strict();
const asset = z.discriminatedUnion("kind", [
  z.object({ id, name: z.string().max(40), kind: z.literal("character"),
    vertices: integer(3, 1_400),
    triangles: z.string().min(8).max(12_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
    clips: z.array(z.object({ name: z.string().min(1).max(40), ticks: integer(1, 200),
      poses: z.array(z.string().min(12).max(5_600).regex(/^[A-Za-z0-9+/]+={0,2}$/)).min(1).max(20),
    }).strict()).min(1).max(4),
  }).strict(),
  z
    .object({
      id,
      name: z.string().max(40),
      kind: z.literal("path"),
      points: z.array(point).min(2).max(256),
      closed: z.boolean(),
      smooth: z.boolean().optional(),
    })
    .strict(),
  z.object({ id, name: z.string().max(40), kind: z.literal("audio"),
    data: z.string().max(150_000).regex(/^data:audio\/(?:mpeg|ogg|wav);base64,[A-Za-z0-9+/]+={0,2}$/),
  }).strict(),
  z.object({ id, name: z.string().max(40), kind: z.literal("video"),
    data: z.string().max(260_000).regex(/^data:video\/(?:webm|mp4);base64,[A-Za-z0-9+/]+={0,2}$/),
  }).strict(),
  z
    .object({
      id,
      name: z.string().max(40),
      kind: z.literal("image"),
      data: z
        .string()
        .max(150_000)
        .regex(/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/),
    })
    .strict(),
]);
const rule = z
  .object({
    id,
    event: z.enum(eventKinds),
    target: id.optional(),
    conditions: z.array(condition).max(6),
    actions: z.array(action).min(1).max(8),
    delay: integer(0, 100),
    repeat: integer(1, 8),
    enabled: z.boolean(),
  })
  .strict();
export const mechanicSchema = z.object({ id, name: z.string().trim().min(1).max(45), rules: z.array(rule).min(1).max(12) }).strict();
const keyframe = z
  .object({
    tick: integer(1, MAX_TICKS),
    target: writable,
    value: number,
    curve: z.enum(["step", "linear"]).optional(),
  })
  .strict();
const scene = z
  .object({
    id,
    name: z.string().trim().min(1).max(50),
    instructions: z.string().trim().min(1).max(240),
    flash: z.string().trim().min(1).max(80).optional(),
    level: integer(1, 8).optional(),
    checkpoint: z.boolean().optional(),
    scenery: z.enum(sceneryStyles).optional(),
    background: z.enum(inkTokens),
    volume: z.boolean().optional(),
    camera: z.enum(stageCameras).optional(),
    ambient: integer(0, 100).optional(),
    backdrop: id.optional(),
    inkBoard: z.object({ strokes: integer(1, 4), length: integer(40, 1100), thickness: integer(4, 20),
      moving: z.object({ gravity: integer(0, 8), bounce: integer(0, 80), spin: integer(-12, 12), drift: integer(-12, 12).optional() }).strict().optional(),
      ceiling: integer(30, HEIGHT).optional(),
    }).strict().optional(),
    objects: z.array(object).max(48),
    rules: z.array(rule).max(64),
    springs: z.array(z.object({
      body: id, anchor: id, length: integer(4, 400), strength: integer(1, 50), damping: integer(0, 90),
    }).strict()).max(12).optional(),
    timeline: z.array(keyframe).max(120),
  })
  .strict();
export const projectSchema = z
  .object({
    version: z.literal(ENGINE_VERSION),
    name: z.string().trim().min(2).max(60),
    description: z.string().trim().min(1).max(240),
    mode: z.enum(["solo", "duo"]),
    live: z.boolean().optional(),
    soloPractice: z.boolean().optional(),
    shareReplay: z.boolean().optional(),
    featured: z.boolean().optional(),
    partyRace: z.boolean().optional(),
    ranked: z.boolean().optional(),
    edition: z.enum(["sprint", "perception"]).optional(),
    category: z.enum(["mixed", "logic", "memory", "spatial", "observation"]).optional(),
    duoGoal: z
      .object({
        kind: z.enum(["both-win", "same-outcome", "different-outcome", "combined-score"]),
        target: integer(0, 100),
      })
      .strict()
      .optional(),
    seed: integer(0, 2147483647),
    maxTicks: integer(20, MAX_TICKS),
    entry: id,
    variables: z
      .array(z.object({ id, name: z.string().min(1).max(40), initial: number }).strict())
      .max(24),
    assets: z.array(asset).max(16),
    mechanics: z.array(mechanicSchema).max(12).optional(),
    difficulty: z.object({ selected: id, presets: z.array(z.object({ id, name: z.string().trim().min(1).max(35),
      delayPercent: integer(25, 200), variables: z.record(id, number),
    }).strict()).min(1).max(5) }).strict().optional(),
    scenes: z.array(scene).min(1).max(8),
  })
  .strict();
export type EngineProject = z.infer<typeof projectSchema>;
export type EngineScene = z.infer<typeof scene>;
export type EngineObject = z.infer<typeof object>;
export type EngineRule = z.infer<typeof rule>;
export type EngineCondition = z.infer<typeof condition>;
export type EngineAction = z.infer<typeof action>;
export type EngineRef = z.infer<typeof reference>;
export type EngineWritable = z.infer<typeof writable>;
export type EngineExpression = z.infer<typeof expression>;
export type EngineAsset = z.infer<typeof asset>;
export type EngineEvent = (typeof eventKinds)[number];
const inkPoint = z.object({ x: integer(0, WIDTH), y: integer(0, HEIGHT) }).strict();
export type InkPoint = z.infer<typeof inkPoint>;
export const inputSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("draw"), tick: integer(1, MAX_TICKS), actor: integer(0, 1).optional(),
    points: z.array(inkPoint).min(2).max(MAX_INK_POINTS) }).strict(),
  z
    .object({
      kind: z.enum(["tap", "press", "drag", "release"]),
      tick: integer(1, MAX_TICKS),
      actor: integer(0, 1).optional(),
      x: integer(0, WIDTH),
      y: integer(0, HEIGHT),
    })
    .strict(),
  z
    .object({
      kind: z.literal("pinch"),
      tick: integer(1, MAX_TICKS),
      actor: integer(0, 1).optional(),
      x: integer(0, WIDTH),
      y: integer(0, HEIGHT),
      delta: integer(-100, 100),
    })
    .strict(),
  z
    .object({
      kind: z.enum(["left", "right", "up", "down", "forward", "back", "jump", "wait", "retry"]),
      tick: integer(1, MAX_TICKS),
      actor: integer(0, 1).optional(),
    })
    .strict(),
]);
export const traceSchema = z.array(inputSchema).max(MAX_INPUTS);
export const proofSchema = z
  .object({ role: integer(0, 1), ticks: integer(1, MAX_TICKS), inputs: traceSchema })
  .strict();
export const proofsSchema = z.array(proofSchema).max(2);
export type EngineInput = z.infer<typeof inputSchema>;
export type EngineProof = z.infer<typeof proofSchema>;
export const literal = (value: number): EngineRef => ({ kind: "number", value });
export const property = (
  id: string,
  property: (typeof numericProperties)[number]
): EngineWritable => ({ kind: "property", id, property });
export const variable = (id: string): EngineWritable => ({ kind: "variable", id });
export const input = (field: z.infer<typeof machineInput>): EngineRef => ({ kind: "input", field });
export const expr = (
  a: EngineRef,
  op: (typeof mathOperators)[number] = "value",
  b: EngineRef = literal(0)
): EngineExpression => ({ op, a, b });

export function assetBytes(asset: EngineAsset) {
  if (asset.kind === "path") return 0;
  if (asset.kind === "character") return asset.triangles.length + asset.clips.reduce(
    (total, clip) => total + clip.poses.reduce((sum, pose) => sum + pose.length, 0), 0);
  return asset.data.length;
}

export function hasJumpControl(scene?: EngineScene) {
  return !!scene && (scene.objects.some(({ jumpHeight }) => !!jumpHeight) ||
    scene.rules.some(({ enabled, event }) => enabled && event === "jump"));
}

function validCharacter(asset: Extract<EngineAsset, { kind: "character" }>) {
  try {
    if (asset.clips.some((clip) => clip.poses.some((pose) => atob(pose).length !== asset.vertices * 3))) return false;
    const triangles = atob(asset.triangles);
    if (!triangles.length || triangles.length % 6) return false;
    for (let i = 0; i < triangles.length; i += 2)
      if (triangles.charCodeAt(i) + 256 * triangles.charCodeAt(i + 1) >= asset.vertices) return false;
    return true;
  } catch {
    return false;
  }
}
export function newObject(id: string, shape: EngineObject["shape"] = "ellipse"): EngineObject {
  return {
    id,
    name: id,
    shape,
    label: "",
    x: 400,
    y: 250,
    width: 70,
    height: 70,
    rotation: 0,
    vx: 0,
    vy: 0,
    visible: 1,
    layer: 1,
    scale: 100,
    fill: "violet",
    stroke: "ink",
    solid: false,
    interactive: true,
    physics: false,
    gravity: 0,
    friction: 0,
    bounce: 0,
    bounded: true,
  };
}
export function newRule(id: string, event: EngineEvent = "tap"): EngineRule {
  return {
    id,
    event,
    conditions: [],
    delay: 0,
    repeat: 1,
    enabled: true,
    actions: [{ kind: "finish", win: true, score: literal(100), outcome: literal(0) }],
  };
}
export function newScene(id: string): EngineScene {
  return {
    id,
    name: id,
    instructions: "Choose or move the pieces.",
    background: "cream",
    objects: [],
    rules: [],
    timeline: [],
  };
}
export function newProject(): EngineProject {
  return {
    version: 1,
    name: "Untitled game",
    description: "A short interactive puzzle.",
    mode: "solo",
    seed: 12345,
    maxTicks: 600,
    entry: "scene1",
    variables: [],
    assets: [],
    scenes: [newScene("scene1")],
  };
}

// Reject invalid references and unbounded workloads before the runtime sees a document.
export function compileProject(value: unknown): {
  project: EngineProject | null;
  errors: string[];
} {
  const result = projectSchema.safeParse(value);
  if (!result.success)
    return {
      project: null,
      errors: result.error.issues.slice(0, 20).map((i) => `${i.path.join(".")}: ${i.message}`),
    };
  const p = result.data,
    errors: string[] = [];
  const checkUnique = (items: { id: string }[], label: string) => {
    if (new Set(items.map((i) => i.id)).size !== items.length)
      errors.push(`${label}: IDs must be unique.`);
  };
  checkUnique(p.scenes, "Scenes");
  checkUnique(p.variables, "Variables");
  checkUnique(p.assets, "Assets");
  checkUnique(p.mechanics ?? [], "Mechanics");
  const scenes = new Set(p.scenes.map((s) => s.id)),
    vars = new Set(p.variables.map((v) => v.id)),
    assets = new Map(p.assets.map((a) => [a.id, a]));
  if (p.difficulty) {
    checkUnique(p.difficulty.presets, "Difficulty presets");
    if (!p.difficulty.presets.some(({ id }) => id === p.difficulty!.selected)) errors.push("Select a default difficulty preset.");
    if (p.difficulty.presets.some((preset) => Object.keys(preset.variables).some((key) => !vars.has(key))))
      errors.push("Difficulty presets can only override existing variables.");
  }
  if (p.ranked && p.mode !== "solo") errors.push("Ranked editions require solo play.");
  if (p.live && p.mode !== "duo") errors.push("Live games require two players.");
  if (p.partyRace && (p.live || p.edition)) errors.push("Party races need an independent Workshop board.");
  if (p.live && p.scenes.some((scene) => scene.inkBoard)) errors.push("Live rooms do not support drawn ramps yet.");
  if (p.live && p.scenes.some((scene) => scene.volume)) errors.push("Live rooms do not support 3D stages yet.");
  if (p.live && p.scenes.some((scene) => scene.checkpoint || scene.rules.some((r) => r.actions.some((a) => a.kind === "checkpoint" || a.kind === "retry"))))
    errors.push("Checkpoints require independent player boards.");
  if (p.scenes.some((scene) => scene.volume && scene.inkBoard)) errors.push("Drawn ramps require a 2D stage.");
  if (p.scenes.some((scene) => scene.camera && !scene.volume)) errors.push("A perspective camera requires a 3D stage.");
  if ((p.soloPractice || p.shareReplay) && (p.mode !== "duo" || p.live))
    errors.push("Solo practice and shared replay are available for asynchronous Twin games.");
  if (p.featured && p.edition) errors.push("Only Workshop games can be featured.");
  if (!scenes.has(p.entry)) errors.push("Entry scene is missing.");
  if (p.assets.reduce((sum, a) => sum + assetBytes(a), 0) > 450_000)
    errors.push("Total embedded media exceed the project limit.");
  if (p.assets.some((asset) => asset.kind === "character" && !validCharacter(asset)))
    errors.push("An animated character has invalid pose data or triangle indices.");
  let hasFinish = false;
  for (const s of p.scenes) {
    checkUnique(s.objects, s.name + " objects");
    checkUnique(s.rules, s.name + " rules");
    const objects = new Map(s.objects.map((o) => [o.id, o]));
    if (s.objects.filter(({ jumpHeight }) => jumpHeight).length > 1)
      errors.push(`${s.name}: assign the jump control to one object.`);
    let animatedTriangles = 0;
    const backdrop = s.backdrop ? assets.get(s.backdrop)?.kind : undefined;
    if (s.backdrop && backdrop !== "path" && backdrop !== "image" && backdrop !== "video")
      errors.push(`${s.name}: choose artwork or a video backdrop.`);
    if (s.objects.filter((o) => o.lamp).length > 6) errors.push(`${s.name}: use at most six lamps.`);
    const ref = (r: EngineRef | EngineWritable, context: string) => {
      if (r.kind === "variable" && !vars.has(r.id))
        errors.push(`${context}: missing variable ${r.id}.`);
      if (r.kind === "property" && !objects.has(r.id))
        errors.push(`${context}: missing object ${r.id}.`);
    };
    for (const o of s.objects) {
      if (o.characterClip !== undefined || o.animations) {
        const model = assets.get(o.asset ?? "");
        const slots = [o.characterClip, ...Object.values(o.animations ?? {})];
        if (!s.camera || model?.kind !== "character" || slots.some((clip) => clip !== undefined && !model.clips[clip]))
          errors.push(`${s.name}: ${o.name} needs a character clip and a perspective stage.`);
        if (model?.kind === "character") animatedTriangles += model.triangles.length / 8;
      }
      if (o.jumpHeight && (!s.camera || !o.physics)) errors.push(`${s.name}: jumping needs a 3D physics object.`);
      if (o.shape === "path" && assets.get(o.asset ?? "")?.kind !== "path")
        errors.push(`${s.name}: ${o.name} needs a drawing asset.`);
      if (o.shape === "image" && assets.get(o.asset ?? "")?.kind !== "image")
        errors.push(`${s.name}: ${o.name} needs an image asset.`);
      if (o.group && (!objects.has(o.group) || o.group === o.id || objects.get(o.group)?.group))
        errors.push(`${s.name}: ${o.name} requires a distinct, top-level group anchor.`);
    }
    if (animatedTriangles > 3_000) errors.push(`${s.name}: use at most 3,000 animated triangles across all characters.`);
    const springBodies = new Set<string>();
    for (const spring of s.springs ?? []) {
      if (spring.body === spring.anchor || !objects.get(spring.body)?.physics || !objects.has(spring.anchor))
        errors.push(`${s.name}: a spring needs a physics body and a different anchor.`);
      if (springBodies.has(spring.body)) errors.push(`${s.name}: use one spring per body.`);
      springBodies.add(spring.body);
    }
    let worst = 0;
    for (const r of s.rules) {
      const context = `${s.name} · ${r.id}`;
      if (
        r.target &&
        (!objects.has(r.target) ||
          !["tap", "press", "drag", "release", "hold", "swipe", "pinch"].includes(r.event))
      )
        errors.push(`${context}: invalid event target.`);
      for (const c of r.conditions) {
        if (c.kind === "compare") {
          ref(c.left, context);
          ref(c.right, context);
        } else if (c.kind === "inkOverlap") {
          if (!s.inkBoard?.moving || !objects.has(c.object)) errors.push(`${context}: an ink collision needs moving ink and a scene object.`);
        } else if (c.kind === "lit") {
          if (!objects.has(c.object) || !s.objects.some((o) => o.lamp)) errors.push(`${context}: light checks need an object and a lamp.`);
        } else if (!objects.has(c.a) || !objects.has(c.b) || c.a === c.b)
          errors.push(`${context}: invalid collision objects.`);
      }
      for (const a of r.actions) {
        if (a.kind === "set") {
          ref(a.target, context);
          ref(a.value.a, context);
          ref(a.value.b, context);
        }
        if ((a.kind === "caption" || a.kind === "ink") && !objects.has(a.object))
          errors.push(`${context}: missing reaction object.`);
        if (a.kind === "scene" && !scenes.has(a.scene))
          errors.push(`${context}: missing destination scene.`);
        if (a.kind === "sound" && a.sound.startsWith("asset:") && assets.get(a.sound.slice(6))?.kind !== "audio")
          errors.push(`${context}: missing sound asset.`);
        if (a.kind === "finish") {
          ref(a.score, context);
          ref(a.outcome, context);
          if (r.enabled && a.win) hasFinish = true;
        }
      }
      if (r.enabled)
        worst += (r.conditions.length + r.actions.length * r.repeat) * (r.event === "tick" ? 1 : 4);
    }
    if (worst > 300) errors.push(`${s.name}: reduce simultaneous rule workload.`);
    const timelineKeys = new Set<string>();
    for (const k of s.timeline) {
      ref(k.target, `${s.name} timeline`);
      if (k.tick > p.maxTicks) errors.push(`${s.name}: keyframe is beyond the game duration.`);
      const key = JSON.stringify([k.target, k.tick]);
      if (timelineKeys.has(key)) errors.push(`${s.name}: duplicate keyframe at tick ${k.tick}.`);
      timelineKeys.add(key);
    }
  }
  if (!hasFinish) errors.push("Add an enabled winning finish rule.");
  return { project: errors.length ? null : p, errors };
}
