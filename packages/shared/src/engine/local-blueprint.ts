import { z } from "zod";
import {
  expr,
  literal,
  newObject,
  newProject,
  newRule,
  newScene,
  property,
  variable,
  type EngineAction,
  type EngineInput,
  type EngineObject,
  type EngineProject,
  type EngineProof,
} from "./schema";
import { validateProject } from "./runtime";

const kinds = ["choice", "sequence", "memory", "maze"] as const;
const symbols = ["Sun", "Moon", "Star", "Leaf", "Cloud"];
const blueprint = z
  .object({
    title: z.string().trim().min(2).max(60),
    description: z.string().trim().min(2).max(180),
    rounds: z
      .array(
        z
          .object({
            kind: z.enum(kinds),
            prompt: z.string().trim().min(2).max(170),
            options: z.array(z.string().trim().min(1).max(26)).max(5),
            answer: z.array(z.number().int().min(0).max(4)).max(5),
            grid: z.array(z.string().regex(/^[.#ST]{3}$/)).max(3),
          })
          .strict()
      )
      .min(1)
      .max(4),
  })
  .strict();

// Compact, constrained data contract for small local models.
export const localBlueprintFormat = {
  type: "object",
  additionalProperties: false,
  required: ["title", "description", "rounds"],
  properties: {
    title: { type: "string", minLength: 2, maxLength: 60 },
    description: { type: "string", minLength: 2, maxLength: 180 },
    rounds: {
      type: "array",
      minItems: 1,
      maxItems: 4,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["kind", "prompt", "options", "answer", "grid"],
        properties: {
          kind: { type: "string", enum: kinds },
          prompt: { type: "string", minLength: 2, maxLength: 170 },
          options: {
            type: "array",
            maxItems: 5,
            items: { type: "string", minLength: 1, maxLength: 26 },
          },
          answer: {
            type: "array",
            maxItems: 5,
            items: { type: "integer", minimum: 0, maximum: 4 },
          },
          grid: { type: "array", maxItems: 3, items: { type: "string", pattern: "^[.#ST]{3}$" } },
        },
      },
    },
  },
};

const set = (id: string, n: number): EngineAction => ({
  kind: "set",
  target: variable(id),
  value: expr(literal(n)),
});
const at = (id: string, n: number) => ({
  kind: "compare" as const,
  left: variable(id),
  op: "eq" as const,
  right: literal(n),
});
const tap = (o: EngineObject, tick: number): EngineInput => ({ kind: "tap", x: o.x, y: o.y, tick });
const adjacent = (a: number, b: number) =>
  Math.abs((a % 3) - (b % 3)) + Math.abs(Math.floor(a / 3) - Math.floor(b / 3)) === 1;

export function compileLocalBlueprint(value: unknown): {
  document: EngineProject;
  proofs: EngineProof[];
} {
  const data = blueprint.parse(value);
  const document = newProject();
  document.name = data.title;
  document.description = data.description;
  document.maxTicks = 1200;
  document.variables = data.rounds.map((_, i) => ({
    id: "step" + i,
    name: "Round " + (i + 1) + " progress",
    initial: 0,
  }));
  const inputs: EngineInput[] = [];
  let tick = 0;
  document.scenes = data.rounds.map((round, i) => {
    const s = newScene("scene" + (i + 1)),
      key = "step" + i;
    s.name = "Round " + (i + 1);
    s.instructions = round.prompt;
    const complete: EngineAction =
      i === data.rounds.length - 1
        ? { kind: "finish", win: true, score: literal(100), outcome: literal(0) }
        : { kind: "scene", scene: "scene" + (i + 2) };
    if (round.kind === "maze") {
      const cells = round.grid.join("").split("");
      const start = cells.indexOf("S"),
        goal = cells.indexOf("T");
      if (
        cells.length !== 9 ||
        start < 0 ||
        goal < 0 ||
        cells.lastIndexOf("S") !== start ||
        cells.lastIndexOf("T") !== goal
      )
        throw new Error("Each maze needs three rows and exactly one start and target.");
      const neighbours = (n: number) =>
        cells.flatMap((c, m) => (c !== "#" && adjacent(n, m) ? [m] : []));
      const paths = new Map([[start, [] as number[]]]),
        queue = [start];
      for (const pos of queue)
        for (const n of neighbours(pos))
          if (!paths.has(n)) {
            paths.set(n, [...paths.get(pos)!, n]);
            queue.push(n);
          }
      const route = paths.get(goal);
      if (!route) throw new Error("The maze needs an open route to its target.");
      document.variables[i]!.initial = start;
      const tiles = cells.map((c, j) => ({
        ...newObject("tile" + j, "button"),
        name: c === "#" ? "Wall" : "Tile " + (j + 1),
        label: c === "#" ? "Wall" : c === "T" ? "Target" : String(j + 1),
        x: 240 + (j % 3) * 160,
        y: 110 + Math.floor(j / 3) * 135,
        width: 128,
        height: 98,
        fill:
          c === "#" ? ("coral" as const) : c === "T" ? ("mint" as const) : ("lavender" as const),
        interactive: c !== "#",
      }));
      const marker = {
        ...newObject("piece", "ellipse"),
        name: "Player marker",
        x: tiles[start]!.x,
        y: tiles[start]!.y - 34,
        width: 24,
        height: 24,
        fill: "sun" as const,
        layer: 2,
        interactive: false,
      };
      s.objects = [...tiles, marker];
      tiles.forEach((tile, j) => {
        if (!tile.interactive) return;
        for (const from of neighbours(j))
          s.rules.push({
            ...newRule("move" + from + "_" + j),
            target: tile.id,
            conditions: [at(key, from)],
            actions: [j === goal ? complete : set(key, j)],
          });
        s.rules.push({
          ...newRule("mark" + j, "tick"),
          conditions: [at(key, j)],
          actions: [
            { kind: "set", target: property("piece", "x"), value: expr(literal(tile.x)) },
            { kind: "set", target: property("piece", "y"), value: expr(literal(tile.y - 34)) },
          ],
        });
      });
      for (const j of route) inputs.push(tap(tiles[j]!, ++tick));
      return s;
    }
    const { options, answer } = round;
    if (
      options.length < 2 ||
      new Set(options.map((o) => o.toLowerCase())).size !== options.length ||
      answer.length < 1 ||
      answer.some((x) => x >= options.length) ||
      (round.kind === "choice" && answer.length !== 1)
    )
      throw new Error("Each round needs distinct choices and a valid answer.");
    const memory = round.kind === "memory",
      reveal = memory ? 40 : 0;
    const tiles = options.map((label, j) => ({
      ...newObject("option" + j, "button"),
      name: label,
      label,
      x: Math.round(((j + 1) * 800) / (options.length + 1)),
      y: 310,
      width: Math.min(126, Math.floor(740 / (options.length + 1))),
      height: 88,
      fill: "lavender" as const,
      visible: memory ? 0 : 1,
    }));
    s.objects = [...tiles];
    if (memory) {
      s.objects.push({
        ...newObject("clue", "text"),
        name: "Memory clue",
        label: answer
          .map((n) => options[n])
          .join(" · ")
          .slice(0, 100),
        x: 400,
        y: 150,
        width: 720,
        height: 110,
        interactive: false,
      });
      s.timeline.push({ tick: reveal, target: property("clue", "visible"), value: 0 });
      for (const t of tiles)
        s.timeline.push({ tick: reveal, target: property(t.id, "visible"), value: 1 });
    }
    answer.forEach((choice, j) => {
      s.rules.push({
        ...newRule("step" + j),
        target: tiles[choice]!.id,
        conditions: [at(key, j)],
        delay: j === answer.length - 1 ? 0 : 1,
        actions: [j === answer.length - 1 ? complete : set(key, j + 1)],
      });
    });
    // A miss ends a choice round. For a sequence, an out-of-order tap leaves the current step intact.
    if (round.kind === "choice")
      tiles.forEach((t, j) => {
        if (j !== answer[0])
          s.rules.push({
            ...newRule("miss" + j),
            target: t.id,
            actions: [{ kind: "finish", win: false, score: literal(0), outcome: literal(0) }],
          });
      });
    tick += reveal;
    for (const [step, j] of answer.entries()) {
      if (step > 0) tick++;
      inputs.push(tap(tiles[j]!, ++tick));
    }
    return s;
  });
  const proofs = [{ role: 0, ticks: tick, inputs }];
  const result = validateProject(document, proofs);
  if (result.errors.length) throw new Error(result.errors.join(" ").slice(0, 280));
  return { document, proofs };
}

export const localBlueprintExample = {
  title: "Cloud courier",
  description: "Find the clear route through a small cloud bank.",
  rounds: [
    {
      kind: "maze",
      prompt: "Tap adjacent tiles to carry the parcel to the target.",
      options: [],
      answer: [],
      grid: ["S..", ".#.", "..T"],
    },
    {
      kind: "memory",
      prompt: "Remember the delivery stamps in order.",
      options: symbols.slice(0, 3),
      answer: [1, 2, 0],
      grid: [],
    },
  ],
};
