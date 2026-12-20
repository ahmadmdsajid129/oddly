import { expect, it } from "vitest";
import {
  defaultLevel,
  validateDailyLevel,
  solveAuthoredGhost,
  replayGhost,
  perceptionBoard,
  perceptionScores,
  foldOutline,
  type GhostLevel,
  type PerceptionLevel,
} from "./daily-games";
it("validates generated authoring templates and proves custom tracks using actual replay", () => {
  for (let seed = 0; seed < 200; seed++) {
    const level = defaultLevel("ghost", seed) as GhostLevel;
    expect(validateDailyLevel(level), `seed ${seed}`).toEqual([]);
    expect(replayGhost(seed, solveAuthoredGhost(level).trace, level)).toBe(1800);
  }
  const tight: GhostLevel = {
    game: "ghost",
    title: "Impossible",
    scrollStart: 2,
    scrollEnd: 4,
    gates: [
      { tick: 25, centre: 80, half: 45, duration: 4, drift: 0 },
      { tick: 26, centre: 920, half: 45, duration: 4, drift: 0 },
    ],
  };
  expect(validateDailyLevel(tight)).not.toHaveLength(0);
  expect(solveAuthoredGhost(tight).failedTick).not.toBeNull();
  const good: GhostLevel = {
    ...tight,
    title: "Two gates",
    gates: [
      { tick: 100, centre: 250, half: 90, duration: 12, drift: 2 },
      { tick: 450, centre: 750, half: 100, duration: 12, drift: -2 },
    ],
  };
  expect(validateDailyLevel(good)).toEqual([]);
  expect(replayGhost(42, solveAuthoredGhost(good).trace, good)).toBe(1800);
});
it("derives all five targets and scores from authored geometry, and rejects bad geometry", () => {
  const level = defaultLevel("perception", 42) as PerceptionLevel;
  const custom: PerceptionLevel = {
    ...level,
    title: "Custom perception",
    left: 80,
    mass: 2,
    counter: 4,
    foldX: 150,
    foldAngle: 15,
    echo: [3, 1, 2, 0],
    echoMs: 750,
    thread: [
      [20, 20],
      [120, 20],
      [120, 120],
    ],
    shadow: { x: 160, y: 90, dx: 50, dy: 20 },
    shadowMs: 2500,
  };
  expect(validateDailyLevel(custom)).toEqual([]);
  const board = perceptionBoard(999, false, custom);
  expect(board.targets).toEqual([[200], [150, 15], [3, 1, 2, 0], [200], [210, 110]]);
  expect(perceptionScores(board, board.targets).score).toBe(100);
  expect(foldOutline(custom.foldPoints)).toContain("L55 -50");
  expect(
    validateDailyLevel({ ...custom, shadow: { x: 30, y: 30, dx: 100, dy: 0 } })
  ).not.toHaveLength(0);
  expect(validateDailyLevel({ ...custom, mass: 6, counter: 1 })).not.toHaveLength(0);
});
