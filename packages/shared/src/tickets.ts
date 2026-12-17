export const marks = ["Sun", "Moon", "Heart", "Club", "Star"];
export const themes = [
  "Reunion",
  "Reflection",
  "Missing piece",
  "Eclipse",
  "Distance",
  "Constellation",
  "The Twin",
];
export const ticketDay = (ms: number) => Math.floor((ms - 5400000) / 86400000);
export const ticketDate = (day: number) => new Date(day * 86400000).toISOString().slice(0, 10);
export const monday = (day: number) => day - ((day + 3) % 7);
export type Point = { x: number; y: number };
export type Puzzle = { day: number; left: number[]; right: number[]; gap: number; start: Point[] };
// Five distinct vertical offsets. Shuffle the symbols, never the tolerance.
export function puzzle(day: number, bytes: ArrayLike<number>): Puzzle {
  const left = [0, 1, 2, 3, 4];
  for (let i = 4; i > 0; i--) {
    const j = bytes[i]! % (i + 1);
    [left[i], left[j]] = [left[j]!, left[i]!];
  }
  const theme = day - monday(day);
  const flip = theme === 1 || theme === 6 ? -1 : 1;
  const gap = flip * ([80, 80, 100, 54, 136, 114, 80][theme]! + ((bytes[5]! % 3) - 1) * 6);
  const right = left.map((_, i) => left[(4 - i + bytes[0]!) % 5]!);
  return {
    day,
    left,
    right,
    gap,
    start: [
      { x: 52, y: 82 + (bytes[6]! % 70) },
      { x: 248, y: 160 + (bytes[7]! % 64) },
    ],
  };
}
export function targets(p: Puzzle) {
  return p.left.map((mark, i) => ({ mark, x: p.gap, y: (i - p.right.indexOf(mark)) * 18 }));
}
export function nearest(p: Puzzle, a: Point, b: Point) {
  return targets(p)
    .map((t) => ({ ...t, d: Math.hypot(b.x - a.x - t.x, b.y - a.y - t.y) }))
    .sort((x, y) => x.d - y.d)[0]!;
}
export type TicketPage = {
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
