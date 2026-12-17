import { z } from "zod";
export const FLOW = 17;
export const blocks = {
  start: "Choose a stamp",
  shift: "Move",
  mirror: "Reflect",
  fork: "Split paths",
  pick: "Find the stamp",
  echo: "Remember",
  lights: "Switchboard",
  end: "Finish",
};
const id = z.number().int().min(0).max(9999);
const point = z.number().int().min(0).max(2600);
export const graphSchema = z
  .object({
    version: z.literal(1),
    nodes: z
      .array(
        z
          .object({
            id,
            x: point,
            y: point,
            op: z.enum(["start", "shift", "mirror", "fork", "pick", "echo", "lights", "end"]),
            n: z.number().int().min(1).max(4),
            next: id.optional(),
            alt: id.optional(),
          })
          .strict()
      )
      .min(1)
      .max(20),
  })
  .strict();
export type Graph = z.infer<typeof graphSchema>;
export type Block = Graph["nodes"][number];
export const challenge = (b: Block) => b.op === "pick" || b.op === "echo" || b.op === "lights";
export function graphError(graph: Graph) {
  const parsed = graphSchema.safeParse(graph);
  if (!parsed.success) return "Use 1 to 20 valid blocks.";
  const nodes = parsed.data.nodes;
  const map = new Map(nodes.map((b) => [b.id, b]));
  if (map.size !== nodes.length) return "Block IDs must be unique.";
  const roots = nodes.filter((b) => b.op === "start");
  if (roots.length !== 1) return "Use exactly one start.";
  for (const b of nodes) {
    const name = "#" + b.id + " " + blocks[b.op];
    if (b.op !== "fork" && b.alt !== undefined) return name + " has an extra wire.";
    if (b.op === "end") {
      if (b.next !== undefined) return name + " cannot have outputs.";
      continue;
    }
    if (b.next === undefined || !map.has(b.next)) return "Connect " + name + " to another block.";
    if (b.op === "fork" && (b.alt === undefined || !map.has(b.alt) || b.alt === b.next))
      return "Connect both paths on " + name + " to different blocks.";
  }
  const visited = new Set<number>();
  for (let route = 0; route < 5; route++) {
    let b = roots[0]!,
      rounds = 0,
      pending = false;
    const path = new Set<number>();
    while (true) {
      if (path.has(b.id)) return "Loop at #" + b.id + ". Connect it forward.";
      visited.add(b.id);
      path.add(b.id);
      if (b.op === "end") break;
      if (b.op === "shift" || b.op === "mirror") pending = true;
      if (pending && b.op === "echo")
        return "Use Find or Switchboard after moving, before Remember.";
      if (challenge(b)) {
        rounds++;
        pending = false;
      }
      b = map.get((b.op === "fork" && route >= b.n ? b.alt : b.next)!)!;
    }
    if (pending) return "Add Find or Switchboard after the last move.";
    if (!rounds) return "Stamp " + (route + 1) + " needs a challenge before Finish.";
    if (rounds > 5) return "Use at most five challenges per path.";
  }
  const orphan = nodes.find((b) => !visited.has(b.id));
  if (orphan) return "Block #" + orphan.id + " is unreachable. Rewire or delete it.";
  return "";
}
type Board = { right: number[]; salt: number[]; game?: { graph?: Graph; seed: number } };
export type Round = {
  op: Block["op"];
  from: number;
  rules: string[];
  answer: number[];
  mask: number[];
};
export function rounds(p: Board, route: number): Round[] {
  const graph = p.game?.graph;
  if (!graph || !Number.isInteger(route) || route < 0 || route > 4) return [];
  const result: Round[] = [];
  let b = graph.nodes.find((t) => t.op === "start"),
    pos = p.right.indexOf(route),
    from = pos,
    rules: string[] = [];
  for (let step = 0; b && step < 20; step++) {
    const { op, n, next, alt }: Block = b;
    if (op === "end") return result;
    if (op === "shift") {
      rules.push("Move " + n + " right, wrapping around.");
      pos = (pos + n) % 5;
    }
    if (op === "mirror") {
      rules.push("Reflect across the centre.");
      pos = 4 - pos;
    }
    if (challenge(b)) {
      const offset = (p.salt[step] ?? 0) + (p.game?.seed ?? 0);
      const mask = Array.from({ length: n }, (_, i) => (pos + i) % 5);
      const answer =
        op === "pick"
          ? [pos]
          : op === "echo"
            ? Array.from({ length: n + 1 }, (_, i) =>
                i === 0 ? pos : (pos + offset + p.salt[(i + step) % 24]! + i) % 5
              )
            : mask.slice().sort((a, b) => a - b);
      result.push({ op, from, rules, answer, mask });
      rules = [];
      from = pos;
    }
    const target: number | undefined = op === "fork" && route >= n ? alt : next;
    b = graph.nodes.find((t) => t.id === target);
  }
  return [];
}
export function flowProof(p: Board, route: number) {
  const steps = rounds(p, route);
  return steps.length ? [route, ...steps.flatMap((s) => s.answer)] : [];
}
export function solveFlow(p: Board, v: number[]) {
  const route = v[0] ?? -1;
  const proof = flowProof(p, route);
  return proof.length && proof.length === v.length && proof.every((a, i) => a === v[i])
    ? route
    : null;
}

export const projectFile = z
  .object({
    kind: z.literal(FLOW),
    graph: graphSchema,
    title: z.string().max(45),
    hint: z.string().max(120),
    goal: z.number().int().min(15).max(45),
    level: z.number().int().min(1).max(3),
    seed: z.number().int().min(0).max(65535),
    art: z.number().int().min(0).max(4),
  })
  .strict();
