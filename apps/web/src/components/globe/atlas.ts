import { centres } from "@oddly/shared/atlas";
import { GLOBE_COLORS as c } from "./globePalette";
export type Point = [number, number];
export type Trip = { date: string; code: string; coords: Point };
export type Region = {
  code: string;
  coords: Point;
  winners: number[];
  shares: number[];
  agreement: number | null;
};
export type Question = {
  position: number;
  prompt: string;
  labels: string[];
  regions: Region[];
  mine: number;
};
export type Atlas = {
  today: string;
  date: string;
  signed: boolean;
  home: Point | null;
  trail: Trip[];
  questions: Question[];
};
export type Flight = { from: Point; to: Point; id: string };
export type Tools = {
  paint: Map<string, string>;
  select: (code: string) => void;
  focus?: { coords: Point };
  flight?: Flight;
  hidden?: Point;
  find: () => void;
};
const names = new Intl.DisplayNames("en", { type: "region" });
export const country = (code: string) =>
  /^[A-Z]{2}$/.test(code) ? (names.of(code) ?? code) : code;
export const palette = [c.violet, c.mint, c.sun, c.coral, c.lilac, c.cream, c.ink];
export function rankings(qs: Question[]) {
  const scores = new Map<string, { values: number[]; coords: Point }>();
  for (const q of qs)
    for (const r of q.regions)
      if (r.agreement != null) {
        const row = scores.get(r.code) ?? { values: [], coords: r.coords };
        row.values.push(r.agreement);
        scores.set(r.code, row);
      }
  return [...scores]
    .filter(([, s]) => s.values.length === 5)
    .map(([code, s]) => ({
      code,
      coords: s.coords,
      score: Math.round(s.values.reduce((a, b) => a + b, 0) / 5),
    }))
    .sort((a, b) => b.score - a.score || a.code.localeCompare(b.code));
}
export function secret(day: string) {
  const n = Math.floor(Date.parse(day) / 86400000);
  const choices = [...centres.keys()].filter((code) => Math.abs(centres.get(code)![0]) < 55);
  const code = choices[(((n * 41) % choices.length) + choices.length) % choices.length]!;
  return {
    code,
    coords: centres.get(code)!,
    pattern: Array.from(
      { length: 4 },
      (_, i) => Math.floor(Math.abs(Math.sin(n * 9 + i * 73)) * 1000) % 4
    ),
  };
}
