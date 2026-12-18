import { SCENE,FLOW,flowProof,type Puzzle, lab, gameOf, mirror, ink, shifts, tilt } from "@oddly/shared";
export function ticketProof(p: Puzzle, item: number) {
  if(p.game?.kind===SCENE)return p.game.proofs?.[item]??[];
  if(p.game?.kind===FLOW)return flowProof(p,item);
  const a = p.left.indexOf(item),
    b = p.right.indexOf(item);
  if (p.game && p.game.kind >= 8) {
    const { k, answer, start, step } = lab(p, a);
    if (k === 8) return [item * 20 + 10, 50];
    if (k === 9) return [a, lab(p, a).hidden];
    if (k === 13) return [a, (start + 4 * step) % 5];
    if (k === 14 || k === 15)
      return [
        a,
        ...Array.from({ length: 33 }, (_, j) => [
          Math.round(50 + 40 * Math.cos((j * Math.PI) / 16)),
          Math.round(50 + 40 * Math.sin((j * Math.PI) / 16)),
        ]).flat(),
      ];
    return [a, k === 16 ? 30 + answer * 10 : answer];
  }
  switch (p.game?.kind ?? gameOf(p.day)) {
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
