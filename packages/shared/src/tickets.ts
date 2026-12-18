import {SCENE,replay,type Scene} from "./scene";
export * from "./scene";
import {FLOW,solveFlow,type Graph} from "./flow";
export * from "./flow";
export const marks = ["Sun", "Moon", "Heart", "Club", "Star"];
export const themes = [
  "Torn in four",
  "Odd couples",
  "Carbon copy",
  "Secret connection",
  "Mirror, mirror",
  "Under the canopy",
  "Sunday cipher",
  "Mind flip",
  "Invisible agreement",
  "Memory thief",
  "Paper balance",
  "The intruder",
  "First instinct",
  "Silent signal",
  "Paper moon",
  "Unfinished ink",
  "Vanishing centre",
];
export const ticketDay = (ms: number) => Math.floor((ms - 5400000) / 86400000);
export const ticketDate = (day: number) => new Date(day * 86400000).toISOString().slice(0, 10);
export const monday = (day: number) => day - ((day + 3) % 7);
export type Point = { x: number; y: number };
export type Puzzle = { game?: Game; day: number; left: number[]; right: number[]; salt: number[] };
export const animals = ["Butterfly", "Fox", "Owl", "Tulip", "Fish"];
export const riddles = [
  ["I follow you, but vanish in the dark.", "Light", "Shadow"],
  ["When we meet, seven colours appear.", "Sun", "Rain"],
  ["One of us keeps a secret. The other turns.", "Lock", "Key"],
  ["I answer you in your own voice.", "Shout", "Echo"],
  ["One tiny spark makes the other cry wax.", "Match", "Candle"],
];
export const gameOf = (day: number) => day - monday(day);
export const discovery = (p: {
  day: number;
  route: number | null;
  edition?: number;
  game?: Game;
}) => {
  const i = p.route ?? 0;
  if (p.edition === 1) return marks[i]!;
  if (p.game?.kind === 8) return ["West", "Inner west", "Centre", "Inner east", "East"][i]!;
  if (p.game && p.game.kind >= 9) return p.game.kind === 15 ? animals[i]! : marks[i]!;
  switch (p.game?.kind ?? gameOf(p.day)) {
    case 1:
      return riddles[i]!.slice(1).join(" + ");
    case 3:
    case 6:
      return marks[i]!;
    default:
      return animals[i]!;
  }
};
export function puzzle(day: number, bytes: ArrayLike<number>): Puzzle {
  const salt = Array.from({ length: 24 }, (_, i) => bytes[i % bytes.length] ?? 0);
  const shuffle = (offset: number) => {
    const a = [0, 1, 2, 3, 4];
    for (let i = 4; i > 0; i--) {
      const j = salt[offset + i]! % (i + 1);
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
    return a;
  };
  return { day, left: shuffle(0), right: shuffle(6), salt };
}
export const tilt = (p: Puzzle, item: number, tile: number) =>
  1 + (p.salt[(item * 4 + tile) % 24]! % 3);
export const ink = (p: Puzzle, item: number) => [
  1 + (p.salt[item]! % 3),
  1 + (p.salt[item + 5]! % 3),
  1 + (p.salt[item + 10]! % 3),
];
export const mirror = (p: Puzzle, row: number, col: number) => {
  const order = p.salt[row + 5]! % 4;
  const k = (col + order) % 4;
  return k === 3 ? p.salt[row]! % 3 : k;
};
export const shifts = (p: Puzzle) => [1 + (p.salt[3]! % 4), 1 + (p.salt[9]! % 4)];
export function solve(p: Puzzle, v: number[]): number | null {
  if(p.game?.kind===SCENE)return p.game.scene?replay(p.game.scene,p.game.seed,v).outcome:null;
  if(p.game?.kind===FLOW)return solveFlow(p,v);
  if (p.game && p.game.kind >= 8) return solveLab(p, v);
  if (!v.length || v.some((n) => !Number.isInteger(n) || n < 0 || n > 5)) return null;
  const [a, b, c] = v as [number, number, number];
  if (a > 4) return null;
  const item = p.left[a]!;
  switch (p.game?.kind ?? gameOf(p.day)) {
    case 0:
      return v.length === 5 && v.slice(1).every((n, i) => n < 4 && (n + tilt(p, item, i)) % 4 === 0)
        ? item
        : null;
    case 1:
      return v.length === 3 && p.right[b] === item && p.left[c] === item ? item : null;
    case 2:
      return v.length === 4 && ink(p, item).every((n, i) => n === v[i + 1]) ? item : null;
    case 3:
      return v.length === 6 &&
        v[5] === a &&
        v.every(
          (n, i) =>
            n < 5 && (!i || Math.abs(n - v[i - 1]!) % 5 === 2 || Math.abs(n - v[i - 1]!) % 5 === 3)
        ) &&
        new Set(v.slice(0, 5)).size === 5
        ? item
        : null;
    case 4:
      return v.length === 3 && b < 4 && c < 4 && b !== c && mirror(p, a, b) === mirror(p, a, c)
        ? item
        : null;
    case 5:
      return v.length === 2 && p.right[b] === item ? item : null;
    case 6: {
      const [x, y] = shifts(p) as [number, number];
      return v.length === 3 && b === (a + x) % 5 && c === (b + y) % 5 ? item : null;
    }
    default:
      return null;
  }
}
export type TicketPage = {
  game?: Game;
  edition?: number;
  elapsed?: number | null;
  day: number;
  route: number | null;
  moves: number;
  found: number;
  solved: number;
  counts: number[];
  paired: boolean;
  coincidence: boolean;
  together: boolean;
};
export type TicketState = {
  puzzle: Puzzle;
  insights?: {
    tries: number;
    misses: number;
    hinted: boolean;
    score: number | null;
    rank: number | null;
    distance: number | null;
    density: number | null;
    percentile: number | null;
  };
  pages: TicketPage[];
  timeRank?: number | null;
  efficiency: number | null;
  canPair: boolean;
  seeking: boolean;
  cooldown: boolean;
  coop: {
    id: string;
    clue: number;
    sent: boolean;
    received: number | null;
    answered: boolean;
    complete: boolean;
  }[];
};
export function rarity(page: TicketPage) {
  if (page.route === null || page.solved < 100) return null;
  const percent = (100 * (page.counts[page.route]! + 5)) / (page.solved + 25);
  return {
    percent,
    tier:
      percent < 1
        ? "Mythic"
        : percent < 3
          ? "Legendary"
          : percent < 8
            ? "Epic"
            : percent < 20
              ? "Rare"
              : percent < 40
                ? "Uncommon"
                : "Common",
  };
}
export function streak(days: number[], today: number) {
  const solved = new Set(days);
  let end = today - (solved.has(today) ? 0 : 1),
    n = 0;
  while (solved.has(end - n)) n++;
  return n;
}

export type Game = {
  graph?:Graph;
  scene?:Scene;
  proofs?:number[][];
  kind: number;
  title: string;
  level: number;
  hint: string;
  seed: number;
  goal: number;
  art: number;
};
export const skills = [
  "Space",
  "Logic",
  "Space",
  "Logic",
  "Perception",
  "Attention",
  "Logic",
  "Attention",
  "Prediction",
  "Memory",
  "Logic",
  "Logic",
  "Perception",
  "Logic",
  "Space",
  "Prediction",
  "Perception",
  "Logic",
];
export function recipe(kind: number, seed = 0, level = 2): Game {
  return { kind, title: themes[kind]!, level, hint: "", seed, goal: 25, art: seed % 5 };
}
export function week(start: number, revision = 0, avoid: number[] = []) {
  let n = (start * 997 + revision * 7919) >>> 0;
  const next = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0);
  const pool = themes.map((_, i) => i).filter((i) => i !== 7 && !avoid.includes(i));
  const list: Game[] = [];
  for (let i = 0; i < 7; i++) {
    const k = pool.splice(next() % pool.length, 1)[0]!;
    list.push(recipe(k, next() % 65536, 1 + (next() % 3)));
  }
  return list;
}
export function automatic(start: number) {
  const even = Math.floor(start / 7) % 2 === 0;
  return week(
    start,
    0,
    themes.map((_, i) => i).filter((i) => (even ? i < 8 : i >= 8))
  );
}
export function deckPair(bytes: ArrayLike<number>, count: number) {
  const a = bytes[0]! % count,
    b = bytes[1]! % (count - 1);
  return [a, b >= a ? b + 1 : b];
}
export function lab(p: Puzzle, a: number) {
  const level = p.game!.level,
    k = p.game!.kind;
  const s = (i: number) => p.salt[(i + 5 * a) % 24]!;
  const answer = (s(2) + p.game!.seed) % 5;
  const seq = Array.from({ length: level + 2 }, (_, i) => p.right[(s(i) + i) % 5]!);
  const step = 1 + (s(0) % 4);
  const start = s(1) % 5;
  const weights = 1 + (s(1) % level);
  const long = 60 + (s(4) % 26);
  const lengths = p.right.map((_, i) => long - ((i - answer + 5) % 5) * (9 - 2 * level));
  const memory = [...new Set(seq)];
  for (const id of p.right) if (memory.length < level + 2 && !memory.includes(id)) memory.push(id);
  return {
    answer,
    seq,
    step,
    start,
    weights,
    lengths,
    k,
    level,
    memory,
    hidden: memory[answer % memory.length]!,
  };
}
export function circleScore(v: number[]) {
  if (v.length < 24 || v.length > 256 || v.length % 2 !== 0) return 0;
  const n = v.length / 2,
    pts = Array.from({ length: n }, (_, i) => [v[2 * i]!, v[2 * i + 1]!] as const);
  const cx = (Math.max(...pts.map((t) => t[0])) + Math.min(...pts.map((t) => t[0]))) / 2;
  const cy = (Math.max(...pts.map((t) => t[1])) + Math.min(...pts.map((t) => t[1]))) / 2;
  const radii = pts.map(([x, y]) => Math.hypot(x - cx, y - cy));
  const r = radii.reduce((a, b) => a + b) / n;
  if (r < 18 || Math.hypot(pts[0]![0] - pts[n - 1]![0], pts[0]![1] - pts[n - 1]![1]) > r * 0.55)
    return 0;
  let length = 0,
    area = 0;
  pts.forEach(([x, y], i) => {
    const [u, w] = pts[(i + 1) % n]!;
    length += Math.hypot(x - u, y - w);
    area += x * w - y * u;
  });
  if (!length) return 0;
  return Math.round(
    100 *
      Math.min(1, (2 * Math.PI * Math.abs(area)) / (length * length)) *
      (1 - Math.min(1, radii.reduce((sum, d) => sum + Math.abs(d - r), 0) / n / r))
  );
}
function solveLab(p: Puzzle, v: number[]) {
  if (v.some((n) => !Number.isInteger(n) || n < 0 || n > 100) || v.length < 2) return null;
  const [a, b] = v as [number, number];
  if (p.game!.kind === 8) return v.length === 2 ? Math.min(4, Math.floor(a / 20)) : null;
  if (a >= 5) return null;
  const { answer, step, start, level, k } = lab(p, a);
  const item = p.left[a]!;
  if (k === 9) return v.length === 2 && b === lab(p, a).hidden ? item : null;
  if (k === 14) return circleScore(v.slice(1)) >= 45 + level * 10 ? item : null;
  if (k === 15) return v.length >= 10 && v.length % 2 === 1 ? item : null;
  if (v.length !== 2) return null;
  if (k === 13) return b === (start + step * 4) % 5 ? item : null;
  if (k === 16) return Math.abs(b - (30 + answer * 10)) <= 7 - level * 2 ? item : null;
  return [10, 11, 12].includes(k) && b === answer ? item : null;
}
export function performancePoints(tries: number, misses: number, hint: boolean, timeRank: number) {
  return Math.round(
    35 / Math.max(1, tries) + 0.3 * (100 - timeRank) + 20 / (1 + misses) + (hint ? 0 : 15)
  );
}
