import { z } from "zod";
export const SCENE = 18;
export const events = [
  "Left",
  "Right",
  "Up",
  "Down",
  "Wait",
  "Tap 1",
  "Tap 2",
  "Tap 3",
  "Tap 4",
  "Tap 5",
  "Tap 6",
  "Every turn",
] as const;
export const shapes = ["☀", "☾", "♥", "♣", "★", "◆", "✿", "●"] as const;
export const actions = ["Set", "Add", "Subtract", "Reflect", "Random", "Win"] as const;
export const checks = ["Always", "=", "≠", "<", ">", "≤", "≥"] as const;
const int = (min: number, max: number) => z.number().int().min(min).max(max);
const rule = z
  .object({
    event: z.enum(events),
    when: z.enum(checks),
    left: int(0, 15),
    right: int(-50, 50),
    op: z.enum(actions),
    target: int(0, 14),
    source: int(-1, 15),
    amount: int(-50, 50),
    delay: int(0, 5),
  })
  .strict();
export const sceneSchema = z
  .object({
    version: z.literal(1),
    instructions: z.string().trim().min(1).max(140),
    objects: z
      .array(
        z
          .object({
            name: z.string().trim().min(1).max(16),
            shape: z.enum(shapes),
            x: int(0, 4),
            y: int(0, 4),
          })
          .strict()
      )
      .min(1)
      .max(6),
    vars: z.array(int(-50, 50)).length(3),
    rules: z.array(rule).max(24),
  })
  .strict();
export const proofsSchema = z.array(z.array(int(0, 10)).max(32)).length(5);
export type Scene = z.infer<typeof sceneSchema>;
export type Rule = z.infer<typeof rule>;
export const newRule: Rule = {
  event: "Right",
  when: "Always",
  left: 0,
  right: 0,
  op: "Add",
  target: 0,
  source: -1,
  amount: 1,
  delay: 0,
};
export function fields(s: Scene) {
  return [
    ...s.objects.flatMap((o, i) =>
      ["x", "y"].map((axis, k) => ({ id: 2 * i + k, label: i + 1 + " " + o.name + " " + axis }))
    ),
    ...["A", "B", "C", "Turn"].map((label, i) => ({ id: 12 + i, label })),
  ];
}
export function structuralError(s: Scene) {
  if (!sceneSchema.safeParse(s).success)
    return "Check object names, instructions and numeric ranges.";
  const ids = fields(s).map((f) => f.id);
  const bad = s.rules.findIndex(
    (r) =>
      !ids.includes(r.left) ||
      !ids.includes(r.target) ||
      (r.source !== -1 && !ids.includes(r.source)) ||
      (r.event.startsWith("Tap") && events.indexOf(r.event) >= 5 + s.objects.length)
  );
  return bad < 0 ? "" : "Rule " + (bad + 1) + " refers to a missing object.";
}
export type SceneGame = { scene?: Scene; proofs?: number[][]; seed: number };
type Task = { at: number; index: number; value: number };
export function replay(s: Scene, seed: number, inputs: number[]) {
  const v = Array<number>(16).fill(0);
  s.objects.forEach((o, i) => {
    v[2 * i] = o.x;
    v[2 * i + 1] = o.y;
  });
  v.splice(12, 3, ...s.vars);
  let queue: Task[] = [],
    outcome: number | null = null,
    random = seed >>> 0;
  const trace: string[] = [];
  function apply(task: Task) {
    const r = s.rules[task.index]!,
      n = task.value,
      k = r.target;
    trace.push("#" + (task.index + 1) + " " + r.op);
    if (r.op === "Win") {
      if (n >= 0 && n < 5) outcome = n;
      return;
    }
    let value = n;
    if (r.op === "Add") value = v[k]! + n;
    if (r.op === "Subtract") value = v[k]! - n;
    if (r.op === "Reflect") value = 4 - n;
    if (r.op === "Random") {
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
      value = random % (Math.abs(n) + 1);
    }
    v[k] = k < 12 ? ((value % 5) + 5) % 5 : Math.max(-99, Math.min(99, value));
  }
  const snapshot = (valid: boolean) => ({
    valid,
    v,
    outcome: valid ? outcome : null,
    queue,
    trace,
  });
  if (inputs.length > 32) return snapshot(false);
  for (const input of inputs) {
    if (
      outcome !== null ||
      !Number.isInteger(input) ||
      input < 0 ||
      input >= 5 + s.objects.length ||
      !s.rules.some((r) => r.event === events[input] || r.event === "Every turn")
    )
      return snapshot(false);
    v[15] = v[15]! + 1;
    trace.length = 0;
    for (const t of queue) if (t.at === v[15] && outcome === null) apply(t);
    queue = queue.filter((t) => t.at > v[15]!);
    for (const [index, r] of s.rules.entries()) {
      if (outcome !== null) break;
      if (r.event !== events[input] && r.event !== "Every turn") continue;
      const a = v[r.left]!,
        b = r.right;
      if (![true, a === b, a !== b, a < b, a > b, a <= b, a >= b][checks.indexOf(r.when)]) continue;
      const task = {
        index,
        at: v[15]! + r.delay,
        value: r.source === -1 ? r.amount : v[r.source]!,
      };
      if (r.delay) {
        queue.push(task);
        trace.push("#" + (index + 1) + " queued");
      } else apply(task);
    }
  }
  return snapshot(true);
}
export function sceneError(g: SceneGame) {
  if (!g.scene) return "Missing scene.";
  const err = structuralError(g.scene);
  if (err) return err;
  if (!proofsSchema.safeParse(g.proofs).success) return "Record five wins.";
  const i = g.proofs!.findIndex((p, i) => replay(g.scene!, g.seed, p).outcome !== i);
  return i < 0 ? "" : "Record a valid win for stamp " + (i + 1) + ".";
}
export function publicGame<T extends { proofs?: number[][] }>(game: T) {
  if (!game?.proofs) return game;
  const copy = { ...game };
  delete copy.proofs;
  return copy;
}

export const sceneProject = z
  .object({
    kind: z.literal(SCENE),
    scene: sceneSchema,
    proofs: proofsSchema,
    title: z.string().max(45),
    hint: z.string().max(120),
    seed: int(0, 65535),
    goal: int(15, 45),
    art: int(0, 4),
    level: int(1, 3),
  })
  .strict()
  .refine((g) => !structuralError(g.scene));
