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
];
export const ticketDay = (ms: number) => Math.floor((ms - 5400000) / 86400000);
export const ticketDate = (day: number) => new Date(day * 86400000).toISOString().slice(0, 10);
export const monday = (day: number) => day - ((day + 3) % 7);
export type Point = { x: number; y: number };
export type Puzzle = { day: number; left: number[]; right: number[]; salt: number[] };
export const animals = ["Butterfly", "Fox", "Owl", "Tulip", "Fish"];
export const riddles = [
  ["I follow you, but vanish in the dark.", "Light", "Shadow"],
  ["When we meet, seven colours appear.", "Sun", "Rain"],
  ["One of us keeps a secret. The other turns.", "Lock", "Key"],
  ["I answer you in your own voice.", "Shout", "Echo"],
  ["One tiny spark makes the other cry wax.", "Match", "Candle"],
];
export const gameOf = (day: number) => day - monday(day);
export const discovery = (p: { day: number; route: number | null; edition?: number }) => {
  const i = p.route ?? 0;
  if (p.edition === 1) return marks[i]!;
  switch (gameOf(p.day)) {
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
  if (!v.length || v.some((n) => !Number.isInteger(n) || n < 0 || n > 5)) return null;
  const [a, b, c] = v as [number, number, number];
  if (a > 4) return null;
  const item = p.left[a]!;
  switch (gameOf(p.day)) {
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
