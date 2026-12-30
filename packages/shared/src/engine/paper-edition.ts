import {
  newObject,
  newProject,
  newRule,
  literal,
  type EngineProject,
  type EngineScene,
} from "./schema";
import { perceptionEdition } from "./perception-mechanics";

export type EditionKind = "sprint" | "perception";
export type PaperItem = {
  mechanic?: string;
  name: string;
  prompt: string;
  options: string[];
  correct: number;
  metric?: "ordered";
  flash?: string;
  art?: Pick<EngineScene, "objects" | "background"> & { assets: EngineProject["assets"] };
};

const families = [
  ["Step size", "Descending steps", "Multiplying steps", "Growing gaps", "Alternating steps"],
  ["Mirror direction", "Quarter turn", "Half turn", "Reverse turn", "Two turns"],
  ["Flash order", "Reverse recall", "First symbol", "Last symbol", "Middle symbol"],
  ["Nearest count", "Nearest total", "Closest difference", "Closest midpoint", "Closest ratio"],
  ["Odd symbol", "Odd digit", "Odd direction", "Odd letter", "Odd pair"],
  ["Right and down", "Left and up", "Down and left", "Up and right", "Return to centre"],
] as const;

export const paperMechanics = families.flat();

function rng(seed: number) {
  let n = seed >>> 0;
  return (limit: number) => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return Math.floor((n / 4294967296) * limit);
  };
}
function shuffle<T>(items: T[], next: (n: number) => number) {
  for (let i = items.length - 1; i > 0; i--) {
    const j = next(i + 1);
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
  return items;
}

export function generatePaperItem(index: number, seed: number): PaperItem {
  const next = rng(seed),
    variant = index % 5;
  const name = paperMechanics[index]!;
  const build = (prompt: string, answer: string, decoys: string[], flash?: string): PaperItem => {
    const options = shuffle([answer, ...decoys], next);
    return { name, prompt, options, correct: options.indexOf(answer), flash };
  };
  const a = 2 + next(6),
    b = 2 + next(6);
  if (index < 5) {
    const numbers = [a];
    for (let i = 1; i <= 4; i++) {
      const last = numbers[i - 1]!;
      numbers.push([last + b, last - b, last * 2, last + i + b, last + (i % 2 ? b : 1)][variant]!);
    }
    const result = numbers.pop()!;
    return build(
      `${numbers.join(" · ")} · ?`,
      String(result),
      [result - 1, result + 1, result + 3].map(String)
    );
  }
  if (index < 10) {
    const compass = ["North", "East", "South", "West"];
    const from = next(4),
      turns = [0, 1, 2, 3, 2][variant]!;
    const to = variant === 0 ? (4 - from) % 4 : (from + turns) % 4;
    const clue = [
      "Reflect across a vertical line.",
      "Turn right once.",
      "Turn halfway around.",
      "Turn left once.",
      "Turn right twice.",
    ][variant]!;
    return build(
      `Face ${compass[from]}. ${clue}`,
      compass[to]!,
      compass.filter((_, i) => i !== to)
    );
  }
  if (index < 15) {
    const symbols = shuffle(["◆", "●", "▲", "★"], next);
    const flash = symbols.join(" ");
    if (variant < 2) {
      const s = variant ? [...symbols].reverse() : symbols;
      return build(
        variant ? "Pick the reverse order." : "Pick the original order.",
        s.join(" "),
        [
          [s[1], s[0], s[2], s[3]].join(" "),
          [s[0], s[2], s[1], s[3]].join(" "),
          [s[3], s[1], s[2], s[0]].join(" "),
        ],
        flash
      );
    }
    const position = [0, 3, 1][variant - 2]!;
    return build(
      ["What came first?", "What came last?", "What came second?"][variant - 2]!,
      symbols[position]!,
      symbols.filter((_, i) => i !== position),
      flash
    );
  }
  if (index < 20) {
    const quantity = a * b;
    const result = [quantity, quantity + b, quantity - b, quantity + 2, a][variant]!;
    const prompt = [
      `Estimate how many dots are here.\n${Array.from({ length: b }, () => "●".repeat(a)).join("\n")}`,
      `Which is closest to ${quantity} + ${b}?`,
      `Which is closest to ${quantity} − ${b}?`,
      `Which is closest to halfway between ${quantity} and ${quantity + 4}?`,
      `Which is closest to ${quantity} ÷ ${b}?`,
    ][variant]!;
    const correct = next(4);
    return {
      name,
      prompt,
      options: Array.from({ length: 4 }, (_, i) => String(result + i - correct)),
      correct,
      metric: "ordered",
    };
  }
  if (index < 25) {
    const pairs = [
      ["●", "◆"],
      ["6", "9"],
      ["↑", "↗"],
      ["E", "F"],
      ["AB", "BA"],
    ];
    const pair = shuffle([...pairs[variant]!], next);
    const odd = next(7);
    const prompt = Array.from({ length: 7 }, (_, i) => (i === odd ? pair[1] : pair[0])).join("  ");
    const positions = shuffle(
      Array.from({ length: 7 }, (_, i) => i + 1).filter((i) => i !== odd + 1),
      next
    ).slice(0, 3);
    return build(
      `Which position differs? Count from the left.\n${prompt}`,
      String(odd + 1),
      positions.map(String)
    );
  }
  const moves = [
    [a, -b],
    [-a, b],
    [-a, -b],
    [a, b],
    [0, 0],
  ][variant]!;
  const [x, y] = moves;
  const prompt =
    variant === 4
      ? `Start at (0, 0). Move right ${a}, up ${b}, then retrace both moves. Where do you land?`
      : `Start at (0, 0). Move ${x! > 0 ? "right" : "left"} ${a} and ${y! > 0 ? "up" : "down"} ${b}. Where do you land?`;
  return build(prompt, `(${x}, ${y})`, [
    `(${x! + 1}, ${y})`,
    `(${x}, ${y! + 1})`,
    `(${x! - 1}, ${y})`,
  ]);
}

/** Five of six families. Every thirty editions use each mechanic exactly five times. */
export function paperEdition(seed: number, variantSeed = seed) {
  const base = ((seed % 30) + 30) % 30;
  return Array.from({ length: 6 }, (_, family) => family)
    .filter((family) => family !== base % 6)
    .map((family) =>
      generatePaperItem(family * 5 + ((base + family) % 5), variantSeed + 997 * family)
    );
}

export function competitiveEdition(kind: EditionKind, seed: number, variantSeed = seed) {
  return kind === "perception"
    ? perceptionEdition(seed, variantSeed)
    : paperEdition(seed, variantSeed);
}

export function paperAccuracy(items: PaperItem[], answers: (number | null)[]) {
  return Math.round(
    (100 *
      items.reduce((score, item, i) => {
        const answer = answers[i];
        if (answer == null) return score;
        if (item.metric === "ordered")
          return score + 1 - Math.abs(answer - item.correct) / (item.options.length - 1);
        return score + Number(answer === item.correct);
      }, 0)) /
      items.length
  );
}

export function paperSync(items: PaperItem[], a: (number | null)[], b: (number | null)[]) {
  let common = 0,
    sum = 0;
  for (const [i, item] of items.entries()) {
    const left = a[i],
      right = b[i];
    if (left == null || right == null) continue;
    common++;
    sum +=
      item.metric === "ordered"
        ? 1 - Math.abs(left - right) / (item.options.length - 1)
        : Number(left === right);
  }
  return { common, score: common ? Math.round((100 * sum) / common) : null };
}

export const PAPER_TIE_MS = 750;
export function sprintWinner(
  a: { score: number; elapsed: number },
  b: { score: number; elapsed: number },
  timed: boolean
) {
  if (a.score !== b.score) return a.score > b.score ? 0 : 1;
  if (!timed || Math.abs(a.elapsed - b.elapsed) <= PAPER_TIE_MS) return null;
  return a.elapsed < b.elapsed ? 0 : 1;
}

/** Competitive editions expose artwork and option labels, never the rule graph. */
export function authoredPaperEdition(project: EngineProject): PaperItem[] | null {
  if (!project.edition || project.mode !== "solo" || project.scenes.length !== 5) return null;
  const items: PaperItem[] = [];
  for (const s of project.scenes) {
    const choices = s.objects.filter((o) => o.interactive);
    if (choices.length < 2 || choices.length > 6 || choices.some((o) => !o.label.trim()))
      return null;
    const options = choices.map((o) => o.label.trim());
    if (new Set(options).size !== options.length) return null;
    const correct = choices.flatMap((o, i) => {
      const rules = s.rules.filter((r) => r.enabled && r.event === "tap" && r.target === o.id);
      const r = rules[0];
      const finish = r?.actions[0];
      if (
        rules.length !== 1 ||
        r?.conditions.length ||
        r?.delay ||
        r?.actions.length !== 1 ||
        finish?.kind !== "finish"
      )
        return [-1];
      return finish.win ? [i] : [];
    });
    if (correct.length !== 1 || correct[0]! < 0) return null;
    const objects = s.objects.filter((o) => !o.interactive);
    const assets = project.assets.filter((asset) => objects.some((o) => o.asset === asset.id));
    items.push({
      name: s.name,
      prompt: s.instructions,
      options,
      correct: correct[0]!,
      flash: s.flash,
      ...(objects.length ? { art: { background: s.background, objects, assets } } : {}),
    });
  }
  return items;
}

export function paperStudioTemplate(kind: EditionKind, seed: number): EngineProject {
  const p = newProject();
  p.name = kind === "sprint" ? "Mind Sprint edition" : "Twin Perception edition";
  p.description =
    "Five illustrated or written choices. Give exactly one option in each scene a winning Tap rule.";
  p.edition = kind;
  p.scenes = competitiveEdition(kind, seed).map((item, i) => {
    const s = {
      ...newProject().scenes[0]!,
      id: `round${i + 1}`,
      name: item.name,
      instructions: item.prompt,
      flash: item.flash,
    };
    for (const [choice, label] of item.options.entries()) {
      const id = `option${choice + 1}`;
      s.objects.push({
        ...newObject(id, "rectangle"),
        name: `Option ${choice + 1}`,
        label,
        x: 125 + choice * 180,
        y: 270,
        width: 145,
        height: 72,
      });
      s.rules.push({
        ...newRule(`pick${choice + 1}`, "tap"),
        target: id,
        actions: [
          {
            kind: "finish",
            win: choice === item.correct,
            score: literal(choice === item.correct ? 100 : 0),
            outcome: literal(choice),
          },
        ],
      });
    }
    return s;
  });
  p.entry = p.scenes[0]!.id;
  return p;
}
