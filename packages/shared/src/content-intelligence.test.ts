import { describe, it, expect } from "vitest";
import {
  beta,
  interval,
  predict,
  supports,
  trainRadar,
  trainTimeBands,
  type Fact,
} from "./content-intelligence-model.js";

function examples() {
  const rows: Fact[] = [];
  for (let day = 1; day <= 20; day++)
    for (const [surface, rate] of [
      ["sprint", 0.85],
      ["perception", 0.22],
    ] as const)
      for (let revision = 0; revision < 10; revision++)
        rows.push({
          day: `2026-12-${String(day).padStart(2, "0")}`,
          surface,
          family: revision % 2 === 0 ? "logic" : "memory",
          content: `${surface}-${revision}`,
          mode: "daily",
          exposed: 100,
          started: rate * 100,
          completed: Math.floor(rate * 80),
          eligible: 100,
          solved: rate * 100,
          returned: Math.floor(rate * 65),
        });
  return rows;
}
describe("free Content Radar models", () => {
  it("reproduces training, improves held-out calibration and hides cold estimates", () => {
    const rows = examples(),
      end = "2026-12-15",
      models = trainRadar(rows, end);
    expect(trainRadar(rows, end)).toEqual(models);
    expect(trainRadar([], end).start.healthy).toBe(false);
    expect(models.start.healthy).toBe(true);
    expect(models.start.temporal!.brier).toBeLessThan(models.start.temporal!.baseline);
    expect(models.start.unseen!.brier).toBeLessThan(models.start.unseen!.baseline);
    const sample = { surface: "sprint", family: "logic", mode: "daily" };
    expect(supports(models.start, sample)).toBe(true);
    expect(predict(models.start, sample)).toBeGreaterThan(0.75);
    expect(supports(models.start, { ...sample, surface: "new" })).toBe(false);
    const [low, high] = interval(12, 20);
    expect(low).toBeLessThan(beta(12, 20));
    expect(high).toBeGreaterThan(beta(12, 20));
  });
  it("holds out future responses and fails its serving gates under drift or calibration loss", () => {
    const rows = examples(),
      end = "2026-12-15",
      before = trainRadar(rows, end);
    const corrupted = rows.map((row) =>
      row.day < end ? row : { ...row, started: row.exposed - row.started }
    );
    const after = trainRadar(corrupted, end);
    expect(after.start.weights).toEqual(before.start.weights);
    expect(after.start.healthy).toBe(false);
    const shifted = rows.filter((row) => row.day < end || row.surface === "sprint");
    expect(trainRadar(shifted, end).start.drift).toBeGreaterThan(0.35);
    expect(trainRadar(shifted, end).start.healthy).toBe(false);
  });
  it("predicts completed-time bands only when both held-out splits beat a pooled baseline", () => {
    const date = "2026-12-15";
    const rows = examples().map((row) => ({
      ...row,
      bands: Array.from({ length: 16 }, (_, i) =>
        i === (row.surface === "sprint" ? 2 : 7) ? 100 : 0
      ),
    }));
    expect(trainTimeBands([], date).healthy).toBe(false);
    const trained = trainTimeBands(rows, date);
    expect(trained.healthy).toBe(true);
    expect(trained.estimates["sprint:logic:daily"]?.p50).toBe(2);
    expect(trained.estimates["perception:memory:daily"]?.p90).toBe(7);
  });
});
