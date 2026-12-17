import { type Puzzle, gameOf, mirror, ink, shifts, tilt } from "@oddly/shared";
export function ticketProof(p: Puzzle, item: number) {
  const a = p.left.indexOf(item),
    b = p.right.indexOf(item);
  switch (gameOf(p.day)) {
    case 0:
      return [a, ...[0, 1, 2, 3].map((i) => 4 - tilt(p, item, i))];
    case 1:
      return [a, b, a];
    case 2:
      return [a, ...ink(p, item)];
    case 3:
      return Array.from({ length: 6 }, (_, i) => (a + 2 * i) % 5);
    case 4:
      for (let x = 0; x < 4; x++)
        for (let y = x + 1; y < 4; y++) if (mirror(p, a, x) === mirror(p, a, y)) return [a, x, y];
      throw Error();
    case 5:
      return [a, b];
    default: {
      const [x, y] = shifts(p);
      return [a, (a + x!) % 5, (a + x! + y!) % 5];
    }
  }
}
