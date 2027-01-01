import { computeQuestionSimilarity } from "./formats.js";

export const PARTY_VERSION = 1;
export const partyGames = [
  "cohesion",
  "crowd",
  "odd",
  "prediction",
  "visual",
  "memory",
  "axis",
  "navigator",
  "echo",
  "race",
] as const;
export type PartyGame = (typeof partyGames)[number];

export function partyHourGames(day: number): readonly PartyGame[] {
  const opening: PartyGame[] = ["cohesion", "crowd", "odd", "prediction"];
  const cooperative: PartyGame[] = ["axis", "navigator", "echo"];
  return [
    opening[day % opening.length]!,
    day % 2 === 0 ? "visual" : "memory",
    cooperative[day % cooperative.length]!,
  ];
}
export const coGames = ["axis", "navigator", "echo"] as const;
export type CoGame = (typeof coGames)[number];
export const isCoGame = (game: PartyGame): game is CoGame =>
  game === "axis" || game === "navigator" || game === "echo";
export const PARTY_PHRASES = {
  ready: "I'm ready",
  nice: "Nice one!",
  again: "One more round?",
  wait: "One moment",
} as const;
export const PARTY_STICKERS = {
  wave: "👋",
  sparkles: "✨",
  purple_heart: "💜",
  raised_hands: "🙌",
  coffee: "☕",
  thinking: "🤔",
} as const;
export const partyPrompts = [
  ["Pick a tiny joy for a rainy afternoon.", "A warm drink", "A new playlist", "A nap"],
  [
    "Your group gets the last free table. What goes on it first?",
    "A deck of cards",
    "A pile of snacks",
    "A sketchbook",
  ],
  ["Choose the souvenir you would bring back.", "A pressed leaf", "A postcard", "A funny photo"],
  ["A surprise hour off. Where are you going?", "A bookstore", "A walk", "Back to bed"],
  ["Pick one skill to borrow for a day.", "Perfect doodles", "Fast cooking", "Great dance moves"],
  [
    "On a night train, where are you sitting?",
    "By the window",
    "With friends",
    "In the quiet carriage",
  ],
] as const;

export type PartyAnswer = {
  seat: number;
  choice: number;
  guess?: number;
  distribution?: number[];
  ms: number;
};
export const validDistribution = (distribution: number[] | undefined, size: number) =>
  !!distribution &&
  distribution.length === size &&
  distribution.every((n) => Number.isInteger(n) && n >= 0 && n <= 100) &&
  distribution.reduce((n, p) => n + p, 0) === 100;
export function distributionScore(guess: number[], counts: number[]) {
  const total = counts.reduce((n, v) => n + v, 0);
  if (!total || !validDistribution(guess, counts.length)) return null;
  return Math.round(
    100 * (1 - counts.reduce((tv, n, i) => tv + Math.abs(n / total - guess[i]! / 100), 0) / 2)
  );
}
export function leastPicked(counts: number[]) {
  if (!counts.some(Boolean)) return [];
  const low = Math.min(...counts);
  return counts.flatMap((n, i) => (n === low ? [i] : []));
}
export function crowdForecasts(options: number) {
  if (!Number.isInteger(options) || options < 2 || options > 4) return [];
  const balance = (total: number, size: number) =>
    Array.from({ length: size }, (_, i) => Math.floor(total / size) + Number(i < total % size));
  return [
    balance(100, options),
    ...Array.from({ length: options }, (_, i) => {
      const others = balance(30, options - 1);
      return Array.from({ length: options }, (_, j) => (j === i ? 70 : others[j < i ? j : j - 1]!));
    }),
  ];
}
export function partyCohesion(answers: PartyAnswer[]) {
  let sum = 0,
    pairs = 0;
  for (let i = 0; i < answers.length; i++)
    for (let j = i + 1; j < answers.length; j++) {
      sum += computeQuestionSimilarity(
        "pick1",
        String(answers[i]!.choice),
        String(answers[j]!.choice)
      );
      pairs++;
    }
  return pairs ? Math.round((100 * sum) / pairs) : null;
}
export type PartyMove = "left" | "right" | "up" | "down" | "beat";
export type PartyEvent = { id: string; seat: number; move: PartyMove; ms: number; order: number };
export const echoStarts = (role: number) => [1600, 2800, 4000, 5200].map((ms) => ms + role * 600);
export const ECHO_WINDOW = 320;
const axisGates = [
  [2, 0],
  [2, 2],
  [4, 4],
] as const;
const axisWalls = [
  [1, 1],
  [3, 3],
] as const;
const navigatorWalls = [
  [2, 1],
  [2, 2],
  [2, 3],
  [2, 4],
] as const;
export const coMap = (game: CoGame) =>
  game === "axis"
    ? { walls: axisWalls, gates: axisGates }
    : game === "navigator"
      ? { walls: navigatorWalls, gates: [[4, 0]] as const }
      : { walls: [], gates: [] };
const position = (a: readonly number[], x: number, y: number) => a[0] === x && a[1] === y;
export function partyReplay(game: CoGame, actors: number[], events: PartyEvent[]) {
  const map = coMap(game);
  let x = 0,
    y = game === "navigator" ? 4 : 0,
    next = 0,
    bumps = 0,
    finishedAt: number | null = null;
  const beats = [new Set<number>(), new Set<number>()];
  let ping: PartyMove | null = null,
    accounted = 0;
  const last = [-1000, -1000];
  // Events arrive in server receipt order; the admission clock is never supplied by a player.
  for (const event of events.slice(0, 48)) {
    const role = actors.indexOf(event.seat);
    if (
      role < 0 ||
      role > 1 ||
      finishedAt !== null ||
      event.ms < 0 ||
      event.ms >= 60000 ||
      event.ms - last[role]! < 100
    )
      continue;
    if (game === "echo") {
      if (event.move !== "beat") continue;
      const slot = echoStarts(role).findIndex((ms) => Math.abs(ms - event.ms) <= ECHO_WINDOW);
      if (slot < 0 || beats[role]!.has(slot)) continue;
      beats[role]!.add(slot);
      accounted++;
      if (beats[0]!.size + beats[1]!.size === 8) finishedAt = event.ms;
    } else {
      if (event.move === "beat") continue;
      const horizontal = event.move === "left" || event.move === "right";
      if (game === "axis" && (horizontal ? 0 : 1) !== role) continue;
      if (game === "navigator" && role === 0) {
        ping = event.move;
        last[role] = event.ms;
        accounted++;
        continue;
      }
      const nx = x + (event.move === "right" ? 1 : event.move === "left" ? -1 : 0);
      const ny = y + (event.move === "down" ? 1 : event.move === "up" ? -1 : 0);
      if (nx < 0 || nx > 4 || ny < 0 || ny > 4 || map.walls.some((v) => position(v, nx, ny)))
        bumps++;
      else {
        x = nx;
        y = ny;
      }
      accounted++;
      if (map.gates[next] && position(map.gates[next]!, x, y)) {
        next++;
        if (next === map.gates.length) finishedAt = event.ms;
      }
    }
    last[role] = event.ms;
  }
  const score =
    game === "echo"
      ? Math.round((100 * (beats[0]!.size + beats[1]!.size)) / 8)
      : Math.max(
          0,
          Math.round((75 * next) / map.gates.length) +
            (finishedAt === null ? 0 : 25 - Math.min(25, Math.floor(finishedAt / 2400))) -
            bumps * 4
        );
  return {
    x,
    y,
    gate: next,
    bumps,
    ping,
    accounted,
    beats: beats.map((s) => [...s]),
    finishedAt,
    score,
  };
}
