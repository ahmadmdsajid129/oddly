/** All features are known before a player sees the content. */
export const RADAR_VERSION = "radar-1";
export const RADAR_TARGETS = ["start", "complete", "solve", "return"] as const;
export type Target = (typeof RADAR_TARGETS)[number];
export type Fact = {
  day: string;
  surface: string;
  family: string;
  content: string;
  mode: string;
  exposed: number;
  started: number;
  completed: number;
  eligible: number;
  solved: number;
  returned: number;
  bands?: number[];
};
export type TestMetrics = {
  n: number;
  brier: number;
  baseline: number;
  logLoss: number;
  calibrationGap: number;
};
export type Model = {
  weights: Record<string, number>;
  baseline: number;
  temporal: TestMetrics | null;
  unseen: TestMetrics | null;
  drift: number | null;
  healthy: boolean;
};
export type Models = Record<Target, Model>;

export const beta = (positive: number, total: number) => (positive + 2) / (total + 4);
export function interval(positive: number, total: number) {
  const n = total + 4,
    p = beta(positive, total),
    z = 1.96;
  const center = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
  const half = (z * Math.sqrt((p * (1 - p) + (z * z) / (4 * n)) / n)) / (1 + (z * z) / n);
  return [Math.max(0, center - half), Math.min(1, center + half)];
}
function targetCounts(fact: Fact, target: Target): readonly [number, number] {
  switch (target) {
    case "start":
      return [fact.started, fact.exposed];
    case "complete":
      return [fact.completed, fact.exposed];
    case "solve":
      return [fact.solved, fact.eligible];
    case "return":
      return [fact.returned, fact.exposed];
  }
}
function bucket(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 0) % 5;
}
function features(x: Pick<Fact, "surface" | "family" | "mode">) {
  return ["bias", `surface:${x.surface}`, `family:${x.surface}:${x.family}`, `mode:${x.mode}`];
}
const sigmoid = (value: number) => 1 / (1 + Math.exp(-value));
export function predict(
  model: Pick<Model, "weights">,
  x: Pick<Fact, "surface" | "family" | "mode">
) {
  return sigmoid(features(x).reduce((value, key) => value + (model.weights[key] ?? 0), 0));
}
export function supports(model: Model, x: Pick<Fact, "surface" | "family" | "mode">) {
  return model.healthy && Object.hasOwn(model.weights, features(x)[1]!);
}
function measure(
  model: Pick<Model, "weights" | "baseline">,
  rows: Fact[],
  target: Target
): TestMetrics | null {
  let n = 0,
    brier = 0,
    baseline = 0,
    predicted = 0,
    actual = 0,
    logLoss = 0;
  for (const row of rows) {
    const [y, count] = targetCounts(row, target);
    if (count < 20) continue;
    const p = Math.max(0.001, Math.min(0.999, predict(model, row)));
    const b = model.baseline;
    n += count;
    predicted += p * count;
    actual += y;
    brier += y * (1 - p) ** 2 + (count - y) * p ** 2;
    baseline += y * (1 - b) ** 2 + (count - y) * b ** 2;
    logLoss -= y * Math.log(p) + (count - y) * Math.log(1 - p);
  }
  return n >= 50
    ? {
        n,
        brier: brier / n,
        baseline: baseline / n,
        logLoss: logLoss / n,
        calibrationGap: Math.abs(actual - predicted) / n,
      }
    : null;
}

function distributionShift(a: Fact[], b: Fact[], target: Target) {
  function mix(rows: Fact[]) {
    const weights = new Map<string, number>();
    let total = 0;
    for (const row of rows) {
      const count = targetCounts(row, target)[1],
        key = `${row.surface}:${row.mode}`;
      if (count < 20) continue;
      weights.set(key, (weights.get(key) ?? 0) + count);
      total += count;
    }
    return { weights, total };
  }
  const before = mix(a),
    after = mix(b);
  if (before.total < 50 || after.total < 50) return null;
  return (
    [...new Set([...before.weights.keys(), ...after.weights.keys()])].reduce(
      (delta, key) =>
        delta +
        Math.abs(
          (before.weights.get(key) ?? 0) / before.total -
            (after.weights.get(key) ?? 0) / after.total
        ),
      0
    ) / 2
  );
}

export function trainRadar(rows: Fact[], boundary: string): Models {
  const known = (row: Fact) => bucket(`${row.surface}:${row.content}`) !== 0;
  const training = rows.filter((row) => row.day < boundary && known(row));
  const recent = rows.filter((row) => row.day >= boundary);
  const result = {} as Models;
  for (const target of RADAR_TARGETS) {
    const relevant = training.filter((row) => targetCounts(row, target)[1] >= 20);
    const [y, n] = relevant.reduce(
      ([y, n], row) => {
        const [positive, total] = targetCounts(row, target);
        return [y! + positive, n! + total];
      },
      [0, 0]
    );
    const baseline = beta(y!, n!);
    const weights: Record<string, number> = { bias: Math.log(baseline / (1 - baseline)) };
    const design = relevant.map((row) => ({
      keys: features(row),
      counts: targetCounts(row, target),
    }));
    const mass = new Map<string, number>();
    for (const {
      keys,
      counts: [, total],
    } of design)
      for (const key of keys) mass.set(key, (mass.get(key) ?? 0) + Math.min(total, 1000));
    for (let step = 0; step < 60; step++) {
      const delta = new Map<string, number>();
      for (const {
        keys,
        counts: [positive, total],
      } of design) {
        const p = sigmoid(keys.reduce((sum, key) => sum + (weights[key] ?? 0), 0));
        const error = Math.min(total, 1000) * (positive / total - p);
        for (const key of keys) delta.set(key, (delta.get(key) ?? 0) + error);
      }
      for (const [key, error] of delta) {
        const prior = weights[key] ?? 0;
        weights[key] =
          prior +
          0.25 * (error / ((mass.get(key) ?? 0) + 100) - (key === "bias" ? 0 : 0.035 * prior));
      }
    }
    const temporal = measure({ weights, baseline }, recent.filter(known), target);
    const unseenRows = recent.filter((row) => !known(row));
    const unseen = measure({ weights, baseline }, unseenRows, target);
    const drift = distributionShift(relevant, recent.filter(known), target);
    const supported = (m: TestMetrics | null) =>
      !!m && m.brier + 0.002 <= m.baseline && m.calibrationGap <= 0.12;
    const healthy =
      new Set(relevant.map((row) => row.day)).size >= 7 &&
      new Set(relevant.map((row) => row.content)).size >= 5 &&
      new Set(unseenRows.map((row) => row.content)).size >= 2 &&
      supported(temporal) &&
      supported(unseen) &&
      (drift ?? 1) <= 0.35;
    result[target] = { weights, baseline, temporal, unseen, drift, healthy };
  }
  return result;
}

/** Estimate conditional time quantiles from anonymized log2-duration histograms. */
export function trainTimeBands(rows: Fact[], boundary: string) {
  const binCount = 16;
  const histogram = () => Array<number>(binCount).fill(0);
  const key = (row: Fact) => `${row.surface}:${row.family}:${row.mode}`;
  const known = (row: Fact) => bucket(`${row.surface}:${row.content}`) !== 0;
  const total = (h: number[]) => h.reduce((n, count) => n + count, 0);
  const global = histogram(),
    groups = new Map<string, number[]>();
  for (const row of rows) {
    if (row.day >= boundary || !known(row) || !row.bands || total(row.bands) < 20) continue;
    const group = groups.get(key(row)) ?? histogram();
    row.bands.forEach((n, i) => {
      group[i] = group[i]! + n;
      global[i] = global[i]! + n;
    });
    groups.set(key(row), group);
  }
  const quantile = (h: number[], q: number) => {
    let at = q * total(h);
    return h.findIndex((n) => (at -= n) <= 0);
  };
  if (total(global) < 50) return { healthy: false, temporal: null, unseen: null, estimates: {} };
  const fallback = [quantile(global, 0.5), quantile(global, 0.9)] as const;
  const estimates: Record<string, { p50: number; p90: number; samples: number }> = {};
  for (const [key, h] of groups) {
    if (total(h) < 50) continue;
    const smoothed = h.map((n, i) => n + (20 * global[i]!) / total(global));
    estimates[key] = {
      p50: quantile(smoothed, 0.5),
      p90: quantile(smoothed, 0.9),
      samples: total(h),
    };
  }
  function score(checkKnown: boolean) {
    let n = 0,
      pinball = 0,
      baseline = 0;
    const loss = (error: number, q: number) => (error >= 0 ? q * error : (q - 1) * error);
    for (const row of rows) {
      if (row.day < boundary || known(row) !== checkKnown || !row.bands || total(row.bands) < 20)
        continue;
      const item = estimates[key(row)];
      row.bands.forEach((count, i) => {
        n += count;
        pinball +=
          (count *
            (loss(i - (item?.p50 ?? fallback[0]), 0.5) +
              loss(i - (item?.p90 ?? fallback[1]), 0.9))) /
          2;
        baseline += (count * (loss(i - fallback[0], 0.5) + loss(i - fallback[1], 0.9))) / 2;
      });
    }
    return n >= 50 ? { n, pinball: pinball / n, baseline: baseline / n } : null;
  }
  const temporal = score(true),
    unseen = score(false);
  const healthy =
    !!temporal &&
    !!unseen &&
    temporal.pinball + 0.01 <= temporal.baseline &&
    unseen.pinball + 0.01 <= unseen.baseline;
  return { healthy, temporal, unseen, estimates: healthy ? estimates : {} };
}
