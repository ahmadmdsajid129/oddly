// Duo challenge engine v1. Seeds and both halves stay on the server until a shared reveal.
import { gameRandom } from "./daily-games";
export const DUO_VERSION = 1;
export const DUO_KINDS = ["circuit", "mirror", "rule", "words"] as const;
export type DuoKind = (typeof DUO_KINDS)[number];
export const DUO_LABELS: Record<DuoKind, string> = {
  circuit: "Paper Circuit",
  mirror: "Mirror Message",
  rule: "One Missing Rule",
  words: "Twin Word Relay",
};
export const DUO_SYMBOLS = ["Circle", "Star", "Diamond", "Heart", "Moon"] as const;
export const DUO_GLYPHS = ["●", "✦", "◆", "♥", "☾"] as const;
export const CIRCUIT_WIDTH = 4,
  CIRCUIT_HEIGHT = 5;
export type CircuitPart = { kind: "circuit"; blocked: number[]; start: number; end: number };
export type MirrorPart = { kind: "mirror"; reference?: number[]; clues?: string[] };
export type RulePart = {
  kind: "rule";
  sequence: (number | null)[];
  slot: number;
  options: number[];
  clue: string;
};
export type WordPart = { kind: "words"; prompts: { label: string; choices: string[] }[] };
export type DuoPart = CircuitPart | MirrorPart | RulePart | WordPart;
export type DuoInput = number[];
export type DuoPuzzle =
  | { kind: "circuit"; parts: [CircuitPart, CircuitPart] }
  | { kind: "mirror"; parts: [MirrorPart, MirrorPart]; targets: [number[], number[]] }
  | {
      kind: "rule";
      parts: [RulePart, RulePart];
      sequence: number[];
      targets: [number, number];
      explanation: string;
    }
  | { kind: "words"; parts: [WordPart, WordPart] };
export type DuoResult =
  | {
      kind: "circuit";
      score: number;
      parts: [CircuitPart, CircuitPart];
      paths: [number[], number[]];
      shortest: [number, number];
    }
  | {
      kind: "mirror";
      score: number;
      targets: [number[], number[]];
      picks: [number[], number[]];
      matches: number;
    }
  | {
      kind: "rule";
      score: number;
      sequence: number[];
      targets: [number, number];
      picks: [number, number];
      explanation: string;
    }
  | {
      kind: "words";
      score: number;
      rounds: { prompt: string; left: string; right: string; matched: boolean }[];
      matches: number;
    };
export function duoKind(day: number): DuoKind {
  return DUO_KINDS[((day % 4) + 4) % 4]!;
}
function shuffle<T>(items: T[], random: ReturnType<typeof gameRandom>) {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = random(0, i);
    [list[i], list[j]] = [list[j]!, list[i]!];
  }
  return list;
}
export function adjacent(a: number, b: number) {
  return (
    Math.abs((a % CIRCUIT_WIDTH) - (b % CIRCUIT_WIDTH)) +
      Math.abs(Math.floor(a / CIRCUIT_WIDTH) - Math.floor(b / CIRCUIT_WIDTH)) ===
    1
  );
}
function circuit(random: ReturnType<typeof gameRandom>, from: number, to: number): CircuitPart {
  const start = from * CIRCUIT_WIDTH,
    end = to * CIRCUIT_WIDTH + CIRCUIT_WIDTH - 1;
  const safe = new Set<number>([start]);
  let row = from;
  for (let col = 0; col < CIRCUIT_WIDTH; col++) {
    const target = col === CIRCUIT_WIDTH - 1 ? to : random(0, CIRCUIT_HEIGHT - 1);
    while (row !== target) {
      row += Math.sign(target - row);
      safe.add(row * CIRCUIT_WIDTH + col);
    }
    if (col < CIRCUIT_WIDTH - 1) safe.add(row * CIRCUIT_WIDTH + col + 1);
  }
  const blocked = Array.from({ length: CIRCUIT_WIDTH * CIRCUIT_HEIGHT }, (_, i) => i).filter(
    (i) => !safe.has(i) && random(0, 9) < 7
  );
  return { kind: "circuit", blocked, start, end };
}
export function shortestCircuit(part: CircuitPart): number[] {
  const blocked = new Set(part.blocked),
    queue = [part.start],
    parent = new Map<number, number | null>([[part.start, null]]);
  for (let k = 0; k < queue.length; k++) {
    const cell = queue[k]!;
    if (cell === part.end) break;
    for (const n of [cell - 1, cell + 1, cell - CIRCUIT_WIDTH, cell + CIRCUIT_WIDTH]) {
      if (
        n >= 0 &&
        n < CIRCUIT_WIDTH * CIRCUIT_HEIGHT &&
        adjacent(cell, n) &&
        !blocked.has(n) &&
        !parent.has(n)
      ) {
        parent.set(n, cell);
        queue.push(n);
      }
    }
  }
  if (!parent.has(part.end)) return [];
  const path: number[] = [];
  let n: number | null = part.end;
  while (n !== null) {
    path.push(n);
    n = parent.get(n) ?? null;
  }
  return path.reverse();
}
export function validCircuit(part: CircuitPart, path: number[]) {
  return (
    path.length >= 2 &&
    path.length <= CIRCUIT_WIDTH * CIRCUIT_HEIGHT &&
    path[0] === part.start &&
    path.at(-1) === part.end &&
    new Set(path).size === path.length &&
    path.every(
      (cell, i) =>
        Number.isInteger(cell) &&
        cell >= 0 &&
        cell < CIRCUIT_WIDTH * CIRCUIT_HEIGHT &&
        !part.blocked.includes(cell) &&
        (i === 0 || adjacent(path[i - 1]!, cell))
    )
  );
}
const decks = [
  { label: "A rainy afternoon", choices: ["Tea", "Book", "Window", "Cloud", "Music", "Blanket"] },
  { label: "A tiny adventure", choices: ["Train", "Map", "Forest", "Boat", "Island", "Kite"] },
  { label: "A good morning", choices: ["Sun", "Coffee", "Toast", "Bird", "Garden", "Radio"] },
  { label: "Something mysterious", choices: ["Key", "Moon", "Door", "Fog", "Clock", "Mirror"] },
  {
    label: "A perfect snack",
    choices: ["Pizza", "Mango", "Toast", "Cookie", "Popcorn", "Noodles"],
  },
  {
    label: "A pocket treasure",
    choices: ["Shell", "Coin", "Ticket", "Pebble", "Button", "Feather"],
  },
  {
    label: "A weekend escape",
    choices: ["Beach", "Mountains", "Library", "Market", "Cinema", "Park"],
  },
  { label: "A quiet evening", choices: ["Lamp", "Candle", "Notebook", "Rain", "Vinyl", "Stars"] },
  {
    label: "A little joy",
    choices: ["Smile", "Bubbles", "Rainbow", "Flowers", "Cake", "Confetti"],
  },
  {
    label: "An imaginary home",
    choices: ["Treehouse", "Cabin", "Lighthouse", "Castle", "Tent", "Cottage"],
  },
  {
    label: "A desk companion",
    choices: ["Pencil", "Plant", "Mug", "Sticker", "Puzzle", "Postcard"],
  },
  { label: "A magical creature", choices: ["Fox", "Owl", "Dragon", "Cat", "Rabbit", "Frog"] },
  { label: "A sound you love", choices: ["Waves", "Rain", "Wind", "Laughter", "Piano", "Fire"] },
  { label: "A color memory", choices: ["Mint", "Coral", "Violet", "Gold", "Sky", "Rose"] },
  { label: "A nature walk", choices: ["Leaf", "Moss", "River", "Butterfly", "Stone", "Pine"] },
  {
    label: "A little celebration",
    choices: ["Balloon", "Ribbon", "Cake", "Confetti", "Dance", "Music"],
  },
  { label: "A secret message", choices: ["Letter", "Stamp", "Heart", "Paper", "Signal", "Star"] },
  { label: "A small comfort", choices: ["Pillow", "Sweater", "Soup", "Candle", "Tea", "Hug"] },
];
export function duoPuzzle(kind: DuoKind, seed: number): DuoPuzzle {
  const random = gameRandom(seed);
  if (kind === "circuit") {
    const seam = random(1, 3);
    return {
      kind,
      parts: [circuit(random, random(0, 4), seam), circuit(random, seam, random(0, 4))],
    };
  }
  if (kind === "mirror") {
    const left = Array.from({ length: 6 }, () => random(0, 4)),
      right = [left[2]!, left[1]!, left[0]!, left[5]!, left[4]!, left[3]!];
    const clues = right.map(
      (v, i) =>
        `${i < 3 ? "Top" : "Bottom"} ${["left", "middle", "right"][i % 3]}: ${DUO_SYMBOLS[v]}`
    );
    return {
      kind,
      parts: [
        { kind, reference: left },
        { kind, clues: shuffle(clues, random) },
      ],
      targets: [left, right],
    };
  }
  if (kind === "rule") {
    const first = random(1, 7),
      step = random(2, 6),
      mode = random(0, 3),
      second = random(2, 5),
      sequence = [first];
    for (let i = 1; i < 8; i++) {
      const prev = sequence[i - 1]!;
      sequence.push(
        mode === 0
          ? prev + step
          : mode === 1
            ? prev + step + i - 1
            : mode === 2
              ? prev + (i % 2 ? step : second)
              : prev * 2
      );
    }
    const explanation = [
      `Add ${step} each time.`,
      `Start by adding ${step}, then increase the gap by one each time.`,
      `Alternate adding ${step} and ${second}.`,
      `Double each number.`,
    ][mode]!;
    const hints = [
      ["Look at the gaps between the numbers.", "The same jump works each time."],
      ["Compare how each jump changes.", "The gaps grow by exactly one."],
      ["Notice alternating jumps.", "Every other jump repeats."],
      ["Think about multiplying.", "Each number is twice the previous one."],
    ][mode]!;
    const targets: [number, number] = [sequence[2]!, sequence[6]!];
    const parts = [0, 1].map((side) => {
      const slice = side ? sequence.slice(3) : sequence.slice(0, 5);
      const slot = side ? 3 : 2;
      const target = targets[side]!;
      const pool = Array.from(
        new Set([target, Math.max(0, target - 1), target + 1, target + step, target + 2])
      );
      return {
        kind,
        sequence: slice.map((v, i) => (i === slot ? null : v)),
        slot,
        options: shuffle(pool, random),
        clue: hints[side]!,
      } as RulePart;
    }) as [RulePart, RulePart];
    return { kind, parts, sequence, targets, explanation };
  }
  const prompts = shuffle(decks, random)
    .slice(0, 5)
    .map((p) => ({ label: p.label, choices: shuffle(p.choices, random) }));
  return {
    kind,
    parts: [
      { kind, prompts },
      { kind, prompts },
    ],
  };
}
export function validDuoInput(part: DuoPart, input: DuoInput) {
  if (!Array.isArray(input) || !input.every(Number.isInteger)) return false;
  if (part.kind === "circuit") return validCircuit(part, input);
  if (part.kind === "mirror")
    return input.length === 6 && input.every((n) => n >= 0 && n < DUO_SYMBOLS.length);
  if (part.kind === "rule") return input.length === 1 && part.options.includes(input[0]!);
  return input.length === 5 && input.every((n, i) => n >= 0 && n < part.prompts[i]!.choices.length);
}
export function duoResult(puzzle: DuoPuzzle, a: DuoInput, b: DuoInput): DuoResult | null {
  if (!validDuoInput(puzzle.parts[0], a) || !validDuoInput(puzzle.parts[1], b)) return null;
  if (puzzle.kind === "circuit") {
    const shortest: [number, number] = [
      shortestCircuit(puzzle.parts[0]).length,
      shortestCircuit(puzzle.parts[1]).length,
    ];
    return {
      kind: puzzle.kind,
      score: Math.round(50 * (shortest[0] / a.length + shortest[1] / b.length)),
      parts: puzzle.parts,
      paths: [a, b],
      shortest,
    };
  }
  if (puzzle.kind === "mirror") {
    const matches =
      a.filter((v, i) => v === puzzle.targets[0][i]).length +
      b.filter((v, i) => v === puzzle.targets[1][i]).length;
    return {
      kind: puzzle.kind,
      score: Math.round((matches / 12) * 100),
      targets: puzzle.targets,
      picks: [a, b],
      matches,
    };
  }
  if (puzzle.kind === "rule") {
    const matches = Number(a[0] === puzzle.targets[0]) + Number(b[0] === puzzle.targets[1]);
    return {
      kind: puzzle.kind,
      score: 50 * matches,
      sequence: puzzle.sequence,
      targets: puzzle.targets,
      picks: [a[0]!, b[0]!],
      explanation: puzzle.explanation,
    };
  }
  const rounds = puzzle.parts[0].prompts.map((p, i) => {
    const left = p.choices[a[i]!]!,
      right = p.choices[b[i]!]!;
    return {
      prompt: p.label,
      left,
      right,
      matched: left.normalize("NFKC").toLowerCase() === right.normalize("NFKC").toLowerCase(),
    };
  });
  const matches = rounds.filter((r) => r.matched).length;
  return { kind: puzzle.kind, score: matches * 20, rounds, matches };
}
