import blossom from "edmonds-blossom-fixed";
import { createHmac } from "node:crypto";
import { submissionSimilarity, type StoredAnswer, type Prisma } from "@oddly/shared";
import { prisma } from "./db.js";

type Entry = {
  id: string;
  player_id: string;
  answers: StoredAnswer[];
  rhythm: unknown;
  player: { region: string; account_id: string | null; did: string };
};
type History = Map<string, Map<string, string>>;
const key = (a: string, b: string) => JSON.stringify(a < b ? [a, b] : [b, a]);

export function historyScore(a: History, b: History) {
  let days = 0,
    total = 0,
    agree = 0;
  for (const [date, answers] of a) {
    const other = b.get(date);
    if (!other) continue;
    let shared = false;
    for (const [q, v] of answers)
      if (other.has(q)) {
        shared = true;
        total++;
        if (other.get(q) === v) agree++;
      }
    if (shared) days++;
  }
  return { days, score: days >= 5 ? (agree + 2) / (total + 4) : 0 };
}

function rhythmProfiles(rows: Entry[]) {
  const samples = new Map<string, number[]>();
  const raw = rows.map((row) => {
    const times = new Map<string, number>();
    for (const { question_id: q } of row.answers) {
      const ms = (row.rhythm as Record<string, number> | null)?.[q];
      if (typeof ms === "number" && ms >= 250 && ms <= 30000) {
        times.set(q, Math.log(ms));
        if (!samples.has(q)) samples.set(q, []);
        samples.get(q)!.push(Math.log(ms));
      }
    }
    return times;
  });
  const typical = new Map<string, number>();
  for (const [q, s] of samples)
    if (s.length >= 5) typical.set(q, s.sort((a, b) => a - b)[Math.floor(s.length / 2)]!);
  return raw.map((times) => {
    const profile = new Map<string, number>();
    for (const [q, t] of times) if (typical.has(q)) profile.set(q, t - typical.get(q)!);
    const pace = [...profile.values()].reduce((x, y) => x + y, 0) / Math.max(1, profile.size);
    for (const [q, t] of profile) profile.set(q, t - pace);
    return profile;
  });
}
export function rhythmScore(a: Map<string, number>, b: Map<string, number>) {
  let sum = 0,
    n = 0;
  for (const [q, t] of a)
    if (b.has(q)) {
      sum += Math.exp(-Math.abs(t - b.get(q)!));
      n++;
    }
  return n >= 4 ? sum / n : null;
}

type Edge = { i: number; j: number; s: number; days: number; signals: number[] };
const reasons = ["history_agreement", "rhythm", "discovery", "cross_culture", "deterministic_hash"];
function compare(a: Edge, b: Edge) {
  for (let k = 0; k < a.signals.length; k++) {
    const diff = b.signals[k]! - a.signals[k]!;
    if (diff) return diff;
  }
  return 0;
}
export function optimize(edges: number[][]) {
  return blossom(edges, true) as number[];
}

export async function lockPairs(
  drop: { id: string; drop_date: Date; lane_id: string | null },
  rows: Entry[],
  formats: Map<string, string>,
  weights: Map<string, Map<string, number>>
) {
  const range = { gte: new Date(+drop.drop_date - 28 * 86400000), lt: drop.drop_date };
  const [past, met, blocks] = await Promise.all([
    prisma.submission.findMany({
      where: { lane_id: drop.lane_id, drop_date: range, is_bot_flagged: false },
      select: { player_id: true, drop_id: true, answers: true },
    }),
    prisma.match.findMany({
      where: { lane_id: drop.lane_id, drop_date: range, is_mutual: true, is_provisional: false },
      select: { player_a_id: true, player_b_id: true },
    }),
    prisma.block.findMany({ select: { blocker_id: true, blocked_id: true } }),
  ]);
  const histories = new Map<string, History>();
  for (const p of past) {
    if (!histories.has(p.player_id)) histories.set(p.player_id, new Map());
    histories
      .get(p.player_id)!
      .set(
        p.drop_id,
        new Map(
          (p.answers as unknown as StoredAnswer[]).map((a) => [
            a.question_id,
            JSON.stringify(a.value),
          ])
        )
      );
  }
  const recent = new Set(met.map((m) => key(m.player_a_id, m.player_b_id)));
  const excluded = new Set(blocks.map((b) => key(b.blocker_id, b.blocked_id)));
  const records = assignPairs(drop, rows, formats, weights, histories, recent, excluded);
  const now = new Date();
  await prisma.$transaction(
    async (tx) => {
      const claimed = await tx.drop.updateMany({
        where: { id: drop.id, pairing_locked_at: null },
        data: { pairing_locked_at: now },
      });
      if (!claimed.count) return;
      await tx.$executeRaw`UPDATE submissions SET rhythm=NULL WHERE drop_id=${drop.id} AND rhythm IS NOT NULL`;
      await tx.match.deleteMany({ where: { drop_id: drop.id, is_provisional: true } });
      for (let i = 0; i < records.length; i += 500)
        await tx.match.createMany({ data: records.slice(i, i + 500) });
    },
    { timeout: 120000 }
  );
}

// Pure assignment shared by the daily batch and isolated QA runs.
export function assignPairs(
  drop: { id: string; drop_date: Date; lane_id: string | null },
  rows: Entry[],
  formats: Map<string,string>,
  weights: Map<string,Map<string,number>>,
  histories: Map<string,History>,
  recent: Set<string>,
  excluded: Set<string>
) {
  const profiles = rhythmProfiles(rows);
  const records: Prisma.MatchCreateManyInput[] = [];
  const now = new Date();
  // Keep cubic solver memory bounded. Large Drops cluster similar vectors first.
  const order = rows
    .map((r, i) => ({
      i,
      vector: JSON.stringify(
        [...r.answers]
          .sort((a, b) => a.question_id.localeCompare(b.question_id))
          .map((a) => a.value)
      ),
    }))
    .sort(
      (a, b) =>
        a.vector.localeCompare(b.vector) || rows[a.i]!.player_id.localeCompare(rows[b.i]!.player_id)
    );
  const remaining: number[] = [];
  function solve(ids: number[], last: boolean) {
    const edges: Edge[] = [];
    const choices = ids.map(() => [] as Edge[]);
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const x = ids[i]!,
          y = ids[j]!,
          a = rows[x]!,
          b = rows[y]!,
          pair = key(a.player_id, b.player_id);
        if (
          excluded.has(pair) ||
          a.player.did === b.player.did ||
          (a.player.account_id && a.player.account_id === b.player.account_id)
        )
          continue;
        const s = submissionSimilarity(
          a.answers,
          b.answers,
          undefined,
          formats,
          weights.get(a.id),
          weights.get(b.id)
        );
        if (!Number.isFinite(s)) continue;
        const h = historyScore(
          histories.get(a.player_id) ?? new Map(),
          histories.get(b.player_id) ?? new Map()
        );
        const hash = createHmac("sha256", drop.id).update(pair).digest().readUInt32BE();
        const cross = Boolean(
          a.player.region && b.player.region && a.player.region !== b.player.region
        );
        const edge = {
          i,
          j,
          s,
          days: h.days,
          signals: [
            h.score,
            rhythmScore(profiles[x]!, profiles[y]!) ?? 0.5,
            Number(!recent.has(pair)),
            Number(cross),
            hash,
          ],
        };
        edges.push(edge);
        choices[i]!.push(edge);
        choices[j]!.push(edge);
      }
    // Rank secondary preferences separately so their total cannot outweigh
    // a single unit of the primary (basis point) objective.
    const peaks = choices.map((list) => list.reduce((m, e) => Math.max(m, e.s), 0));
    const primary = (e: Edge) => {
      const best = Math.min(peaks[e.i]!, peaks[e.j]!);
      return e.s >= Math.max(peaks[e.i]!, peaks[e.j]!) - 0.01 ? best : e.s;
    };
    edges.sort(compare);
    const scale = edges.length * ids.length + 1;
    const partners = optimize(
      edges.map((e, k) => [e.i, e.j, Math.round(primary(e) * 10000) * scale + edges.length - k])
    );
    for (let i = 0; i < ids.length; i++) {
      const partner = partners[i] ?? -1;
      if (partner >= 0 && partner < i) continue;
      if (partner < 0 && !last) {
        remaining.push(ids[i]!);
        continue;
      }
      const options = choices[i]!.sort((a, b) => b.s - a.s || compare(a, b));
      const selected =
        partner < 0 ? options[0] : options.find((e) => e.i === partner || e.j === partner);
      if (!selected) continue;
      const ties = options.filter((e) => e.s >= options[0]!.s - 0.01);
      const alt = ties.find((e) => e !== selected);
      const k = alt ? selected.signals.findIndex((v, n) => v !== alt.signals[n]) : -1;
      const a = rows[ids[i]!]!,
        b = rows[ids[selected.i === i ? selected.j : selected.i]!]!;
      records.push({
        drop_id: drop.id,
        drop_date: drop.drop_date,
        lane_id: drop.lane_id,
        player_a_id: a.player_id,
        player_b_id: b.player_id,
        submission_a_id: a.id,
        submission_b_id: b.id,
        similarity_score: selected.s,
        is_provisional: false,
        is_mutual: partner >= 0,
        history_days: selected.days,
        tie_group_size: ties.length,
        tie_break_reason:
          selected !== options[0]
            ? "assignment"
            : alt && primary(alt) === primary(selected) && k >= 0
              ? reasons[k]
              : "similarity",
        finalized_at: now,
      });
    }
  }
  for (let start = 0; start < order.length; start += 200) {
    const ids = order.slice(start, start + 200).map((x) => x.i);
    solve([...remaining.splice(0), ...ids], start + 200 >= order.length);
  }
  return records;
}
