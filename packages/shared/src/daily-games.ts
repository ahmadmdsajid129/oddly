import { z } from "zod";
// Versioned deterministic daily games. All physics use integer logical coordinates.
export const GAME_VERSION = 1;
export const GHOST_TICKS = 1800;
export const GHOST_SPEED = 12;
export const GHOST_RADIUS = 22;
export type GhostCommand = [tick: number, target: number];
export type GhostGate = {
  tick: number;
  centre: number;
  half: number;
  duration: number;
  drift: number;
};
export type GhostRun = { ticks: number; trace: GhostCommand[] };
export function gameRandom(seed: number) {
  let state = seed >>> 0 || 1;
  return (min: number, max: number) => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return min + ((state >>> 0) % (max - min + 1));
  };
}
export function ghostCourse(seed: number, level?: GhostLevel): GhostGate[] {
  if (level) return level.gates;
  const random = gameRandom(seed),
    gates: GhostGate[] = [];
  let centre = 500;
  for (let tick = 100; tick < GHOST_TICKS - 32;) {
    const previous = centre;
    centre = Math.max(150, Math.min(850, centre + random(-350, 350)));
    const half = Math.max(100, 220 - Math.floor(tick / 16));
    const drift = random(-2, 2),
      duration = 10;
    // Safe even at maximum lateral speed and the full swept obstacle interval.
    if (Math.abs(centre - previous) > 350) throw Error("Unreachable gate");
    gates.push({ tick, centre, half, duration, drift });
    tick += Math.max(65, 145 - Math.floor(tick / 23));
  }
  return gates;
}
export function gateCentre(gate: GhostGate, tick: number) {
  return (
    gate.centre + Math.max(-gate.duration, Math.min(gate.duration, tick - gate.tick)) * gate.drift
  );
}
export function advanceGhost(x: number, target: number) {
  return Math.max(
    GHOST_RADIUS,
    Math.min(1000 - GHOST_RADIUS, x + Math.max(-GHOST_SPEED, Math.min(GHOST_SPEED, target - x)))
  );
}
export function ghostCollision(gates: GhostGate[], tick: number, previous: number, x: number) {
  return gates.some((gate) => {
    if (tick < gate.tick - gate.duration || tick > gate.tick + gate.duration) return false;
    const centre = gateCentre(gate, tick),
      last = gateCentre(gate, tick - 1);
    return (
      Math.min(previous - last, x - centre) < -gate.half + GHOST_RADIUS ||
      Math.max(previous - last, x - centre) > gate.half - GHOST_RADIUS
    );
  });
}
export function replayGhost(
  seed: number,
  trace: GhostCommand[],
  level?: GhostLevel
): number | null {
  if (!trace.length || trace.length > GHOST_TICKS || trace[0]?.[0] !== 0) return null;
  let previousTick = -1;
  for (const [tick, target] of trace) {
    if (
      !Number.isInteger(tick) ||
      tick <= previousTick ||
      tick >= GHOST_TICKS ||
      !Number.isInteger(target) ||
      target < 0 ||
      target > 1000
    )
      return null;
    previousTick = tick;
  }
  const gates = ghostCourse(seed, level);
  let x = 500,
    target = 500,
    cursor = 0;
  for (let tick = 0; tick < GHOST_TICKS; tick++) {
    if (trace[cursor]?.[0] === tick) target = trace[cursor++]![1];
    const next = advanceGhost(x, target);
    if (ghostCollision(gates, tick, x, next)) return cursor === trace.length ? tick : null;
    x = next;
  }
  return GHOST_TICKS;
}
export function ghostSolution(seed: number): GhostCommand[] {
  const gates = ghostCourse(seed);
  return gates.map((gate, i) => [
    i === 0 ? 0 : gates[i - 1]!.tick + gates[i - 1]!.duration + 1,
    gate.centre,
  ]);
}
export const PERCEPTION_NAMES = [
  "Paper Balance",
  "Missing Fold",
  "Echo Steps",
  "Thread Measure",
  "Shadow Shift",
] as const;
export type PerceptionAnswer = { values: number[]; ms: number };
export type PerceptionBoard = ReturnType<typeof perceptionBoard>;
export function perceptionBoard(seed: number, hard = false, level?: PerceptionLevel) {
  const random = gameRandom(seed ^ 0x51a7);
  const base = {
    left: random(40, 85),
    mass: random(2, 4),
    counter: random(3, 5),
    foldX: random(115, 205),
    foldAngle: random(-20, 20),
    echo: Array.from({ length: hard ? 7 : 5 }, () => random(0, 3)),
    thread: Array.from({ length: 6 }, (_, i) => [25 + i * 54, random(38, 142)] as [number, number]),
    shadow: { x: random(120, 180), y: random(75, 105), dx: random(40, 75), dy: random(-40, 40) },
    hard,
    echoMs: 550,
    shadowMs: 2100,
    tolerances: [60, 55, 25, 150, 85] as number[],
    foldPoints: undefined as [number, number][] | undefined,
  };
  const board = level ? { ...base, ...level } : base;
  const targets = [
    [Math.round(160 + ((160 - board.left) * board.mass) / board.counter)],
    [board.foldX, board.foldAngle],
    board.echo,
    [threadLength(board.thread)],
    [board.shadow.x + board.shadow.dx, board.shadow.y + board.shadow.dy],
  ];
  return { ...board, targets };
}
export function threadLength(points: [number, number][]) {
  return Math.round(
    points
      .slice(1)
      .reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]), 0)
  );
}
export function foldOutline(points?: [number, number][]) {
  if (!points) return "M0 -68L-55 -50L-43 -20L-77 8L-35 65L0 52L35 65L77 8L43 -20L55 -50Z";
  const reverse = points
    .slice(1, -1)
    .reverse()
    .map(([x, y]) => [-x, y]);
  return [...points, ...reverse].map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join("") + "Z";
}
function editDistance(a: number[], b: number[]) {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row.push(
        Math.min(
          row[j - 1]! + 1,
          previous[j]! + 1,
          previous[j - 1]! + Number(a[i - 1] !== b[j - 1])
        )
      );
    previous = row;
  }
  return previous[b.length]!;
}
export function validPerception(board: PerceptionBoard, answers: PerceptionAnswer[]) {
  const ranges = [
    [[0, 320]],
    [
      [0, 320],
      [-45, 45],
    ],
    board.echo.map(() => [0, 3]),
    [[0, 650]],
    [
      [0, 320],
      [0, 180],
    ],
  ];
  return (
    answers.length === 5 &&
    answers.every(
      (answer, i) =>
        Number.isInteger(answer.ms) &&
        answer.ms >= 0 &&
        answer.ms <= 600000 &&
        answer.values.length === ranges[i]!.length &&
        answer.values.every(
          (v, j) => Number.isInteger(v) && v >= ranges[i]![j]![0]! && v <= ranges[i]![j]![1]!
        )
    )
  );
}
export function perceptionScores(board: PerceptionBoard, a: number[][], b = board.targets) {
  const tight = board.hard ? 0.8 : 1;
  const distances = [
    Math.abs(a[0]![0]! - b[0]![0]!) / board.tolerances[0]!,
    Math.hypot(
      (a[1]![0]! - b[1]![0]!) / board.tolerances[1]!,
      (a[1]![1]! - b[1]![1]!) / board.tolerances[2]!
    ),
    editDistance(a[2]!, b[2]!) / board.echo.length,
    Math.abs(a[3]![0]! - b[3]![0]!) / board.tolerances[3]!,
    Math.hypot(a[4]![0]! - b[4]![0]!, a[4]![1]! - b[4]![1]!) / board.tolerances[4]!,
  ];
  const rows = distances.map((d) => Math.round(100 * Math.max(0, 1 - d / tight)));
  return { rows, score: Math.round(rows.reduce((x, y) => x + y, 0) / 5) };
}
export function perceptionGrade(score: number) {
  return score >= 90
    ? "S"
    : score >= 80
      ? "A"
      : score >= 70
        ? "B"
        : score >= 60
          ? "C"
          : score >= 50
            ? "D"
            : "F";
}

const int = (min: number, max: number) => z.number().int().min(min).max(max);
const title = z.string().trim().min(2).max(70);
const gateSchema = z
  .object({
    tick: int(25, 1770),
    centre: int(22, 978),
    half: int(45, 350),
    duration: int(4, 24),
    drift: int(-4, 4),
  })
  .strict();
const point = z.tuple([int(0, 320), int(0, 155)]);
export const ghostLevelSchema = z
  .object({
    game: z.literal("ghost"),
    title,
    gates: z.array(gateSchema).min(1).max(32),
    scrollStart: z.number().min(1).max(5),
    scrollEnd: z.number().min(1).max(7),
  })
  .strict();
export const perceptionLevelSchema = z
  .object({
    game: z.literal("perception"),
    title,
    left: int(25, 135),
    mass: int(1, 6),
    counter: int(1, 6),
    foldX: int(90, 230),
    foldAngle: int(-30, 30),
    foldPoints: z
      .array(z.tuple([int(-76, 0), int(-75, 75)]))
      .min(3)
      .max(10),
    echo: z.array(int(0, 3)).min(3).max(7),
    echoMs: int(350, 1200),
    thread: z.array(point).min(3).max(10),
    shadow: z
      .object({ x: int(20, 300), y: int(20, 160), dx: int(-120, 120), dy: int(-70, 70) })
      .strict(),
    shadowMs: int(1200, 4000),
    hard: z.boolean(),
    tolerances: z.tuple([int(15, 120), int(15, 100), int(8, 50), int(40, 250), int(20, 160)]),
  })
  .strict();
export const dailyLevelSchema = z.discriminatedUnion("game", [
  ghostLevelSchema,
  perceptionLevelSchema,
]);
export type GhostLevel = z.infer<typeof ghostLevelSchema>;
export type PerceptionLevel = z.infer<typeof perceptionLevelSchema>;
export type DailyLevel = z.infer<typeof dailyLevelSchema>;
export function defaultLevel(game: DailyLevel["game"], seed: number, hard = false): DailyLevel {
  if (game === "ghost")
    return {
      game,
      title: "Paper passage",
      gates: ghostCourse(seed).map((g) => {
        const margin = g.half + Math.abs(g.drift) * g.duration;
        return { ...g, centre: Math.max(margin, Math.min(1000 - margin, g.centre)) };
      }),
      scrollStart: 2,
      scrollEnd: 4.5,
    };
  const b = perceptionBoard(seed, hard);
  return {
    game,
    title: "Five ways to see",
    left: b.left,
    mass: b.mass,
    counter: b.counter,
    foldX: b.foldX,
    foldAngle: b.foldAngle,
    foldPoints: [
      [0, -68],
      [-55, -50],
      [-43, -20],
      [-76, 8],
      [-35, 52],
      [0, 70],
    ],
    echo: b.echo,
    echoMs: b.echoMs,
    thread: b.thread,
    shadow: b.shadow,
    shadowMs: b.shadowMs,
    hard,
    tolerances: [60, 55, 25, 150, 85],
  };
}
/** Interval reachability is exact for integer steering, including swept gate edges. */
export function solveAuthoredGhost(level: GhostLevel): {
  trace: GhostCommand[];
  failedTick: number | null;
} {
  let lo = 500,
    hi = 500;
  const bounds: [number, number][] = [];
  for (let tick = 0; tick < GHOST_TICKS; tick++) {
    let nextLo = GHOST_RADIUS,
      nextHi = 1000 - GHOST_RADIUS;
    for (const gate of level.gates) {
      if (Math.abs(tick - gate.tick) > gate.duration) continue;
      const last = gateCentre(gate, tick - 1),
        centre = gateCentre(gate, tick),
        half = gate.half - GHOST_RADIUS;
      lo = Math.max(lo, last - half);
      hi = Math.min(hi, last + half);
      nextLo = Math.max(nextLo, centre - half);
      nextHi = Math.min(nextHi, centre + half);
    }
    if (lo > hi) return { trace: [], failedTick: tick };
    bounds.push([lo, hi]);
    lo = Math.max(nextLo, lo - GHOST_SPEED);
    hi = Math.min(nextHi, hi + GHOST_SPEED);
    if (lo > hi) return { trace: [], failedTick: tick };
  }
  let x = Math.round((lo + hi) / 2);
  const positions: number[] = [];
  for (let tick = GHOST_TICKS - 1; tick >= 0; tick--) {
    positions[tick] = x;
    const [a, b] = bounds[tick]!;
    x = Math.max(a, Math.min(b, x));
  }
  const trace: GhostCommand[] = [];
  positions.forEach((target, tick) => {
    if (!trace.length || trace[trace.length - 1]![1] !== target) trace.push([tick, target]);
  });
  return { trace, failedTick: replayGhost(0, trace, level) === GHOST_TICKS ? null : 0 };
}
export function validateDailyLevel(level: DailyLevel): string[] {
  const parsed = dailyLevelSchema.safeParse(level);
  if (!parsed.success) return parsed.error.issues.map((i) => `${i.path.join(" ")}: ${i.message}`);
  if (level.game === "ghost") {
    const errors: string[] = [];
    if (level.scrollEnd < level.scrollStart)
      errors.push("End scroll speed must be at least the starting speed.");
    if (level.gates.some((g, i) => i > 0 && g.tick <= level.gates[i - 1]!.tick))
      errors.push("Gates must be ordered by distinct times.");
    if (
      level.gates.some(
        (g) =>
          g.tick - g.duration < 1 ||
          g.tick + g.duration >= GHOST_TICKS ||
          g.centre - Math.abs(g.drift) * g.duration - g.half < 0 ||
          g.centre + Math.abs(g.drift) * g.duration + g.half > 1000
      )
    )
      errors.push("Every moving gap must stay inside the track.");
    const solution = solveAuthoredGhost(level);
    if (solution.failedTick !== null)
      errors.push(
        `No safe path at ${(solution.failedTick / 60).toFixed(2)} seconds. Widen or move a gate.`
      );
    return errors;
  }
  const errors: string[] = [];
  const board = perceptionBoard(0, level.hard, level);
  if (board.targets[0]![0]! < 0 || board.targets[0]![0]! > 320)
    errors.push("The balance point must fit on the pencil.");
  if (
    level.foldPoints[0]![0] !== 0 ||
    level.foldPoints.at(-1)![0] !== 0 ||
    level.foldPoints.some((p, i) => i > 0 && p[1] <= level.foldPoints[i - 1]![1])
  )
    errors.push("The fold outline must start/end on the crease and advance from top to bottom.");
  if (threadLength(level.thread) > 650 || threadLength(level.thread) < 40)
    errors.push("The thread length must fit the answer ruler (40–650 units).");
  const { x, y, dx, dy } = level.shadow;
  if (
    Math.hypot(dx, dy) < 20 ||
    [x - dx, x + dx].some((v) => v < 8 || v > 312) ||
    [y - dy, y + dy].some((v) => v < 8 || v > 172)
  )
    errors.push(
      "The shadow start and predicted endpoint must stay on the board, at least 20 units apart from the origin."
    );
  return errors;
}
