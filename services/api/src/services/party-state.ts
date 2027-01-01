import { randomInt } from "node:crypto";
import { todayDropDate, type Prisma } from "@oddly/shared";
import { ENGINE_VERSION, generatePaperItem, type EngineProject } from "@oddly/shared/engine";
import {
  partyPrompts,
  distributionScore,
  leastPicked,
  partyCohesion,
  isCoGame,
  partyReplay,
  coMap,
  echoStarts,
  type PartyGame,
  type PartyAnswer,
  type PartyEvent,
} from "@oddly/shared/party";

export type DB = Prisma.TransactionClient;
export type Room = {
  id: string;
  creator: string;
  host: string | null;
  kind: "friends" | "twins";
  capacity: number;
  phase: "lobby" | "play" | "reveal" | "finished";
  match_no: number;
  round_no: number;
  expires_at: Date;
  edition_day: Date | null;
};
export const editionNumber = (day: Date) => Math.floor(day.getTime() / 86_400_000);
export type Member = {
  account_id: string;
  seat: number;
  status: "active" | "waiting" | "left" | "removed";
  ready: boolean;
  sharing: boolean;
  rematch: boolean;
  seen_at: Date;
  eligible: boolean;
};
type Board = {
  name: string;
  prompt: string;
  options: string[];
  correct?: number;
  flash?: string;
  partial?: boolean;
  race?: string;
};
type Round = {
  match_no: number;
  round_no: number;
  version: number;
  game: PartyGame;
  board: Board;
  roster: number[];
  opens_at: Date;
  closes_at: Date;
  status: "open" | "sealed" | "skipped";
};
export type Input = {
  seat: number;
  value: Omit<PartyAnswer, "seat" | "ms"> | PartyEvent[] | { race: true };
  submitted_at: Date;
};
type State = { room: Room; members: Member[]; now: number };
export const fail = (status: number, message: string) => ({ status, message });
export const active = (s: State) => s.members.filter((m) => m.status === "active");
export const HOST_GRACE = 45_000;

export async function partySettings(db: DB) {
  const rows = await db.appConfig.findMany({
    where: { key: { in: ["party.friends_capacity", "party.hour_ist"] } },
    select: { key: true, value: true },
  });
  const read = (key: string, fallback: number, min: number, max: number) => {
    const v = Number(rows.find((r) => r.key === key)?.value ?? fallback);
    return Number.isInteger(v) && v >= min && v <= max ? v : fallback;
  };
  return {
    capacity: read("party.friends_capacity", 8, 2, 8),
    hour: read("party.hour_ist", 21, 7, 21),
  };
}
export async function raceChoices(db: DB, project: string | null = null) {
  return db.$queryRaw<{ id: string; name: string; revision: string }[]>`
    SELECT p.project_id AS id,r.document->>'name' AS name,r.id AS revision
    FROM (SELECT DISTINCT ON(project_id) * FROM engine_publications
      WHERE day<=${todayDropDate()}::date AND (${project}::text IS NULL OR project_id=${project})
      ORDER BY project_id,day DESC) p JOIN engine_revisions r ON r.id=p.revision_id
    WHERE p.active AND r.engine_version=${ENGINE_VERSION} AND NOT (r.document ? 'edition')
      AND COALESCE(r.document->>'live','false')<>'true'
      AND COALESCE(r.document->>'partyRace',r.document->>'featured','false')='true'
    ORDER BY r.document->>'name' LIMIT 40`;
}
export async function raceDocument(db: DB, revision: string) {
  const [entry] = await db.$queryRaw<{ document: EngineProject }[]>`
    SELECT document FROM engine_revisions WHERE id=${revision} AND engine_version=${ENGINE_VERSION}`;
  return entry?.document;
}
export async function inCircle(db: DB, host: string, account: string) {
  const [row] = await db.$queryRaw<{ ok: boolean }[]>`
    SELECT EXISTS(SELECT 1 FROM orbits o JOIN players a ON a.id=o.player_a_id JOIN players b ON b.id=o.player_b_id
    WHERE o.status='active' AND ((a.account_id=${host} AND b.account_id=${account}) OR (a.account_id=${account} AND b.account_id=${host}))) ok`;
  return row?.ok === true;
}
export async function conflicts(db: DB, accounts: string[]) {
  if (accounts.length < 2) return [];
  return db.$queryRaw<{ blocker: string; target: string }[]>`
    SELECT DISTINCT p.account_id blocker,q.account_id target FROM blocks b
    JOIN players p ON p.id=b.blocker_id JOIN players q ON q.id=b.blocked_id
    WHERE p.account_id=ANY(${accounts}::text[]) AND q.account_id=ANY(${accounts}::text[]) AND p.account_id<>q.account_id
    ORDER BY 1,2`;
}
export async function changeMember(db: DB, s: State, m: Member, status: Member["status"]) {
  Object.assign(m, { status, ready: false, sharing: false, rematch: false });
  await db.$executeRaw`UPDATE party_members SET status=${status},ready=false,sharing=false,rematch=false
    WHERE room_id=${s.room.id} AND account_id=${m.account_id}`;
}
export async function reconcile(db: DB, room: Room, who?: string) {
  const members = await db.$queryRaw<Member[]>`
    SELECT m.*, (a.deleted_at IS NULL AND EXISTS(SELECT 1 FROM players p WHERE p.account_id=a.id AND p.age_confirmed_at IS NOT NULL)) eligible
    FROM party_members m JOIN accounts a ON a.id=m.account_id
    WHERE m.room_id=${room.id} AND m.status IN ('active','waiting') ORDER BY m.seat`;
  const s: State = { room, members, now: Date.now() };
  const circle =
    room.kind === "twins"
      ? new Set(
          (
            await db.$queryRaw<{ account: string }[]>`
    SELECT DISTINCT CASE WHEN a.account_id=${room.creator} THEN b.account_id ELSE a.account_id END account
    FROM orbits o JOIN players a ON a.id=o.player_a_id JOIN players b ON b.id=o.player_b_id
    WHERE o.status='active' AND (a.account_id=${room.creator} OR b.account_id=${room.creator})`
          ).map((row) => row.account)
        )
      : null;
  for (const m of members)
    if (!m.eligible || (circle && m.account_id !== room.creator && !circle.has(m.account_id)))
      await changeMember(db, s, m, "removed");
  const listed = s.members.filter((m) => m.status === "active" || m.status === "waiting");
  for (const pair of await conflicts(
    db,
    listed.map((m) => m.account_id)
  )) {
    const from = listed.find((m) => m.account_id === pair.blocker);
    const to = listed.find((m) => m.account_id === pair.target);
    if (!from || !to) continue;
    if (from.status === "active" && to.status === "active")
      await changeMember(db, s, to, "removed");
    else if (from.status === "active" && to.status === "waiting")
      await changeMember(db, s, to, "removed");
    else if (from.status === "waiting" && to.status === "active")
      await changeMember(db, s, from, "removed");
  }
  const mine = active(s).find((m) => m.account_id === who);
  if (mine && s.now - mine.seen_at.getTime() >= 10_000) {
    mine.seen_at = new Date(s.now);
    await db.$executeRaw`UPDATE party_members SET seen_at=${mine.seen_at} WHERE room_id=${room.id} AND account_id=${who}`;
  }
  const host = active(s).find((m) => m.account_id === room.host);
  const recent = active(s).filter((m) => s.now - m.seen_at.getTime() < HOST_GRACE);
  const replacement = host
    ? s.now - host.seen_at.getTime() >= HOST_GRACE
      ? recent[0]
      : host
    : (recent[0] ?? active(s)[0]);
  if (replacement && room.host !== replacement.account_id) {
    room.host = replacement.account_id;
    await db.$executeRaw`UPDATE party_rooms SET host=${room.host} WHERE id=${room.id}`;
  }
  if (!active(s).length && room.phase !== "finished") {
    room.phase = "finished";
    await db.$executeRaw`UPDATE party_rooms SET phase='finished',invite_hash=NULL WHERE id=${room.id}`;
  }
  return s;
}
export async function lookup(db: DB, id: string, account: string) {
  const [room] = await db.$queryRaw<Room[]>`
    SELECT r.* FROM party_rooms r JOIN party_members m ON m.room_id=r.id
    WHERE r.id=${id} AND r.expires_at>clock_timestamp() AND m.account_id=${account} AND m.status IN ('active','waiting') FOR UPDATE OF r`;
  return room ?? null;
}
export async function currentRound(db: DB, r: Room) {
  return (
    await db.$queryRaw<
      Round[]
    >`SELECT * FROM party_rounds WHERE room_id=${r.id} AND match_no=${r.match_no} AND round_no=${r.round_no}`
  )[0];
}
export async function inputs(db: DB, s: State, r: Round) {
  return db.$queryRaw<Input[]>`
    SELECT m.seat,i.value,i.submitted_at FROM party_inputs i JOIN party_members m USING(room_id,account_id)
    WHERE i.room_id=${s.room.id} AND i.match_no=${r.match_no} AND i.round_no=${r.round_no}
      AND m.status='active' AND m.seat=ANY(${r.roster}::smallint[])
    ORDER BY submitted_at,m.seat`;
}
export function events(rows: Input[]) {
  return rows
    .flatMap((i) => (Array.isArray(i.value) ? i.value : []))
    .sort((a, b) => a.order - b.order);
}
export async function phase(db: DB, s: State, value: Room["phase"]) {
  s.room.phase = value;
  await db.$executeRaw`UPDATE party_rooms SET phase=${value} WHERE id=${s.room.id}`;
}
export async function seal(db: DB, s: State, r: Round, status: "sealed" | "skipped") {
  if (r.status !== "open") return;
  r.status = status;
  await db.$executeRaw`UPDATE party_rounds SET status=${status} WHERE room_id=${s.room.id} AND match_no=${r.match_no} AND round_no=${r.round_no}`;
  await phase(db, s, "reveal");
}
export async function advanceClock(db: DB, s: State, r: Round, rows: Input[]) {
  if (r.status !== "open" || s.room.phase !== "play") return;
  const seats = active(s).filter((m) => r.roster.includes(m.seat));
  if (isCoGame(r.game)) {
    if (
      r.roster.some((seat) => !seats.some((m) => m.seat === seat)) ||
      seats.some(
        (m) =>
          s.now > r.opens_at.getTime() + HOST_GRACE && s.now - m.seen_at.getTime() >= HOST_GRACE
      )
    ) {
      await seal(db, s, r, "skipped");
      return;
    }
    if (partyReplay(r.game, r.roster, events(rows)).finishedAt !== null) {
      await seal(db, s, r, "sealed");
      return;
    }
  } else if (seats.length > 0 && rows.length === seats.length) {
    await seal(db, s, r, "sealed");
    return;
  }
  if (s.now >= r.closes_at.getTime()) await seal(db, s, r, "sealed");
}
const label = (seat: number) => `Seat ${seat}`;
const target = (r: Round, seat: number) =>
  r.roster[(r.roster.indexOf(seat) + 1) % r.roster.length]!;
function roundResult(r: Round, rows: Input[], seats: number[]) {
  if (r.status !== "sealed") return null;
  if (r.game === "race") {
    const finishes = raceFinishes(r, rows);
    return {
      shared: null, played: finishes.length,
      scores: finishes.map(({ seat, ms, place }) => ({ seat, ms, place, points: 110 - place * 10 })),
      unfinished: r.roster.filter((seat) => seats.includes(seat) && !finishes.some((entry) => entry.seat === seat)),
    };
  }
  if (isCoGame(r.game)) {
    if (r.roster.some((seat) => !seats.includes(seat))) return null;
    const result = partyReplay(r.game, r.roster, events(rows));
    return {
      shared: result.score,
      played: r.roster.length,
      scores: r.roster.map((seat) => ({ seat, points: result.score, ms: null as number | null })),
    };
  }
  const picks: PartyAnswer[] = rows.flatMap((i) =>
    Array.isArray(i.value) || !("choice" in i.value)
      ? []
      : [
          {
            seat: i.seat,
            ms: Math.max(0, i.submitted_at.getTime() - r.opens_at.getTime()),
            ...i.value,
          },
        ]
  );
  const counts = r.board.options.map((_, i) => picks.filter((p) => p.choice === i).length);
  const shared = r.game === "cohesion" ? partyCohesion(picks) : null;
  const scores = picks.map((p) => {
    const theirCounts = counts.map((n, i) => n - Number(p.choice === i));
    let points: number | null = null;
    if (r.game === "cohesion") points = shared;
    else if (r.game === "crowd")
      points = picks.length >= 2 ? distributionScore(p.distribution ?? [], theirCounts) : null;
    else if (r.game === "odd")
      points = picks.length >= 2 ? (leastPicked(theirCounts).includes(p.guess!) ? 100 : 0) : null;
    else if (r.game === "prediction") {
      const chosen = picks.find((i) => i.seat === target(r, p.seat));
      points = chosen ? (chosen.choice === p.guess ? 100 : 0) : null;
    } else points = p.choice === r.board.correct ? 100 : 0;
    return { seat: p.seat, points, ms: r.game === "visual" && points === 100 ? p.ms : null };
  });
  return {
    shared,
    played: picks.length,
    scores,
    ...(r.game === "cohesion" && picks.length >= 2 ? { counts } : {}),
    ...(r.game === "visual" || r.game === "memory"
      ? { solution: r.board.options[r.board.correct!] }
      : {}),
  };
}
function raceFinishes(r: Round, rows: Input[]) {
  const order = rows.filter(({ value }) => !Array.isArray(value) && "race" in value)
    .map(({ seat, submitted_at }) => ({ seat, ms: Math.max(0, submitted_at.getTime() - r.opens_at.getTime()) }))
    .sort((a, b) => a.ms - b.ms || a.seat - b.seat);
  let place = 1;
  return order.map((entry, i) => {
    if (i && entry.ms > order[i - 1]!.ms) place = i + 1;
    return { ...entry, place };
  });
}
async function card(db: DB, s: State, match = s.room.match_no) {
  const rounds = await db.$queryRaw<
    Round[]
  >`SELECT * FROM party_rounds WHERE room_id=${s.room.id} AND match_no=${match} AND status='sealed' ORDER BY round_no`;
  const rows = await db.$queryRaw<(Input & { round_no: number })[]>`
    SELECT m.seat,i.value,i.submitted_at,i.round_no FROM party_inputs i JOIN party_members m USING(room_id,account_id)
    WHERE i.room_id=${s.room.id} AND i.match_no=${match} AND m.status='active' ORDER BY submitted_at,m.seat`;
  const seats = active(s).map((m) => m.seat);
  const totals = new Map(
    seats.map((seat) => [seat, { seat, points: 0, rounds: 0, fastest: null as number | null }])
  );
  for (const r of rounds)
    for (const item of roundResult(
      r,
      rows.filter((i) => i.round_no === r.round_no),
      seats
    )?.scores ?? []) {
      if (item.points === null) continue;
      const score = totals.get(item.seat);
      if (!score) continue;
      score.points += item.points;
      score.rounds++;
      if (item.ms !== null) score.fastest = Math.min(score.fastest ?? item.ms, item.ms);
    }
  return {
    match,
    rounds: rounds.length,
    scores: [...totals.values()]
      .filter((i) => i.rounds > 0)
      .sort((a, b) => b.points - a.points || a.seat - b.seat),
  };
}
export async function view(db: DB, s: State, account: string) {
  const { room: r } = s,
    mine = s.members.find((m) => m.account_id === account);
  if (!mine || !["active", "waiting"].includes(mine.status))
    return fail(404, "This room is unavailable.");
  if (mine.status === "waiting")
    return { id: r.id, waiting: true, expires: r.expires_at.getTime() };
  const host = r.host === account,
    party = active(s);
  const round = r.phase === "lobby" ? undefined : await currentRound(db, r);
  let current = null;
  if (round) {
    const rows = await inputs(db, s, round);
    await advanceClock(db, s, round, rows);
    const game = round.game,
      cooperative = isCoGame(game),
      opens = round.opens_at.getTime();
    const role = round.roster.indexOf(mine.seat);
    const question = round.status === "open" && s.now >= opens;
    const flash = question && round.board.flash && s.now < opens + 2600 ? round.board.flash : null;
    let live = null;
    if (cooperative && question) {
      const frame = partyReplay(game, round.roster, events(rows));
      const map = coMap(game);
      const walls =
        game === "navigator" && role !== 0
          ? round.board.partial
            ? map.walls.filter(([x, y]) => Math.abs(x - frame.x) + Math.abs(y - frame.y) <= 2)
            : []
          : map.walls;
      live = {
        x: frame.x,
        y: frame.y,
        gate: frame.gate,
        bumps: frame.bumps,
        ping: frame.ping,
        beats: frame.beats,
        role,
        walls,
        gates: game === "navigator" && role !== 0 ? [] : map.gates,
        beatTimes: game === "echo" && role >= 0 ? echoStarts(role) : [],
      };
    }
    current = {
      game,
      match: round.match_no,
      round: round.round_no,
      opens,
      closes: round.closes_at.getTime(),
      status: round.status,
      eligible: role >= 0,
      submitted: !cooperative && rows.some((i) => i.seat === mine.seat),
      sealed: rows.length,
      players: round.roster.length,
      name: round.board.name,
      prompt: question && !flash ? round.board.prompt : null,
      options: question && !flash ? round.board.options : [],
      flash,
      predicts:
        game === "prediction" && role >= 0 && party.some((m) => m.seat === target(round, mine.seat))
          ? label(target(round, mine.seat))
          : null,
      live,
      ...(game === "race" ? { finishers: raceFinishes(round, rows) } : {}),
      result: roundResult(
        round,
        rows,
        party.map((i) => i.seat)
      ),
    };
  }
  const marks = await db.$queryRaw<{ seat: number; mark: string; id: string }[]>`
    SELECT m.seat,a.mark,a.id::text FROM party_marks a JOIN party_members m USING(room_id,account_id)
    WHERE a.room_id=${r.id} AND m.status='active' ORDER BY a.id DESC LIMIT 12`;
  return {
    id: r.id,
    kind: r.kind,
    capacity: r.capacity,
    expires: r.expires_at.getTime(),
    now: s.now,
    host,
    phase: r.phase,
    seat: mine.seat,
    match: r.match_no,
    next: r.round_no + 1,
    sharing: mine.sharing,
    rematch: mine.rematch,
    edition: r.edition_day ? editionNumber(r.edition_day) : null,
    shareReady: r.phase === "finished" && party.length >= 2 && party.every((m) => m.sharing),
    members: party.map((m) => ({
      seat: m.seat,
      name: label(m.seat),
      host: r.host === m.account_id,
      ready: m.ready,
      online: s.now - m.seen_at.getTime() < HOST_GRACE,
    })),
    waitingSeats: host ? s.members.filter((m) => m.status === "waiting").map((m) => m.seat) : [],
    current,
    marks: marks.reverse(),
    scorecard: r.phase === "finished" ? await card(db, s) : null,
    archives:
      r.phase === "finished" && r.match_no > 1
        ? await Promise.all(Array.from({ length: r.match_no - 1 }, (_, i) => card(db, s, i + 1)))
        : [],
  };
}
export function buildBoard(game: Exclude<PartyGame, "race">, partial: boolean, seed?: number): Board {
  if (isCoGame(game))
    return {
      name: { axis: "Crossed Pencils", navigator: "Paper Navigator", echo: "Echo Beat" }[game],
      prompt: {
        axis: "Reach the three stamps. One pencil moves across and the other moves up and down.",
        navigator: "The navigator sees the map and sends directions. The pilot moves the pencil.",
        echo: "Tap as your cue reaches the line. Each player has four beats.",
      }[game],
      options: [],
      partial,
    };
  if (game === "visual" || game === "memory") {
    const variant = seed === undefined ? randomInt(5) : seed % 5;
    const puzzle = generatePaperItem(
      (game === "visual" ? 20 : 10) + variant,
      seed ?? randomInt(1, 2147483647)
    );
    return {
      name: puzzle.name,
      prompt: puzzle.prompt,
      options: puzzle.options,
      correct: puzzle.correct,
      flash: puzzle.flash,
    };
  }
  const [prompt, ...options] =
    partyPrompts[seed === undefined ? randomInt(partyPrompts.length) : seed % partyPrompts.length]!;
  return {
    name: {
      cohesion: "Same Page",
      crowd: "Crowd Guess",
      odd: "Odd Pick",
      prediction: "Mind Reader",
    }[game],
    prompt,
    options,
  };
}
