import { prisma } from "./client.js";
import { offsetDate, todayDropDate } from "@oddly/shared";

export const scrapbookStamps = ["spark", "same-page", "surprise", "remember"] as const;
export type ScrapbookStamp = (typeof scrapbookStamps)[number];

type LockedRow = {
  submission_id: string;
  drop_id: string;
  date: string;
  lane: string;
  similarity: number;
  peer: string;
};
type CalendarRow = { date: string; lane: string; count: number };
type SavedRow = { submission_id: string; date: string; stamp: ScrapbookStamp; saved_at: Date };

async function lockedRows(ids: string[], submission?: string, date?: string) {
  // Resolve repeat partners by account where possible. IDs stay server-side.
  return prisma.$queryRaw<LockedRow[]>`
    SELECT s.id AS submission_id,s.drop_id,to_char(s.drop_date,'YYYY-MM-DD') AS date,
      l.slug AS lane,m.similarity_score AS similarity,coalesce(p.account_id,p.id) AS peer
    FROM submissions s
    JOIN matches m ON m.drop_date=s.drop_date AND m.drop_id=s.drop_id
      AND (m.player_a_id=s.player_id OR m.player_b_id=s.player_id)
    JOIN players p ON p.id=CASE WHEN m.player_a_id=s.player_id THEN m.player_b_id ELSE m.player_a_id END
    JOIN lanes l ON l.id=s.lane_id
    JOIN drops d ON d.id=s.drop_id AND d.closes_at<=now() AND d.pairing_locked_at IS NOT NULL
    LEFT JOIN accounts a ON a.id=p.account_id
    WHERE s.player_id=ANY(${ids}::text[]) AND NOT s.is_bot_flagged
      AND (${submission ?? null}::text IS NULL OR s.id=${submission ?? null})
      AND (${date ?? null}::date IS NULL OR s.drop_date=${date ?? null}::date)
      AND s.is_synthetic IS NOT TRUE AND m.is_synthetic IS NOT TRUE
      AND m.is_mutual AND NOT m.is_provisional AND p.is_synthetic IS NOT TRUE
      AND a.deleted_at IS NULL AND NOT(p.id=ANY(${ids}::text[]))
      AND NOT EXISTS(
        SELECT 1 FROM blocks b
        WHERE (b.blocker_id=ANY(${ids}::text[]) AND b.blocked_id IN
          (SELECT id FROM players WHERE id=p.id OR (p.account_id IS NOT NULL AND account_id=p.account_id)))
        OR (b.blocked_id=ANY(${ids}::text[]) AND b.blocker_id IN
          (SELECT id FROM players WHERE id=p.id OR (p.account_id IS NOT NULL AND account_id=p.account_id)))
      )
    ORDER BY s.drop_date,s.id`;
}

function publicTwin(row: LockedRow) {
  const { peer: _peer, ...safe } = row;
  return safe;
}

export async function saveScrapbook(
  account: string,
  ids: string[],
  submission: string,
  date: string,
  stamp: ScrapbookStamp | null
) {
  if (!stamp) {
    await prisma.$executeRaw`DELETE FROM twin_scrapbook WHERE account_id=${account} AND submission_id=${submission} AND drop_date=${new Date(date)}`;
    return true;
  }
  const eligible = await lockedRows(ids, submission, date);
  if (!eligible.some((row) => row.submission_id === submission && row.date === date)) return false;
  await prisma.$executeRaw`INSERT INTO twin_scrapbook(account_id,submission_id,drop_date,stamp)
    VALUES(${account},${submission},${new Date(date)},${stamp})
    ON CONFLICT(account_id,submission_id,drop_date) DO UPDATE SET stamp=excluded.stamp`;
  return true;
}

export function monthBounds(month: string) {
  const first = new Date(month + "-01T00:00:00Z");
  const next = new Date(first);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { first, next };
}

export function milestones(rows: LockedRow[], days: number) {
  const peers = new Map<string, Set<string>>();
  for (const row of rows) {
    const dates = peers.get(row.peer) ?? new Set<string>();
    dates.add(row.date);
    peers.set(row.peer, dates);
  }
  return [
    {
      id: "first-drop",
      title: "First page",
      description: "Play your first Drop",
      value: days,
      target: 1,
    },
    {
      id: "first-twin",
      title: "First Twin",
      description: "Find a confirmed mutual Twin",
      value: rows.length,
      target: 1,
    },
    {
      id: "perfect",
      title: "In perfect sync",
      description: "Reach 100% agreement with a confirmed Twin",
      value: rows.filter((r) => r.similarity === 1).length,
      target: 1,
    },
    {
      id: "reunion",
      title: "Hello again",
      description: "Match with the same Twin on different days",
      value: [...peers.values()].filter((v) => v.size >= 2).length,
      target: 1,
    },
    {
      id: "week",
      title: "Seven pages",
      description: "Play on seven distinct days",
      value: days,
      target: 7,
    },
    {
      id: "collection",
      title: "Five coincidences",
      description: "Find five confirmed Twins",
      value: rows.length,
      target: 5,
    },
  ];
}

export async function journalOverview(ids: string[], account: string | null, month: string) {
  const today = todayDropDate(),
    { first, next } = monthBounds(month);
  if (!ids.length)
    return {
      calendar: [],
      firstDay: null,
      milestones: milestones([], 0),
      scrapbook: [],
      flashbacks: [],
      today,
    };
  const [calendar, days, twins, saved] = await Promise.all([
    prisma.$queryRaw<CalendarRow[]>`
      SELECT to_char(s.drop_date,'YYYY-MM-DD') AS date,l.slug AS lane,count(*)::int AS count
      FROM submissions s JOIN lanes l ON l.id=s.lane_id
      WHERE s.player_id=ANY(${ids}::text[]) AND s.drop_date>=${first} AND s.drop_date<${next}
        AND s.is_synthetic IS NOT TRUE AND NOT s.is_bot_flagged GROUP BY 1,2 ORDER BY 1,2`,
    prisma.$queryRaw<
      { date: string }[]
    >`SELECT DISTINCT to_char(s.drop_date,'YYYY-MM-DD') AS date FROM submissions s
      WHERE s.player_id=ANY(${ids}::text[]) AND s.is_synthetic IS NOT TRUE AND NOT s.is_bot_flagged ORDER BY 1`,
    lockedRows(ids),
    account
      ? prisma.$queryRaw<
          SavedRow[]
        >`SELECT submission_id,to_char(drop_date,'YYYY-MM-DD') AS date,stamp,saved_at
      FROM twin_scrapbook WHERE account_id=${account} ORDER BY saved_at DESC,submission_id`
      : Promise.resolve([]),
  ]);
  const lastWeek = offsetDate(today, -7);
  const previousMonth = new Date(today + "T00:00:00Z");
  previousMonth.setUTCDate(1);
  previousMonth.setUTCMonth(previousMonth.getUTCMonth() - 1);
  const lastMonth = previousMonth.toISOString().slice(0, 8) + today.slice(8);
  const available = new Set(days.map((d) => d.date));
  const flashbacks = [
    ...days
      .filter((d) => d.date < today && d.date.slice(5) === today.slice(5))
      .reverse()
      .map((d) => ({ date: d.date, label: "On this date" })),
    ...(available.has(lastMonth) ? [{ date: lastMonth, label: "One month ago" }] : []),
    ...(available.has(lastWeek) ? [{ date: lastWeek, label: "One week ago" }] : []),
  ].filter((d, i, all) => all.findIndex((x) => x.date === d.date) === i);
  const twinMap = new Map(twins.map((t) => [t.submission_id + ":" + t.date, t]));
  return {
    calendar,
    firstDay: days[0]?.date ?? null,
    milestones: milestones(twins, days.length),
    today,
    flashbacks,
    scrapbook: saved.flatMap((s) => {
      const t = twinMap.get(s.submission_id + ":" + s.date);
      return t ? [{ ...publicTwin(t), stamp: s.stamp, saved_at: s.saved_at.toISOString() }] : [];
    }),
  };
}

type Choice = { label: string; value: string };
function choicesFrom(value: unknown): Choice[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (v): v is Choice => typeof v?.label === "string" && typeof v?.value === "string"
  );
}

type QuestionRow = {
  id: string;
  format: string;
  type: string;
  payload: unknown;
  options: unknown;
  answerOptions: Choice[];
};
export function displayAnswer(q: QuestionRow, value: unknown) {
  const payload = q.payload as Record<string, unknown>;
  if (!payload || typeof payload.prompt !== "string") return null;
  const list =
    [
      q.answerOptions,
      choicesFrom(payload.options),
      choicesFrom(payload.items),
      choicesFrom(payload.swatches),
      choicesFrom(payload.illustrations),
      choicesFrom(payload.chips),
      choicesFrom(q.options),
    ].find((a) => a.length) ?? [];
  let label: string;
  if (
    typeof value === "number" &&
    Number.isFinite(value) &&
    (q.type === "number" || q.format === "slider7")
  ) {
    const min = typeof payload.min === "number" ? payload.min : 1;
    const max = typeof payload.max === "number" ? payload.max : q.format === "slider7" ? 7 : 50;
    if (value < min || value > max) return null;
    label = String(value) + " / " + max;
  } else {
    const values = Array.isArray(value) ? value : [value];
    const labels = values.map((v) => list.find((c) => c.value === v)?.label);
    if (!values.length || labels.some((l) => !l)) return null;
    if (q.format !== "rank3") labels.sort();
    label = labels.join(q.format === "rank3" ? " > " : " + ");
  }
  const key = JSON.stringify([
    payload.prompt,
    q.format,
    q.type,
    list.map((c) => c.label + "=" + c.value).sort(),
    payload.min,
    payload.max,
    payload.left_label,
    payload.right_label,
    payload.unit,
  ]);
  return { prompt: payload.prompt, label, key };
}

export async function answerJournal(ids: string[], month: string) {
  if (!ids.length) return { entries: [], comparisons: [] };
  const { first, next } = monthBounds(month);
  const earlier = new Date(+first - 90 * 86400000);
  const rows = await prisma.submission.findMany({
    where: {
      player_id: { in: ids },
      drop_date: { gte: earlier, lt: next },
      is_bot_flagged: false,
      OR: [{ is_synthetic: false }, { is_synthetic: null }],
    },
    orderBy: [{ drop_date: "asc" }, { submitted_at: "asc" }],
    select: {
      drop_date: true,
      drop_id: true,
      answers: true,
      drop: {
        select: {
          lane: { select: { slug: true } },
          questions: {
            orderBy: { position: "asc" },
            select: {
              id: true,
              type: true,
              format: true,
              payload: true,
              options: true,
              answerOptions: { select: { label: true, value: true } },
            },
          },
        },
      },
    },
  });
  const seen = new Map<string, { date: string; answer: string }>();
  const entries: {
    date: string;
    dropId: string;
    lane: string;
    answers: { prompt: string; answer: string }[];
  }[] = [];
  const comparisons: {
    date: string;
    beforeDate: string;
    lane: string;
    prompt: string;
    before: string;
    after: string;
    changed: boolean;
  }[] = [];
  const used = new Set<string>();
  for (const row of rows) {
    const date = row.drop_date.toISOString().slice(0, 10),
      lane = row.drop.lane?.slug ?? "everyday";
    if (!Array.isArray(row.answers)) continue;
    const answers: { prompt: string; answer: string }[] = [];
    for (const q of row.drop.questions) {
      const raw = row.answers.find(
        (a) => a && typeof a === "object" && !Array.isArray(a) && a.question_id === q.id
      );
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      const shown = displayAnswer(q, raw.value);
      if (!shown) continue;
      const key = lane + ":" + shown.key,
        previous = seen.get(key);
      if (+row.drop_date >= +first) {
        answers.push({ prompt: shown.prompt, answer: shown.label });
        if (previous && previous.date !== date && !used.has(key + date)) {
          comparisons.push({
            date,
            beforeDate: previous.date,
            lane,
            prompt: shown.prompt,
            before: previous.answer,
            after: shown.label,
            changed: previous.answer !== shown.label,
          });
          used.add(key + date);
        }
      }
      seen.set(key, { date, answer: shown.label });
    }
    if (+row.drop_date >= +first && answers.length)
      entries.push({ date, dropId: row.drop_id, lane, answers });
  }
  return { entries: entries.reverse(), comparisons: comparisons.reverse() };
}
