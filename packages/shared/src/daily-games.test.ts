import { expect, it } from "vitest";
import {
  ghostCourse,
  ghostSolution,
  replayGhost,
  GHOST_TICKS,
  perceptionBoard,
  perceptionScores,
  validPerception,
  perceptionGrade,
} from "./daily-games";
it("generates reachable reproducible ghost courses across 1000 seeds", () => {
  for (let seed = 0; seed < 1000; seed++) {
    expect(ghostCourse(seed)).toEqual(ghostCourse(seed));
    expect(replayGhost(seed, ghostSolution(seed))).toBe(GHOST_TICKS);
  }
  expect(replayGhost(10, [[0, 1001]])).toBeNull();
  expect(
    replayGhost(10, [
      [0, 500],
      [0, 100],
    ])
  ).toBeNull();
  expect(replayGhost(10, [[0, 0]])).toBeLessThan(1800);
});
it("scores truth and symmetric perception sync with bounded five-task inputs", () => {
  for (const hard of [false, true]) {
    const board = perceptionBoard(42, hard);
    const answers = board.targets.map((values) => ({ values, ms: 4000 }));
    expect(validPerception(board, answers)).toBe(true);
    expect(perceptionScores(board, board.targets).score).toBe(100);
    const other = board.targets.map((row) => [...row]);
    other[0]![0] = 0;
    expect(perceptionScores(board, other).score).toBeLessThan(100);
    expect(perceptionScores(board, board.targets, other)).toEqual(
      perceptionScores(board, other, board.targets)
    );
    expect(validPerception(board, answers.slice(0, 4))).toBe(false);
  }
  expect(perceptionGrade(90)).toBe("S");
  expect(perceptionGrade(49)).toBe("F");
});
