import {
  WIDTH,
  HEIGHT,
  DEPTH,
  MAX_INPUTS,
  MAX_OPERATIONS,
  TICK_MS,
  compileProject,
  traceSchema,
  type EngineAction,
  type EngineEvent,
  type EngineInput,
  type EngineObject,
  type EngineProject,
  type EngineProof,
  type EngineRef,
  type EngineScene,
  type EngineWritable,
  type EngineExpression,
  type EngineCondition,
  type InkPoint,
} from "./schema";
import { inkLength } from "./ink";
import { advanceInkBody, createInkBody, inkBodyIntersects, inkBodyPoints, type InkBody } from "./ink-bodies";
import { hitSpatial, objectDepth } from "./spatial";
import { hitStage } from "./stage";
import { blocksLight, objectCenter } from "./shadows";

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Math.trunc(value)));
export type EngineMark = { scene: string; label: string; tick: number };
export type EngineResult = {
  win: boolean;
  score: number;
  outcome: number;
  tick: number;
  reason: "finish" | "timeout" | "limit" | "invalid";
  marks?: EngineMark[];
};
export type EngineTrace = { tick: number; scene: string; rule: string; action: string };
export type EnginePose = { clip: number; tick: number; once: boolean };
type AnimatedObject = { x: number; z: number; moved: number; pose?: EnginePose };
export type EngineFrame = {
  tick: number;
  sceneTick: number;
  scene: string;
  objects: EngineObject[];
  variables: Record<string, number>;
  result: EngineResult | null;
  trace: EngineTrace[];
  pending: number;
  sounds: string[];
  operations: number;
  poses?: Record<string, EnginePose>;
  checkpoint?: { scene: string; retries: number };
  ink?: { strokes: readonly (readonly InkPoint[])[]; remaining: number; placed: number };
};
type Context = {
  event: EngineEvent;
  x: number;
  y: number;
  target?: string;
  dx?: number;
  dy?: number;
  heldTicks?: number;
  actor?: number;
};
type Effect =
  | { kind: "set"; target: EngineWritable; value: number }
  | { kind: "scene"; scene: string }
  | { kind: "finish"; win: boolean; score: number; outcome: number }
  | { kind: "sound"; sound: string }
  | Extract<EngineAction, { kind: "caption" | "ink" | "mark" | "checkpoint" | "retry" }>;
type Pending = { at: number; rule: string; effect: Effect };
function bounds(o: EngineObject) {
  return { w: (o.width * o.scale) / 200, h: (o.height * o.scale) / 200, d: objectDepth(o) };
}
export function overlaps(a: EngineObject, b: EngineObject) {
  const aa = bounds(a),
    bb = bounds(b);
  return (
    a.visible === 1 &&
    b.visible === 1 &&
    Math.abs(a.x - b.x) < aa.w + bb.w &&
    Math.abs(a.y - b.y) < aa.h + bb.h &&
    (a.z === undefined || b.z === undefined || Math.abs(a.z - b.z) < aa.d + bb.d)
  );
}
function fullyInside(a: EngineObject, b: EngineObject) {
  const aa = bounds(a), bb = bounds(b);
  return a.visible === 1 && b.visible === 1 &&
    Math.abs(a.x - b.x) + aa.w <= bb.w && Math.abs(a.y - b.y) + aa.h <= bb.h &&
    (a.z === undefined || b.z === undefined || Math.abs(a.z - b.z) + aa.d <= bb.d);
}
export function contains(o: EngineObject, x: number, y: number) {
  const { w, h } = bounds(o);
  return o.visible === 1 && Math.abs(o.x - x) <= w && Math.abs(o.y - y) <= h;
}
export function hitObject(objects: EngineObject[], x: number, y: number) {
  return objects
    .filter((o) => o.interactive && contains(o, x, y))
    .sort((a, b) => b.layer - a.layer || objects.indexOf(b) - objects.indexOf(a))[0];
}
const contactKey = (a: string, b: string) => (a < b ? a + ":" + b : b + ":" + a);

export class GameRuntime {
  private readonly scenes: Map<string, EngineScene>;
  private scene: EngineScene;
  private objects = new Map<string, EngineObject>();
  private animated = new Map<string, AnimatedObject>();
  private jump?: { id: string; floor: number; speed: number };
  private jumper?: EngineObject;
  private variables = new Map<string, number>();
  private queue: Pending[] = [];
  private marks = new Map<string, EngineMark>();
  private contacts = new Set<string>();
  private history: EngineTrace[] = [];
  private sounds: string[] = [];
  private inkStrokes: InkPoint[][] = [];
  private inkBodies: InkBody[] = [];
  private inkRemaining = 0;
  private random: number;
  private held: string | undefined;
  private press: {
    x: number;
    y: number;
    lastX: number;
    lastY: number;
    tick: number;
    fired: boolean;
  } | null = null;
  private inputActor = 0;
  private pointers = new Map<number, { held: string | undefined; press: GameRuntime["press"] }>();
  private entering = true;
  private destination: string | undefined;
  private savedCheckpoint?: { scene: string; variables: Map<string, number>; random: number };
  private retries = 0;
  private delayPercent = 100;
  private operations = 0;
  private elapsed = 0;
  private localTick = 0;
  private result: EngineResult | null = null;
  private inputCount = 0;
  private timelineTracks = new Map<
    string,
    { target: EngineWritable; initial: number; keys: EngineScene["timeline"] }
  >();
  constructor(
    readonly project: EngineProject,
    readonly role = 0,
    seed = project.seed
  ) {
    this.scenes = new Map(project.scenes.map((s) => [s.id, s]));
    this.scene = this.scenes.get(project.entry)!;
    this.random = seed >>> 0;
    const preset = project.difficulty?.presets.find(({ id }) => id === project.difficulty?.selected);
    this.delayPercent = preset?.delayPercent ?? 100;
    for (const v of project.variables) this.variables.set(v.id, preset?.variables[v.id] ?? v.initial);
    this.load(this.scene.id);
  }
  private load(id: string) {
    this.scene = this.scenes.get(id)!;
    if (this.scene.checkpoint) this.saveCheckpoint();
    const volume = !!this.scene.volume;
    this.objects = new Map(this.scene.objects.map((o) => [o.id, {
      ...o, z: volume ? o.z ?? 110 : undefined, vz: volume ? o.vz ?? 0 : undefined,
    }]));
    this.jump = undefined;
    this.jumper = [...this.objects.values()].find((object) => object.jumpHeight);
    this.animated.clear();
    for (const o of this.objects.values()) if (o.animations) {
      const idle = o.animations.idle ?? o.characterClip;
      this.animated.set(o.id, { x: o.x, z: o.z ?? 0, moved: -10,
        ...(idle === undefined ? {} : { pose: { clip: idle, tick: 0, once: false } }) });
    }
    this.queue = [];
    this.inkStrokes = [];
    this.inkBodies = [];
    this.inkRemaining = this.scene.inkBoard?.length ?? 0;
    this.contacts.clear();
    this.held = undefined;
    this.press = null;
    this.pointers.clear();
    this.localTick = 0;
    this.entering = true;
    this.destination = undefined;
    this.timelineTracks.clear();
    for (const key of this.scene.timeline) {
      const id = JSON.stringify(key.target);
      let track = this.timelineTracks.get(id);
      if (!track) {
        track = {
          target: key.target,
          initial: this.read(key.target, { event: "enter", x: 0, y: 0 }),
          keys: [],
        };
        this.timelineTracks.set(id, track);
      }
      track.keys.push(key);
    }
    for (const track of this.timelineTracks.values()) track.keys.sort((a, b) => a.tick - b.tick);
  }
  private spend(amount = 1) {
    this.operations += amount;
    if (this.operations > MAX_OPERATIONS && !this.result) this.end(false, 0, 0, "limit");
    return !this.result;
  }
  private saveCheckpoint() {
    this.savedCheckpoint = { scene: this.scene.id, variables: new Map(this.variables), random: this.random };
  }
  private retryCheckpoint() {
    if (!this.savedCheckpoint) return;
    this.variables = new Map(this.savedCheckpoint.variables);
    this.random = this.savedCheckpoint.random;
    this.destination = this.savedCheckpoint.scene;
    this.retries++;
  }
  private end(win: boolean, score: number, outcome: number, reason: EngineResult["reason"]) {
    if (!this.result)
      this.result = {
        win,
        score: clamp(score, 0, 100),
        outcome: clamp(outcome, 0, 4),
        tick: this.elapsed,
        reason,
        ...(this.marks.size ? { marks: [...this.marks.values()] } : {}),
      };
  }
  private read(r: EngineRef | EngineWritable, ctx: Context): number {
    switch (r.kind) {
      case "number":
        return r.value;
      case "variable":
        return this.variables.get(r.id) ?? 0;
      case "property":
        return this.objects.get(r.id)?.[r.property] ?? 0;
      case "input":
        switch (r.field) {
          case "x":
            return ctx.x;
          case "y":
            return ctx.y;
          case "tick":
            return this.elapsed;
          case "sceneTick":
            return this.localTick;
          case "role":
            return ctx.actor ?? this.role;
          case "targetX":
            return this.objects.get(ctx.target ?? "")?.x ?? 0;
          case "targetY":
            return this.objects.get(ctx.target ?? "")?.y ?? 0;
          case "dx":
            return ctx.dx ?? 0;
          case "dy":
            return ctx.dy ?? 0;
          case "heldTicks":
            return ctx.heldTicks ?? 0;
        }
    }
  }
  private evaluate(e: EngineExpression, ctx: Context) {
    const a = this.read(e.a, ctx),
      b = this.read(e.b, ctx);
    switch (e.op) {
      case "value":
        return a;
      case "add":
        return a + b;
      case "subtract":
        return a - b;
      case "multiply":
        return a * b;
      case "divide":
        return b === 0 ? 0 : Math.trunc(a / b);
      case "modulo":
        return b === 0 ? 0 : ((a % Math.abs(b)) + Math.abs(b)) % Math.abs(b);
      case "min":
        return Math.min(a, b);
      case "max":
        return Math.max(a, b);
      case "reflect":
        return b - a;
      case "random": {
        this.random = (Math.imul(this.random, 1664525) + 1013904223) >>> 0;
        const min = Math.min(a, b),
          max = Math.max(a, b);
        return min + (this.random % (max - min + 1));
      }
    }
  }
  private condition(c: EngineCondition, ctx: Context) {
    if (c.kind === "inkOverlap") {
      const object = this.objects.get(c.object);
      return c.expected === (!!object?.visible && this.inkBodies.some((body) => this.spend() && inkBodyIntersects(body, object)));
    }
    if (c.kind === "lit") {
      const target = this.objects.get(c.object);
      if (target?.visible) {
        for (const source of this.objects.values()) {
          if (!source.visible || !source.lamp) continue;
          if (!this.spend()) return false;
          const delta = (source.x - target.x) ** 2 + (source.y - target.y) ** 2 +
            ((source.z ?? 0) - (target.z ?? 0)) ** 2;
          if (delta > source.lamp.radius ** 2) continue;
          if (this.scene.camera && source.lamp.shadows) {
            const from = objectCenter(source), to = objectCenter(target);
            let occluded = false;
            for (const blocker of this.objects.values()) {
              if (!blocker.visible || !blocker.castsShadow || blocker === source || blocker === target) continue;
              if (!this.spend()) return false;
              if (blocksLight(from, to, blocker)) { occluded = true; break; }
            }
            if (occluded) continue;
          }
          return c.expected;
        }
      }
      return !c.expected;
    }
    if (c.kind !== "compare") {
      const a = this.objects.get(c.a),
        b = this.objects.get(c.b);
      return (
        c.expected ===
        (!!a &&
          !!b &&
          (c.kind === "overlap" ? overlaps(a, b)
            : c.kind === "inside" ? fullyInside(a, b)
              : this.contacts.has(contactKey(c.a, c.b))))
      );
    }
    const a = this.read(c.left, ctx),
      b = this.read(c.right, ctx);
    switch (c.op) {
      case "eq":
        return a === b;
      case "ne":
        return a !== b;
      case "lt":
        return a < b;
      case "lte":
        return a <= b;
      case "gt":
        return a > b;
      case "gte":
        return a >= b;
    }
  }
  private property(
    o: EngineObject,
    k: Exclude<EngineWritable, { kind: "variable" }>["property"],
    value: number
  ) {
    const limits = {
      x: [0, WIDTH],
      y: [0, HEIGHT],
      z: [0, DEPTH],
      width: [4, WIDTH],
      height: [4, HEIGHT],
      rotation: [-360, 360],
      yaw: [-360, 360],
      pitch: [-360, 360],
      vx: [-100, 100],
      vy: [-100, 100],
      vz: [-100, 100],
      visible: [0, 1],
      layer: [0, 63],
      scale: [25, 200],
    } as const;
    const [min, max] = limits[k],
      old = o[k] ?? 0;
    if ((k === "z" || k === "vz") && !this.scene.volume) return;
    if ((k === "yaw" || k === "pitch") && !this.scene.camera) return;
    o[k] = clamp(value, min, max);
    if (k === "x" || k === "y" || k === "z")
      for (const child of this.objects.values())
        if (child.group === o.id) {
          child[k] = clamp((child[k] ?? 0) + o[k] - old, min, max);
        }
  }
  private resolve(a: EngineAction, ctx: Context): Effect {
    switch (a.kind) {
      case "set":
        return {
          kind: "set",
          target: a.target,
          value: clamp(this.evaluate(a.value, ctx), -100_000, 100_000),
        };
      case "finish":
        return {
          kind: "finish",
          win: a.win,
          score: this.read(a.score, ctx),
          outcome: this.read(a.outcome, ctx),
        };
      default:
        return a;
    }
  }
  private apply(effect: Effect, rule: string) {
    if (!this.spend()) return;
    this.history.push({ tick: this.elapsed, scene: this.scene.id, rule, action: effect.kind });
    if (this.history.length > 64) this.history.shift();
    switch (effect.kind) {
      case "set":
        if (effect.target.kind === "variable")
          this.variables.set(effect.target.id, clamp(effect.value, -100_000, 100_000));
        else {
          const o = this.objects.get(effect.target.id);
          if (o) this.property(o, effect.target.property, effect.value);
        }
        break;
      case "scene":
        this.destination ??= effect.scene;
        break;
      case "checkpoint":
        this.saveCheckpoint();
        break;
      case "retry":
        this.retryCheckpoint();
        break;
      case "finish":
        this.end(effect.win, effect.score, effect.outcome, "finish");
        break;
      case "sound":
        if (this.sounds.length < 8) this.sounds.push(effect.sound);
        break;
      case "caption": {
        const target = this.objects.get(effect.object);
        if (target) target.label = effect.text;
        break;
      }
      case "ink": {
        const target = this.objects.get(effect.object);
        if (target) target.fill = effect.fill;
        break;
      }
      case "mark": {
        const key = this.scene.id + ":" + effect.key;
        if (!this.marks.has(key) && this.marks.size < 32)
          this.marks.set(key, { scene: this.scene.id, label: effect.label, tick: this.elapsed });
        break;
      }
    }
  }
  private dispatch(ctx: Context) {
    for (const r of this.scene.rules) {
      if (this.result || this.destination) return;
      if (!r.enabled || r.event !== ctx.event || (r.target && r.target !== ctx.target)) continue;
      if (
        !this.spend(1 + r.conditions.length) ||
        !r.conditions.every((c) => this.condition(c, ctx))
      )
        continue;
      for (let i = 0; i < r.repeat; i++)
        for (const a of r.actions) {
          if (this.result || this.destination) return;
          if (!this.spend()) return;
          const effect = this.resolve(a, ctx);
          if (r.delay) {
            if (this.queue.length >= 256) {
              this.end(false, 0, 0, "limit");
              return;
            }
            this.queue.push({ at: this.elapsed + Math.max(1, Math.round(r.delay * this.delayPercent / 100)), rule: r.id, effect });
          } else this.apply(effect, r.id);
        }
    }
  }
  private movement() {
    this.contacts.clear();
    if (this.jump && !this.jumper?.visible) this.jump = undefined;
    for (const spring of this.scene.springs ?? []) {
      if (!this.spend()) return;
      const body = this.objects.get(spring.body), anchor = this.objects.get(spring.anchor);
      if (!body?.visible || !anchor?.visible) continue;
      const dx = anchor.x - body.x, dy = anchor.y - body.y;
      const distance = Math.hypot(dx, dy);
      if (distance < 1) continue;
      const tension = (distance - spring.length) * (spring.strength / 100);
      body.vx = clamp(body.vx * (1 - spring.damping / 100) + tension * dx / distance, -100, 100);
      body.vy = clamp(body.vy * (1 - spring.damping / 100) + tension * dy / distance, -100, 100);
    }
    const all = [...this.objects.values()];
    const solids = all.filter((o) => o.solid && o.visible === 1);
    const moving = this.scene.inkBoard?.moving;
    if (moving) for (const body of this.inkBodies)
      advanceInkBody(body, solids, this.inkBodies, moving.gravity, moving.bounce, () => this.spend());
    for (const o of all) {
      if (!o.physics || !o.visible) continue;
      if (!this.spend()) return;
      const jump = this.jump?.id === o.id ? this.jump : undefined;
      o.vy = jump ? Math.min(jump.speed + 4, jump.floor - o.y) : clamp(o.vy + o.gravity, -100, 100);
      const axes = [
        ["x", "vx", WIDTH],
        ["y", "vy", HEIGHT],
        ["z", "vz", DEPTH],
      ] as const;
      const extent = { x: "w", y: "h", z: "d" } as const;
      for (const [axis, velocity, limit] of axes) {
        if (axis === "z" && !this.scene.volume) break;
        const old = o[axis] ?? 0, speed = o[velocity] ?? 0,
          half = bounds(o)[extent[axis]];
        const lower = o.bounded ? Math.min(half, limit / 2) : 0,
          upper = o.bounded ? Math.max(limit - half, limit / 2) : limit;
        const desired = old + speed;
        let position = clamp(desired, lower, upper);
        o[axis] = position;
        let collision = desired !== position;
        for (const solid of solids) {
          if (solid.id === o.id) continue;
          if (!this.spend()) return;
          const other = axis === "x" ? "y" : "x", center = solid[axis] ?? 0;
          const along = half + bounds(solid)[extent[axis]];
          const across = bounds(o)[extent[other]] + bounds(solid)[extent[other]];
          const depthAligned = !this.scene.volume || (axis === "z"
            ? Math.abs(o.y - solid.y) < bounds(o).h + bounds(solid).h
            : Math.abs((o.z ?? 0) - (solid.z ?? 0)) < objectDepth(o) + objectDepth(solid));
          const crossed =
            depthAligned && Math.abs(o[other] - solid[other]) < across &&
            ((old <= center - along && position >= center - along && speed > 0) ||
              (old >= center + along && position <= center + along && speed < 0));
          if (crossed || overlaps(o, solid)) {
            this.contacts.add(contactKey(o.id, solid.id));
            position = crossed
              ? clamp(
                  speed > 0 ? Math.floor(center - along) : Math.ceil(center + along),
                  lower,
                  upper
                )
              : old;
            o[axis] = position;
            collision = true;
          }
        }
        if (moving && speed && this.inkBodies.length) {
          const destination = o[axis] ?? old;
          const distance = destination - old;
          const steps = Math.max(1, Math.ceil(Math.abs(distance) / 8));
          for (let i = 1; i <= steps; i++) {
            const previous = old + Math.trunc(distance * (i - 1) / steps);
            o[axis] = old + Math.trunc(distance * i / steps);
            if (this.inkBodies.some((body) => !this.spend() || inkBodyIntersects(body, o))) {
              o[axis] = previous;
              collision = true;
              break;
            }
          }
        }
        if (!moving && axis === "y" && speed >= 0 && this.scene.inkBoard && this.inkStrokes.length) {
          let floor = Infinity, slope = 0;
          for (const points of this.inkStrokes) for (let i = 1; i < points.length; i++) {
            if (!this.spend()) return;
            const a = points[i - 1]!, b = points[i]!, dx = b.x - a.x, dy = b.y - a.y;
            // Vertical and overly steep marks do not make a walkable ramp.
            if (Math.abs(dx) < Math.max(4, Math.abs(dy))) continue;
            if (o.x < Math.min(a.x, b.x) || o.x > Math.max(a.x, b.x)) continue;
            const gradient = dy / dx;
            const surface = a.y + (o.x - a.x) * gradient - this.scene.inkBoard.thickness / 2 - half;
            const stepTolerance = Math.abs(o.vx * gradient) + 1;
            if (old <= surface + stepTolerance && o.y >= surface && surface < floor) {
              floor = surface;
              slope = gradient;
            }
          }
          if (Number.isFinite(floor)) {
            o.y = clamp(floor, lower, upper);
            if (!collision) o.vx = clamp(o.vx + Math.round(slope * o.gravity), -100, 100);
            collision = true;
          }
        }
        if (collision) o[velocity] = Math.trunc((-speed * o.bounce) / 100);
        else o[velocity] = Math.trunc((speed * (100 - o.friction)) / 100);
        if (axis === "y" && jump) {
          if ((speed >= 0 && (collision || o.y >= jump.floor)) || !o.visible) {
            this.jump = undefined;
            o.vy = 0;
          } else if (speed < 0 && collision) {
            jump.speed = 0;
          } else jump.speed = speed;
        }
      }
    }
  }
  step(inputs: EngineInput[] = []): EngineFrame {
    if (this.result) return this.frame();
    this.elapsed++;
    this.localTick++;
    this.sounds = [];
    if (
      inputs.length > 4 ||
      this.inputCount + inputs.length > MAX_INPUTS ||
      inputs.some(
        (i) =>
          i.tick !== this.elapsed ||
          (this.project.live ? i.actor === undefined : i.actor !== undefined)
      )
    ) {
      this.end(false, 0, 0, "invalid");
      return this.frame();
    }
    this.inputCount += inputs.length;
    const ready = this.queue.filter((q) => q.at === this.elapsed);
    this.queue = this.queue.filter((q) => q.at > this.elapsed);
    for (const q of ready) {
      if (this.destination || this.result) break;
      this.apply(q.effect, q.rule);
    }
    if (this.entering && !this.result && !this.destination) {
      this.entering = false;
      this.dispatch({ event: "enter", x: 0, y: 0 });
    }
    for (const track of this.timelineTracks.values()) {
      if (this.result || this.destination) break;
      const upcoming = track.keys.findIndex((k) => k.tick >= this.localTick);
      if (upcoming < 0) continue;
      const next = track.keys[upcoming]!,
        previous = track.keys[upcoming - 1];
      if (next.tick === this.localTick)
        this.apply({ kind: "set", target: track.target, value: next.value }, "timeline");
      else if (next.curve === "linear") {
        const from = previous?.value ?? track.initial,
          start = previous?.tick ?? 0;
        const value = Math.trunc(
          from + ((next.value - from) * (this.localTick - start)) / (next.tick - start)
        );
        this.apply({ kind: "set", target: track.target, value }, "timeline");
      }
    }
    for (const i of inputs) {
      if (this.result || this.destination) break;
      if (!this.spend()) break;
      this.inputActor = i.actor ?? this.role;
      if (this.project.live) {
        const saved = this.pointers.get(this.inputActor);
        this.held = saved?.held;
        this.press = saved?.press ?? null;
      }
      if (i.kind === "retry") {
        this.retryCheckpoint();
      } else if (i.kind === "jump") {
        const o = this.jumper;
        if (!this.jump && o?.visible && o.physics && o.jumpHeight) {
          this.jump = { id: o.id, floor: o.y, speed: -Math.round(Math.sqrt(o.jumpHeight * 8)) - 2 };
        }
        this.dispatch({ event: "jump", x: 0, y: 0, actor: this.inputActor });
      } else if (i.kind === "draw") {
        const board = this.scene.inkBoard;
        const length = inkLength(i.points);
        const first = i.points[0];
        if (board && first && this.inkStrokes.length < board.strokes && length >= 16 && length <= this.inkRemaining &&
          i.points.every((point) => point.y <= (board.ceiling ?? HEIGHT))) {
          this.inkStrokes.push(i.points.map((point) => ({ ...point })));
          if (board.moving) this.inkBodies.push(createInkBody(i.points, board.thickness, board.moving.spin, board.moving.drift ?? 0));
          this.inkRemaining -= length;
          this.dispatch({ event: "draw", x: first.x, y: first.y, actor: this.inputActor });
        }
      } else if (i.kind === "pinch") {
        this.dispatch({
          event: "pinch",
          x: i.x,
          y: i.y,
          dx: i.delta,
          target: this.hit(i.x, i.y)?.id,
          actor: this.inputActor,
        });
      } else if ("x" in i) {
        let target: string | undefined;
        if (i.kind === "press" || i.kind === "tap") {
          target = this.hit(i.x, i.y)?.id;
          if (i.kind === "press") {
            this.held = target;
            this.press = {
              x: i.x,
              y: i.y,
              lastX: i.x,
              lastY: i.y,
              tick: this.elapsed,
              fired: false,
            };
          }
        } else {
          if (!this.press) continue;
          target = this.held;
        }
        if (target && !this.objects.get(target)?.visible) target = undefined;
        const origin = this.press;
        const context = {
          event: i.kind,
          x: i.x,
          y: i.y,
          target,
          dx: origin ? i.x - origin.x : 0,
          dy: origin ? i.y - origin.y : 0,
          heldTicks: origin ? this.elapsed - origin.tick : 0,
          actor: this.inputActor,
        };
        if (origin) {
          origin.lastX = i.x;
          origin.lastY = i.y;
        }
        if (i.kind === "release") {
          this.held = undefined;
          this.press = null;
          if (origin && Math.max(Math.abs(context.dx), Math.abs(context.dy)) >= 60)
            this.dispatch({ ...context, event: "swipe" });
        }
        this.dispatch(context);
      } else this.dispatch({ event: i.kind, x: 0, y: 0, actor: this.inputActor });
      if (this.project.live)
        this.pointers.set(this.inputActor, { held: this.held, press: this.press });
    }
    if (!this.result && !this.destination) {
      const pointers = this.project.live
        ? this.pointers
        : new Map([[this.role, { held: this.held, press: this.press }]]);
      for (const [actor, { held, press }] of pointers) {
        if (press && !press.fired && this.elapsed - press.tick >= 5) {
          press.fired = true;
          this.dispatch({
            event: "hold",
            x: press.lastX,
            y: press.lastY,
            target: held,
            actor,
            dx: press.lastX - press.x,
            dy: press.lastY - press.y,
            heldTicks: this.elapsed - press.tick,
          });
        }
      }
      if (!this.result && !this.destination) this.movement();
      if (!this.result) this.dispatch({ event: "tick", x: 0, y: 0 });
    }
    if (this.destination && !this.result) this.load(this.destination);
    else for (const [id, state] of this.animated) {
      const o = this.objects.get(id)!;
      const slots = o.animations!;
      if (state.x !== o.x || state.z !== (o.z ?? 0)) state.moved = this.elapsed;
      state.x = o.x;
      state.z = o.z ?? 0;
      const once = slots.jump !== undefined && this.jump?.id === id;
      const clip = (once ? slots.jump : this.elapsed - state.moved <= 3 ? slots.walk : undefined) ??
        slots.idle ?? o.characterClip;
      const previous = state.pose;
      state.pose = clip === undefined ? undefined : { clip, once,
        tick: previous?.clip === clip && previous.once === once ? previous.tick + 1 : 0 };
    }
    if (!this.result && this.elapsed >= this.project.maxTicks) this.end(false, 0, 0, "timeout");
    return this.frame();
  }
  private hit(x: number, y: number) {
    const objects = [...this.objects.values()];
    return this.scene.camera ? hitStage(objects, { x, y }, this.scene.camera, false) :
      this.scene.volume ? hitSpatial(objects, x, y) : hitObject(objects, x, y);
  }
  frame(): EngineFrame {
    return {
      tick: this.elapsed,
      sceneTick: this.localTick,
      scene: this.scene.id,
      objects: [...this.objects.values()].map((o) => ({ ...o })),
      variables: Object.fromEntries(this.variables),
      result: this.result ? { ...this.result } : null,
      trace: [...this.history],
      pending: this.queue.length,
      sounds: [...this.sounds],
      operations: this.operations,
      ...(this.animated.size ? { poses: Object.fromEntries([...this.animated].flatMap(([id, state]) =>
        state.pose ? [[id, state.pose]] : [])) } : {}),
      ...(this.savedCheckpoint ? { checkpoint: { scene: this.savedCheckpoint.scene, retries: this.retries } } : {}),
      ...(this.scene.inkBoard ? { ink: { strokes: this.scene.inkBoard.moving ? this.inkBodies.map((body) => inkBodyPoints(body)) : [...this.inkStrokes], placed: this.inkStrokes.length, remaining: this.inkRemaining } } : {}),
    };
  }
}

export function replayProject(project: EngineProject, proof: EngineProof, seed = project.seed) {
  if (
    !traceSchema.safeParse(proof.inputs).success ||
    !Number.isInteger(proof.ticks) ||
    proof.ticks < 1 ||
    proof.ticks > project.maxTicks ||
    !Number.isInteger(proof.role) ||
    proof.role < 0 ||
    proof.role > (project.mode === "duo" ? 1 : 0)
  )
    return { valid: false, frame: null };
  if (
    proof.inputs.some(
      (i, n) => i.tick > proof.ticks || (n > 0 && i.tick < proof.inputs[n - 1]!.tick)
    )
  )
    return { valid: false, frame: null };
  const runtime = new GameRuntime(project, proof.role, seed);
  let index = 0;
  for (let t = 1; t <= proof.ticks; t++) {
    const items: EngineInput[] = [];
    while (proof.inputs[index]?.tick === t) items.push(proof.inputs[index++]!);
    const frame = runtime.step(items);
    if (frame.result)
      return {
        valid:
          t === proof.ticks &&
          index === proof.inputs.length &&
          !["limit", "invalid"].includes(frame.result.reason),
        frame,
      };
  }
  return { valid: false, frame: runtime.frame() };
}
export function evaluateDuoGoal(project: EngineProject, first: EngineResult, second: EngineResult) {
  const score = Math.round((first.score + second.score) / 2),
    bothWon = first.win && second.win,
    goal = project.duoGoal;
  let goalMet = bothWon;
  if (bothWon) {
    if (goal?.kind === "same-outcome") goalMet = first.outcome === second.outcome;
    if (goal?.kind === "different-outcome") goalMet = first.outcome !== second.outcome;
    if (goal?.kind === "combined-score") goalMet = score >= goal.target;
  }
  return { score, bothWon, goalMet };
}
export function validateProject(value: unknown, proofs: EngineProof[]) {
  const compiled = compileProject(value);
  if (!compiled.project) return { errors: compiled.errors, results: [] };
  const project = compiled.project,
    required = project.mode === "duo" && !project.live ? 2 : 1,
    errors: string[] = [],
    results: EngineResult[] = [];
  for (let role = 0; role < required; role++) {
    const proof = proofs.find((p) => p.role === role);
    if (!proof) {
      errors.push(`Record a winning playtest for ${role === 0 ? "player one" : "player two"}.`);
      continue;
    }
    const result = replayProject(project, proof);
    if (
      !result.valid ||
      !result.frame?.result?.win ||
      (project.live && new Set(proof.inputs.map((i) => i.actor)).size !== 2)
    ) {
      errors.push(`Player ${role + 1} proof does not reach a valid win.`);
      continue;
    }
    results.push(result.frame.result);
  }
  if (
    required === 2 &&
    results.length === 2 &&
    !evaluateDuoGoal(project, results[0]!, results[1]!).goalMet
  )
    errors.push("The two recorded proofs must achieve the configured shared goal.");
  return { errors, results };
}
/** Runs the recorded solution against a fixed batch of adjacent generation seeds. */
export function inspectProofSeeds(project: EngineProject, proofs: EngineProof[]) {
  return Array.from({ length: 8 }, (_, offset) => {
    const seed = (project.seed + offset) % 2147483648;
    const passed = proofs.every((proof) => {
      const replay = replayProject(project, proof, seed);
      return replay.valid && !!replay.frame?.result?.win;
    });
    return { seed, passed: proofs.length > 0 && passed };
  });
}

export function durationSeconds(ticks: number) {
  return Math.round((ticks * TICK_MS) / 100) / 10;
}

/** Bounded authoring suggestion, never an assertion that a puzzle is impossible. */
export function searchShortProof(project: EngineProject, role = 0): EngineProof | null {
  if (!compileProject(project).project || role < 0 || role > (project.mode === "duo" ? 1 : 0))
    return null;
  const frontier: { inputs: EngineInput[]; ticks: number; objects: EngineObject[] }[] = [
    { inputs: [], ticks: 0, objects: project.scenes.find((s) => s.id === project.entry)!.objects },
  ];
  let evaluations = 0,
    operations = 0;
  for (
    let cursor = 0;
    cursor < frontier.length && evaluations < 160 && operations < 30_000;
    cursor++
  ) {
    const node = frontier[cursor]!;
    if (node.inputs.length >= 6 || node.ticks >= project.maxTicks) continue;
    const tick = node.ticks + 1;
    const moves: (EngineInput | null)[] = [
      { kind: "right", tick },
      { kind: "left", tick },
      { kind: "up", tick },
      { kind: "down", tick },
      { kind: "wait", tick },
      null,
      ...node.objects
        .filter((o) => o.visible && o.interactive)
        .slice(0, 12)
        .map((o) => ({ kind: "tap" as const, tick, x: o.x, y: o.y })),
    ];
    for (const move of moves) {
      if (++evaluations > 160 || operations >= 30_000) break;
      const log = move ? [...node.inputs, move] : node.inputs;
      const runtime = new GameRuntime(project, role);
      let i = 0,
        frame = runtime.frame();
      for (let t = 1; t <= Math.min(project.maxTicks, tick + 4); t++) {
        const items: EngineInput[] = [];
        while (log[i]?.tick === t) items.push(log[i++]!);
        frame = runtime.step(items);
        if (frame.result) break;
      }
      operations += frame.operations;
      if (frame.result?.win)
        return { role, ticks: frame.tick, inputs: log.filter((i) => i.tick <= frame.tick) };
      if (!frame.result) frontier.push({ inputs: log, ticks: frame.tick, objects: frame.objects });
    }
  }
  return null;
}

/** Shared authoritative playhead. Live events have server assigned ticks and participant roles. */
export function liveFrame(
  project: EngineProject,
  inputs: EngineInput[],
  tick: number
): EngineFrame {
  const runtime = new GameRuntime(project);
  let index = 0;
  for (let t = 1; t <= Math.min(tick, project.maxTicks); t++) {
    const batch: EngineInput[] = [];
    while (inputs[index]?.tick === t) batch.push(inputs[index++]!);
    const frame = runtime.step(batch);
    if (frame.result) return frame;
  }
  return runtime.frame();
}

export type LiveEvent = { id: string; event: EngineInput };
export function admitLiveInput(
  entries: LiveEvent[],
  command: LiveEvent,
  role: number,
  tick: number,
  maxTicks: number
) {
  if (entries.some((e) => e.id === command.id)) return { accepted: true, entry: null };
  if (command.event.kind === "draw" || command.event.kind === "retry") return { accepted: false, entry: null };
  const next = Math.max(tick + 1, (entries.at(-1)?.event.tick ?? 0) + 1);
  if (next > maxTicks || next > tick + 4 || entries.length >= MAX_INPUTS)
    return { accepted: false, entry: null };
  return {
    accepted: true,
    entry: { id: command.id, event: { ...command.event, tick: next, actor: role } },
  };
}
