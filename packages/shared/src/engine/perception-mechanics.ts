import type { PaperItem } from "./paper-edition";

type Draw = (limit: number) => number;
type Clue = [prompt: string, answer: string, alternatives: string[], flash?: string];
type Mechanic = { id: string; name: string; clue: (draw: Draw) => Clue };
const symbols = ["◆", "●", "▲", "★"];
const arrows = ["↑", "→", "↓", "←"];
const other = (options: string[], answer: string) => options.filter((option) => option !== answer);
const grid = (cells: string[], width: number) =>
  Array.from({ length: Math.ceil(cells.length / width) }, (_, row) =>
    cells.slice(row * width, (row + 1) * width).join("  ")
  ).join("\n");
function shuffle<T>(values: T[], draw: Draw) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = draw(i + 1);
    [values[i], values[j]] = [values[j]!, values[i]!];
  }
  return values;
}
const choices = (prompt: string, answer: string, options: string[], flash?: string): Clue => [
  prompt,
  answer,
  other(options, answer),
  flash,
];
const numeric = (prompt: string, answer: number, flash?: string): Clue => [
  prompt,
  String(answer),
  [answer - 1, answer + 1, answer + 3].map(String),
  flash,
];
const mechanic = (id: string, name: string, clue: Mechanic["clue"]): Mechanic => ({
  id,
  name,
  clue,
});

const families = [
  [
    mechanic("missing-tile", "Missing tile", (draw) => {
      const s = shuffle([...symbols], draw);
      return choices(
        `Each row uses every symbol once. Fill the blank.\n${grid([...s, s[1]!, s[2]!, "?", s[0]!], 4)}`,
        s[3]!,
        s
      );
    }),
    mechanic("inverse-stamp", "Ink negative", (draw) => {
      const marks = Array.from({ length: 5 }, () => draw(2));
      const line = (m: number[]) => m.map((n) => (n ? "●" : "○")).join(" ");
      const answer = marks.map((n) => 1 - n);
      return [
        `Invert every mark. Filled becomes hollow and hollow becomes filled.\n${line(marks)}`,
        line(answer),
        [0, 1, 3].map((i) => line(answer.map((n, j) => (i === j ? 1 - n : n)))),
      ];
    }),
    mechanic("mirror-fold", "Mirror fold", (draw) => {
      const s = shuffle([...symbols], draw);
      return choices(
        `Fold on the vertical line. Which symbol lands on the question mark?\n${s[0]}  ${s[1]}  ${s[2]}  │  ·  ?  ·`,
        s[1]!,
        s
      );
    }),
    mechanic("crossing-points", "Overprint", (draw) => {
      const a = draw(6),
        b = draw(6);
      const top = Array.from({ length: 6 }, (_, i) => (i === a || i === (a + 2) % 6 ? "●" : "○"));
      const bottom = Array.from({ length: 6 }, (_, i) =>
        i === b || i === (b + 1) % 6 ? "●" : "○"
      );
      return choices(
        `How many columns are filled in both strips?\n${top.join(" ")}\n${bottom.join(" ")}`,
        String(top.filter((x, i) => x === "●" && bottom[i] === x).length),
        ["0", "1", "2", "3"]
      );
    }),
    mechanic("ink-union", "Ink overlay", (draw) => {
      const a = draw(4);
      const marks = [0, 1, 2, 3].map((i) => (i === a || i === (a + 1) % 4 ? "●" : "○"));
      const lower = marks.map((x, i) => (i === (a + 2) % 4 ? "●" : x));
      return choices(
        `Overlay the two strips. Which slot stays hollow? Count from the left.\n${marks.join(" ")}\n${lower.join(" ")}`,
        String(((a + 3) % 4) + 1),
        ["1", "2", "3", "4"]
      );
    }),
    mechanic("glyph-pairs", "Twin stamps", (draw) => {
      const s = shuffle([...symbols], draw);
      return choices(
        `One stamp has no duplicate. Which one?\n${shuffle([s[0]!, s[0]!, s[1]!, s[1]!, s[2]!, s[2]!, s[3]!], draw).join("  ")}`,
        s[3]!,
        s
      );
    }),
  ],
  [
    mechanic("flashed-order", "Flash order", (draw) => {
      const s = shuffle([...symbols], draw);
      const swaps = [0, 1, 2].map((i) =>
        s.map((value, j) => (j === i ? s[i + 1]! : j === i + 1 ? s[i]! : value)).join(" ")
      );
      return ["Which strip preserves the order?", s.join(" "), swaps, s.join(" ")];
    }),
    mechanic("memory-colour", "Covered badge", (draw) => {
      const ink = shuffle(["Violet", "Mint", "Coral", "Sun"], draw);
      const target = draw(4);
      return choices(
        `What was the ink label beside ${symbols[target]}?`,
        ink[target]!,
        ink,
        symbols.map((s, i) => `${s} ${ink[i]}`).join("\n")
      );
    }),
    mechanic("flash-frequency", "Repeat visitor", (draw) => {
      const target = symbols[draw(4)]!;
      return choices(
        "Which mark appeared twice?",
        target,
        symbols,
        shuffle([...symbols, target], draw).join(" ")
      );
    }),
    mechanic("vanishing-cell", "Vanishing stamp", (draw) => {
      const s = shuffle([...symbols], draw);
      const vanish = draw(4);
      return choices(
        `Which stamp vanished?\n${grid(
          s.map((x, i) => (i === vanish ? "?" : x)),
          2
        )}`,
        s[vanish]!,
        s,
        grid(s, 2)
      );
    }),
    mechanic("memory-total", "Pocket total", (draw) => {
      const nums = Array.from({ length: 3 }, () => draw(6) + 2);
      return numeric(
        "Add the values from the covered strip.",
        nums.reduce((a, b) => a + b),
        nums.join("  +  ")
      );
    }),
    mechanic("remember-neighbor", "Next-door mark", (draw) => {
      const s = shuffle([...symbols], draw);
      const i = draw(3);
      return choices(`Which mark was immediately right of ${s[i]}?`, s[i + 1]!, s, s.join("  "));
    }),
  ],
  [
    mechanic("grid-path", "Pencil path", (draw) => {
      const a = draw(2),
        b = draw(2),
        finish = a + 1 + (b + 1) * 3;
      const cells = Array.from({ length: 9 }, (_, i) => String.fromCharCode(65 + i));
      return choices(
        `Start at ${cells[a + b * 3]}. Move right once, then down once.\n${grid(cells, 3)}`,
        cells[finish]!,
        [cells[finish]!, cells[finish - 1]!, cells[finish - 3]!, cells[finish - 4]!]
      );
    }),
    mechanic("arrow-rotation", "Spinner", (draw) => {
      const i = draw(4);
      const turns = 1 + draw(3);
      return choices(
        `Rotate ${arrows[i]} clockwise ${turns} quarter ${turns === 1 ? "turn" : "turns"}.`,
        arrows[(i + turns) % 4]!,
        arrows
      );
    }),
    mechanic("clock-reflection", "Mirror clock", (draw) => {
      const clock = [1, 2, 4, 5, 7, 8, 10, 11][draw(8)]!;
      return numeric(
        `A clock hand points at ${clock}. Reflect it across the line through 12 and 6. Where does it point?`,
        12 - clock
      );
    }),
    mechanic("nearest-route", "Shortest trail", (draw) => {
      const fastest = draw(4),
        base = 2 + draw(4);
      const tags = ["A", "B", "C", "D"];
      return choices(
        `Which route uses the fewest steps? Every arrow counts as one.\n${tags.map((t, i) => `${t}  ${"→".repeat(base + (i === fastest ? 0 : i + 1))}`).join("\n")}`,
        tags[fastest]!,
        tags
      );
    }),
    mechanic("coordinate-swap", "Turn the grid", (draw) => {
      const a = 2 + draw(5),
        b = a + 1 + draw(3);
      return [
        `Swap the row and column of row ${a}, column ${b}.`,
        `Row ${b}, column ${a}`,
        [`Row ${a}, column ${b}`, `Row ${a}, column ${a}`, `Row ${b}, column ${b}`],
      ];
    }),
    mechanic("compass-return", "Backtrack", (draw) => {
      const i = draw(4);
      return choices(
        `You took the last step in direction ${arrows[i]}. Which arrow retraces it?`,
        arrows[(i + 2) % 4]!,
        arrows
      );
    }),
  ],
  [
    mechanic("spot-total", "Dot census", (draw) => {
      const a = 2 + draw(4),
        b = 2 + draw(4);
      return numeric(
        `How many marks are on the sheet?\n${Array.from({ length: a }, () => "● ".repeat(b).trim()).join("\n")}`,
        a * b
      );
    }),
    mechanic("weighted-scale", "Paper balance", (draw) => {
      const a = 4 + draw(5),
        b = 2 + draw(2);
      return numeric(
        `A ${a}-unit weight sits ${b} marks from the pivot. What weight balances it one mark from the pivot on the other side?`,
        a * b
      );
    }),
    mechanic("thread-outline", "Thread measure", (draw) => {
      const a = 2 + draw(5),
        b = 2 + draw(5);
      return numeric(
        `A thread wraps once around a ${a} by ${b} rectangle. How many units of thread are used?`,
        2 * (a + b)
      );
    }),
    mechanic("halfway-point", "Halfway mark", (draw) => {
      const a = 3 + draw(10),
        b = 2 + draw(5);
      return numeric(`Which mark is exactly halfway from ${a} to ${a + 2 * b}?`, a + b);
    }),
    mechanic("paper-area", "Paper patch", (draw) => {
      const a = 3 + draw(4),
        b = 3 + draw(4);
      return numeric(
        `Cut one unit square out of a ${a} by ${b} sheet of unit squares. How many unit squares remain?`,
        a * b - 1
      );
    }),
    mechanic("unit-fit", "Fits on the shelf", (draw) => {
      const a = 3 + draw(5),
        b = 2 + draw(4),
        gap = 1 + draw(b - 1);
      return numeric(
        `A shelf is ${a * b + gap} units long. How many whole books of width ${b} fit without overlapping?`,
        a
      );
    }),
  ],
  [
    mechanic("alternating-rule", "Two inks", (draw) => {
      const s = shuffle([...symbols], draw);
      return choices(
        `Complete the alternating pattern.\n${s[0]}  ${s[1]}  ${s[0]}  ${s[1]}  ?`,
        s[0]!,
        s
      );
    }),
    mechanic("increasing-gaps", "Growing gaps", (draw) => {
      const n = 2 + draw(10);
      return numeric(
        `The gap increases by one each step. Fill in the next number.\n${n} · ${n + 1} · ${n + 3} · ${n + 6} · ?`,
        n + 10
      );
    }),
    mechanic("order-constraints", "Queue notes", (draw) => {
      const s = shuffle([...symbols], draw);
      return choices(
        `Four stamps are in a line. ${s[0]} is first. ${s[1]} follows ${s[0]} immediately. ${s[3]} is after ${s[2]}. Which is third?`,
        s[2]!,
        s
      );
    }),
    mechanic("ink-logic", "Both tabs", (draw) => {
      const s = shuffle([...symbols], draw);
      return choices(
        `Find the stamp that is in both pockets.\nLeft: ${s[0]} ${s[1]}\nRight: ${s[1]} ${s[2]}`,
        s[1]!,
        s
      );
    }),
    mechanic("exclusive-sets", "One pocket only", (draw) => {
      const s = shuffle([...symbols], draw);
      return choices(
        `Which stamp is in exactly one pocket?\nLeft: ${s[0]} ${s[1]} ${s[2]}\nRight: ${s[0]} ${s[2]}`,
        s[1]!,
        s
      );
    }),
    mechanic("mixed-tile-rule", "Rule breaker", (draw) => {
      const i = draw(4),
        s = symbols[draw(4)]!,
        t = arrows[draw(4)]!;
      return choices(
        `One tile puts its arrow before its stamp. Which tile breaks the rule?\n${Array.from({ length: 4 }, (_, j) => `${j + 1}  ${j === i ? t + s : s + t}`).join("\n")}`,
        String(i + 1),
        ["1", "2", "3", "4"]
      );
    }),
  ],
  [
    mechanic("relative-speed", "Shadow shift", (draw) => {
      const speed = 2 + draw(3),
        time = 2 + draw(4);
      return numeric(
        `A shadow slides ${speed} squares per beat. Starting at zero, where is it after ${time} beats?`,
        time * speed
      );
    }),
    mechanic("meeting-point", "Meet in the middle", (draw) => {
      const t = 3 + draw(5);
      return numeric(
        `Two pencils start ${3 * t} marks apart and move toward each other. One moves 1 mark per beat and the other moves 2. After how many beats do they meet?`,
        t
      );
    }),
    mechanic("bounce-path", "Bounce back", (draw) => {
      const wall = 5 + draw(4),
        past = 1 + draw(4);
      return numeric(
        `Start at zero and step toward wall ${wall}. At the wall, turn immediately. Which mark are you at after ${wall + past} steps?`,
        wall - past
      );
    }),
    mechanic("lap-counter", "Sticker loop", (draw) => {
      const on = draw(4),
        steps = 5 + draw(6);
      return choices(
        `A token loops through ${symbols.join(" → ")}. It starts on ${symbols[on]} and advances ${steps} times. Where does it land?`,
        symbols[(on + steps) % 4]!,
        symbols
      );
    }),
    mechanic("fold-twice", "Double fold", (draw) => {
      const folds = 2 + draw(3);
      return numeric(
        `Start with one layer. Each full fold doubles the stack. How many layers after ${folds} folds?`,
        2 ** folds
      );
    }),
    mechanic("race-clock", "Head start", (draw) => {
      const a = 2 + draw(5),
        b = 1 + draw(5);
      return numeric(
        `A timer is already at ${a} seconds. It runs ${b} more seconds, pauses, then runs two more seconds. What does it show?`,
        a + b + 2
      );
    }),
  ],
] as const;

export const perceptionMechanics = families.flatMap((family) => [...family]);

export function perceptionEdition(day: number, variantSeed = day): PaperItem[] {
  const cycle = ((day % 36) + 36) % 36;
  return families.flatMap((family, index) => {
    if (index === cycle % families.length) return [];
    const entry = family[(Math.floor(cycle / families.length) + index) % family.length]!;
    let state = (variantSeed + 997 * index) >>> 0;
    const draw: Draw = (limit) => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return Math.floor((state / 4294967296) * limit);
    };
    const [prompt, answer, alternatives, flash] = entry.clue(draw);
    const options = shuffle([answer, ...alternatives], draw);
    return [
      {
        mechanic: entry.id,
        name: entry.name,
        prompt,
        options,
        correct: options.indexOf(answer),
        flash,
      },
    ];
  });
}
