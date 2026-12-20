import { expect, it } from "vitest";
import {
  DUO_KINDS,
  duoKind,
  duoPuzzle,
  duoResult,
  validDuoInput,
  shortestCircuit,
  type DuoPuzzle,
  type DuoInput,
} from "./duo";
function perfect(puzzle: DuoPuzzle): [DuoInput, DuoInput] {
  switch (puzzle.kind) {
    case "circuit":
      return [shortestCircuit(puzzle.parts[0]), shortestCircuit(puzzle.parts[1])];
    case "mirror":
      return puzzle.targets;
    case "rule":
      return [[puzzle.targets[0]], [puzzle.targets[1]]];
    case "words":
      return [
        [0, 1, 2, 3, 4],
        [0, 1, 2, 3, 4],
      ];
  }
}
it("generates solvable and repeatable two-part challenges across 1000 daily seeds", () => {
  for (let seed = 0; seed < 1000; seed++) {
    const kind = DUO_KINDS[seed % 4]!;
    const puzzle = duoPuzzle(kind, seed);
    expect(duoPuzzle(kind, seed)).toEqual(puzzle);
    const [a, b] = perfect(puzzle);
    expect(validDuoInput(puzzle.parts[0], a)).toBe(true);
    expect(validDuoInput(puzzle.parts[1], b)).toBe(true);
    expect(duoResult(puzzle, a, b)?.score).toBe(100);
    if (puzzle.kind === "circuit")
      expect(Math.floor(puzzle.parts[0].end / 4)).toBe(Math.floor(puzzle.parts[1].start / 4));
  }
  expect(new Set(Array.from({ length: 4 }, (_, i) => duoKind(21000 + i))).size).toBe(4);
});
it("rejects forged, repeated or disconnected routes and scores differences honestly", () => {
  const circuit = duoPuzzle("circuit", 42);
  expect(duoResult(circuit, [0, 19], [0, 19])).toBeNull();
  const word = duoPuzzle("words", 42);
  expect(duoResult(word, [0, 1, 2, 3, 4], [1, 2, 3, 4, 5])?.score).toBe(0);
  expect(duoResult(word, [0, 0, 0, 0, 99], [0, 0, 0, 0, 0])).toBeNull();
  const mirror = duoPuzzle("mirror", 42);
  expect(duoResult(mirror, Array(6).fill(-1), Array(6).fill(0))).toBeNull();
});
