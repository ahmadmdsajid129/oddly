import { z } from "zod";
import { DUO_GLYPHS, DUO_KINDS, DUO_LABELS, duoPuzzle, shortestCircuit } from "../duo";
import { FLOW, flowProof, graphSchema, graphError } from "../flow";
import { SCENE, sceneSchema, structuralError, proofsSchema as turnProofs } from "../scene";
import { ink, lab, marks, mirror, puzzle, shifts, solve, tilt, type Puzzle } from "../tickets";
import {
  expr,
  input,
  literal,
  newObject,
  newProject,
  newRule,
  newScene,
  variable,
  type EngineAction,
  type EngineProject,
  type EngineScene,
} from "./schema";

const hiddenFile = z
  .object({
    kind: z.number().int().min(0).max(SCENE),
    title: z.string().trim().min(1).max(45),
    hint: z.string().max(120),
    seed: z.number().int().min(0).max(65535),
    goal: z.number().int().min(15).max(45),
    level: z.number().int().min(1).max(3),
    art: z.number().int().min(0).max(4),
    graph: graphSchema.optional(),
    scene: sceneSchema.optional(),
    proofs: turnProofs.optional(),
  })
  .strict();

const set = (id: string, n: number): EngineAction => ({
  kind: "set",
  target: variable(id),
  value: expr(literal(n)),
});
const finish = (outcome: number): EngineAction => ({
  kind: "finish",
  win: true,
  score: literal(100),
  outcome: literal(outcome),
});
const equals = (id: string, n: number) => ({
  kind: "compare" as const,
  left: variable(id),
  op: "eq" as const,
  right: literal(n),
});
function base(name: string, description: string) {
  const p = newProject();
  p.name = name;
  p.description = description;
  p.maxTicks = 1200;
  p.variables = [{ id: "progress", name: "Input step", initial: 0 }];
  return p;
}
function sequence(
  name: string,
  title: string,
  labels: string[],
  answers: number[],
  outcome: number
) {
  const s = newScene(name);
  s.name = title;
  s.instructions =
    "Follow the imported route. The numbered steps advance when you select its next symbol.";
  labels.forEach((label, i) => {
    s.objects.push({
      ...newObject("pick" + i, "button"),
      name: label,
      label,
      x: 105 + (i % 5) * 147,
      y: 225 + Math.floor(i / 5) * 100,
      width: 134,
      height: 65,
      fill: "lavender",
    });
  });
  answers.forEach((value, i) => {
    s.rules.push({
      ...newRule("step" + i),
      target: "pick" + value,
      conditions: [equals("progress", i)],
      actions: [i === answers.length - 1 ? finish(outcome) : set("progress", i + 1)],
    });
  });
  // The original proof is visible on the practice sheet. Every step remains separately editable.
  s.objects.push({
    ...newObject("route", "text"),
    name: "Route guide",
    label: answers
      .map((a) => labels[a])
      .join(" · ")
      .slice(0, 100),
    x: 400,
    y: 110,
    width: 760,
    height: 60,
    interactive: false,
  });
  return s;
}
function recipeProof(board: Puzzle, stamp: number): number[] {
  const kind = board.game!.kind,
    a = board.left.indexOf(stamp);
  switch (kind) {
    case 0:
      return [a, ...[0, 1, 2, 3].map((i) => (4 - tilt(board, stamp, i)) % 4)];
    case 1:
      return [a, board.right.indexOf(stamp), a];
    case 2:
      return [a, ...ink(board, stamp)];
    case 3:
      return [a, ...[1, 2, 3, 4, 5].map((i) => (a + 2 * i) % 5)];
    case 4:
      for (let x = 0; x < 4; x++)
        for (let y = x + 1; y < 4; y++)
          if (mirror(board, a, x) === mirror(board, a, y)) return [a, x, y];
      break;
    case 5:
      return [a, board.right.indexOf(stamp)];
    case 6: {
      const [x, y] = shifts(board);
      const b = (a + x!) % 5;
      return [a, b, (b + y!) % 5];
    }
    case 8:
      return [stamp * 20 + 10, 50];
    case 14:
      return [
        a,
        ...Array.from({ length: 24 }, (_, i) => (i / 23) * Math.PI * 2).flatMap((t) => [
          Math.round(50 + 33 * Math.cos(t)),
          Math.round(50 + 33 * Math.sin(t)),
        ]),
      ];
    case 15:
      return [a, 10, 15, 30, 32, 50, 18, 70, 37, 90, 24];
    case FLOW:
      return flowProof(board, stamp);
    case SCENE:
      return board.game?.proofs?.find((v) => solve(board, v) === stamp) ?? [];
    default: {
      const data = lab(board, a);
      return [
        a,
        kind === 9
          ? data.hidden
          : kind === 13
            ? (data.start + data.step * 4) % 5
            : kind === 16
              ? 30 + data.answer * 10
              : data.answer,
      ];
    }
  }
  return [];
}
/** Import documented Hidden Twin project files into five editable practice routes. */
export function adaptHiddenTwin(value: unknown): EngineProject {
  const game = hiddenFile.parse(value);
  if (game.kind === 7) throw Error("The retired Mind Flip recipe has no verifier to import.");
  if (game.kind === FLOW && (!game.graph || graphError(game.graph)))
    throw Error("Finish wiring the Hidden Twin graph before importing.");
  if (game.kind === SCENE && (!game.scene || structuralError(game.scene)))
    throw Error("Fix the Hidden Twin scene before importing.");
  const salt = Array.from(
    { length: 24 },
    (_, i) => ((i + 1) * (game.seed + 97) + i * i * 11) % 256
  );
  const board = { ...puzzle(0, salt), game },
    p = base(game.title, "Editable practice routes from a Hidden Twin edition.");
  p.seed = game.seed;
  const menu = newScene("stamps");
  menu.name = "Choose a stamp";
  menu.instructions = game.hint || "Pick one of the five imported practice routes.";
  p.entry = menu.id;
  p.scenes = [menu];
  for (let stamp = 0; stamp < 5; stamp++) {
    const proof = recipeProof(board, stamp);
    if (!proof.length || solve(board, proof) !== stamp)
      throw Error("Import requires one validated Hidden Twin route per stamp.");
    const labels =
      game.kind === SCENE
        ? [
            "Left",
            "Right",
            "Up",
            "Down",
            "Wait",
            ...game.scene!.objects.map((o) => "Tap " + o.name),
          ]
        : proof.map(String);
    const choices = [...new Set(labels)];
    const s = sequence(
      "stamp" + stamp,
      marks[stamp]!,
      choices,
      game.kind === SCENE ? proof : proof.map((v) => choices.indexOf(String(v))),
      stamp
    );
    if (s.rules.length > 32) {
      // Preserve the whole source stroke as a drawing and let editors add their own input rules.
      const original = proof.slice(1);
      const points: Array<[number, number]> = [];
      for (let i = 0; i < original.length - 1; i += 2)
        points.push([original[i]! * 8, original[i + 1]! * 5]);
      p.assets.push({
        id: "ink" + stamp,
        kind: "path",
        name: marks[stamp] + " path",
        points,
        closed: true,
        smooth: true,
      });
      s.objects = [
        {
          ...newObject("ink", "path"),
          asset: "ink" + stamp,
          x: 400,
          y: 235,
          width: 540,
          height: 300,
          fill: "lavender",
          interactive: false,
        },
        {
          ...newObject("stamp", "button"),
          label: "Stamp",
          x: 400,
          y: 440,
          width: 150,
          height: 55,
          fill: "mint",
        },
      ];
      s.instructions = "Trace the imported stroke, then stamp your practice route.";
      s.rules = [{ ...newRule("done"), target: "stamp", actions: [finish(stamp)] }];
    }
    p.scenes.push(s);
    const id = "open" + stamp;
    menu.objects.push({
      ...newObject(id, "button"),
      label: marks[stamp]!,
      name: marks[stamp]!,
      x: 105 + 147 * stamp,
      y: 265,
      width: 125,
      height: 65,
      fill: "sun",
    });
    menu.rules.push({ ...newRule(id), target: id, actions: [{ kind: "scene", scene: s.id }] });
  }
  return p;
}

const duoFile = z
  .object({
    game: z.literal("duo"),
    kind: z.enum(DUO_KINDS),
    seed: z.number().int().min(0).max(4294967295),
  })
  .strict();
/** Import a real Duo recipe with separate editable boards for the two roles. */
export function adaptDuoChallenge(value: unknown): EngineProject {
  const file = duoFile.parse(value),
    data = duoPuzzle(file.kind, file.seed),
    p = base(
      DUO_LABELS[file.kind],
      "Two editable Workshop halves generated from a Daily Duo recipe."
    );
  p.seed = file.seed & 0x7fffffff;
  p.mode = "duo";
  const gate = newScene("roles");
  gate.instructions = "Open the board for your role.";
  p.entry = gate.id;
  p.scenes = [gate];
  for (let role = 0; role < 2; role++) {
    const id = "half" + role;
    let s: EngineScene;
    if (data.kind === "circuit") {
      const part = data.parts[role]!,
        path = shortestCircuit(part);
      s = sequence(
        id,
        "Paper circuit",
        Array.from({ length: 20 }, (_, i) => String(i + 1)),
        path,
        0
      );
      s.instructions = "Trace the imported route through the open cells in order.";
      s.objects = s.objects
        .filter((o) => o.id !== "route")
        .map((o, i) => ({
          ...o,
          x: 225 + (i % 4) * 115,
          y: 80 + Math.floor(i / 4) * 83,
          fill: part.blocked.includes(i) ? "coral" : path.includes(i) ? "mint" : "paper",
          interactive: !part.blocked.includes(i),
        }));
    } else if (data.kind === "mirror") {
      s = sequence(id, "Mirror message", [...DUO_GLYPHS], data.targets[role]!, 0);
      s.instructions =
        role === 0
          ? "Recreate your paper pattern."
          : "Use the reflected pattern to complete your half.";
    } else if (data.kind === "rule") {
      const part = data.parts[role]!;
      s = sequence(
        id,
        "One missing rule",
        part.options.map(String),
        [part.options.indexOf(data.targets[role]!)],
        0
      );
      s.objects = s.objects.filter((o) => o.id !== "route");
      s.instructions = part.sequence.map((v) => v ?? "?").join(" · ") + " — " + part.clue;
    } else {
      const prompts = data.parts[role]!.prompts;
      s = newScene(id);
      s.name = "Word relay";
      s.instructions = "Choose one word for each prompt.";
      prompts.forEach((prompt, i) => {
        s.objects.push({
          ...newObject("prompt" + i, "text"),
          label: prompt.label.slice(0, 100),
          x: 85,
          y: 55 + 95 * i,
          width: 165,
          height: 50,
          interactive: false,
        });
        prompt.choices.forEach((word, j) => {
          const target = "word" + i + "_" + j;
          s.objects.push({
            ...newObject(target, "button"),
            label: word,
            x: 230 + 98 * j,
            y: 55 + 95 * i,
            width: 92,
            height: 63,
            fill: "lavender",
          });
          s.rules.push({
            ...newRule(target),
            target,
            conditions: [equals("progress", i)],
            actions: [i === prompts.length - 1 ? finish(j) : set("progress", i + 1)],
          });
        });
      });
    }
    p.scenes.push(s);
    gate.rules.push({
      ...newRule("role" + role, "enter"),
      conditions: [{ kind: "compare", left: input("role"), op: "eq", right: literal(role) }],
      actions: [{ kind: "scene", scene: id }],
    });
  }
  return p;
}
