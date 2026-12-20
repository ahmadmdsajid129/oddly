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
export function ghostCourse(seed: number): GhostGate[] {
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
export function replayGhost(seed: number, trace: GhostCommand[]): number | null {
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
  const gates = ghostCourse(seed);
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
export function perceptionBoard(seed: number, hard = false) {
  const random = gameRandom(seed ^ 0x51a7);
  const left = random(40, 85),
    mass = random(2, 4),
    counter = random(3, 5);
  const foldX = random(115, 205),
    foldAngle = random(-20, 20);
  const echo = Array.from({ length: hard ? 7 : 5 }, () => random(0, 3));
  const thread = Array.from({ length: 6 }, (_, i) => [25 + i * 54, random(38, 142)] as const);
  const shadow = {
    x: random(120, 180),
    y: random(75, 105),
    dx: random(40, 75),
    dy: random(-40, 40),
  };
  const targets = [
    [Math.round(160 + ((160 - left) * mass) / counter)],
    [foldX, foldAngle],
    echo,
    [
      Math.round(
        thread
          .slice(1)
          .reduce((sum, p, i) => sum + Math.hypot(p[0] - thread[i]![0], p[1] - thread[i]![1]), 0)
      ),
    ],
    [shadow.x + shadow.dx, shadow.y + shadow.dy],
  ];
  return { left, mass, counter, foldX, foldAngle, echo, thread, shadow, targets, hard };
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
    Math.abs(a[0]![0]! - b[0]![0]!) / 60,
    Math.hypot((a[1]![0]! - b[1]![0]!) / 55, (a[1]![1]! - b[1]![1]!) / 25),
    editDistance(a[2]!, b[2]!) / board.echo.length,
    Math.abs(a[3]![0]! - b[3]![0]!) / 150,
    Math.hypot(a[4]![0]! - b[4]![0]!, a[4]![1]! - b[4]![1]!) / 85,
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
