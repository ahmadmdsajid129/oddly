import { admitLiveInput, inputSchema, liveFrame, privateLiveExample, TICK_MS, type LiveEvent } from "@oddly/shared/engine";
import { publicGame } from "@oddly/shared";
import { pushHost, ready, send, type Device } from "./inbox.js";
import { schedule } from "./studio.js";
import { ticketInput } from "./tickets.js";
import {
  type Game,
  automatic,
  monday,
  gameOf,
  solve,
  puzzle,
  ticketDay,
  type TicketState,
  type TicketPage,
} from "@oddly/shared";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { FastifyRequest } from "fastify";
import {
  AnswerPayloadSchema,
  DEFAULT_TRIAL_PROMPTS,
  getRedisClient,
  laneScoring,
  scoreDuoTrial,
  finalCoincidence, coincidenceChoice, coincidenceSyncRound,
  calculateSyncScore,calculatePairSyncScore,
  todayDropDate,
  type StoredAnswer,
  type Prisma,
} from "@oddly/shared";
import { prisma } from "../db/client.js";
import { getAuthAccount } from "../auth/tokens.js";
import { getUnlockThresholds } from "./orbits.js";
import { APPROVED_STICKER_KEYS } from "./nx.js";
import { CHAT_PHRASES, safeChatText, trustLevel } from "./conversation.js";
import { chatViolation,contextualReview } from "../db/chat-safety.js";
import { publishChatEvents } from "../realtime/chat-live.js";
import { puzzles, sixth } from "./discovery.js";

const ttl = 86400;
const digest = (s: string) => createHash("sha256").update(s.trim().toLowerCase()).digest("hex");
const email = z.string().trim().email().transform(digest);
const id = z.string().uuid();
const create = z.object({
  lane: z.string().min(1),
  emails: z.array(email).min(1).max(20),
  questions: z.array(id).length(5),
  edition: z
    .string()
    .regex(/^\d{1,18}$/)
    .optional(),
});
const admin = z.object({
  action: z.enum(["lock", "advance", "reset", "invite", "block", "unblock"]),
  days: z.number().int().min(1).max(30).optional(),
  email: email.optional(),
  pair: z.tuple([z.number().int(), z.number().int()]).optional(),
});
const play = z.object({
  action: z.enum([
    "pushTest",
    "pushOff",
    "ticket",
    "join",
    "submit",
    "keep",
    "trial",
    "confirm",
    "chat",
    "message",
    "textConsent",
    "coincidence",
    "sixth",
    "capsule",
    "garden",
    "guess",
  ]),
  day: z.number().int(),
  device: z
    .object({
      endpoint: z.string().max(2048).refine(pushHost),
      keys: z.object({ auth: z.string().min(12).max(80), p256dh: z.string().min(40).max(150) }),
    })
    .optional(),
  ticket: ticketInput.optional(),
  answers: z.array(AnswerPayloadSchema).length(5).optional(),
  choices: z.array(z.number().int().min(0).max(1)).length(8).optional(),
  sticker: z.string().optional(),
  messageKind: z.enum(["sticker", "phrase", "text"]).optional(),
  messageValue: z.string().max(80).optional(),
  consentEnabled: z.boolean().optional(),
  answer: z.number().int().min(0).max(1).optional(),
  guessChoice: z.number().int().min(0).max(1).optional(),
  choice: z.number().int().min(0).max(5).optional(),
});
type Person = {
  device?: Device;
  lastTest?: number;
  hash: string;
  player?: string;
  account?: string;
  did?: string;
  region?: string;
};
type TestTicket = {
  point?: number[];
  start?: number;
  elapsed?: number;
  route: number | null;
  moves: number;
  seek: boolean;
  peer?: number;
  last?: number;
  halves: Record<string, { sent: number; answered: boolean }>;
};
type Round = {
  liveEngine?:{joined:number[]; startsAt:number|null; inputs:LiveEvent[]; retry?:number[]};
  tickets?: Record<number, TestTicket>;
  day: number;
  locked: boolean;
  answers: Record<string, StoredAnswer[]>;
  pairs: Pair[];
  sixth: Record<string, number>;
};
type Pair = { a: number; b: number; score: number; mutual: boolean; reason: string };
type Bond = {
  unlocked?: boolean;
  keeps: number[];
  trial: Record<string, number[]>;
  passed?: boolean;
  attempts: number;
  state: string;
  consent: string | null;
  chat: { from: number; key: string; body?: string }[];
  textConsent?: number[];
  finalPicks?: Record<string, number>;
  legacyChat?: boolean;
  question?: {id:string;prompt:string;option_a:string;option_b:string};
  garden: Record<string, number>;
  capsules: Record<string, number>;
  guesses: Record<string, number>;
};
type Room = {
  edition?: Game[];
  id: string;
  lane: string;
  expires: number;
  members: Person[];
  questions: { id: string; type: string; format: string; payload: Prisma.JsonValue }[];
  rounds: Round[];
  bonds: Record<string, Bond>;
  blocks: string[];
  safety?:Record<string,{strikes:number;untilDay:number;permanent:boolean}>;
};
const newRound = (day: number): Round => ({
  day,
  locked: false,
  answers: {},
  pairs: [],
  sixth: {},
});
const current = (r: Room) => r.rounds[r.rounds.length - 1]!;
const key = (a: number, b: number) => [a, b].sort((x, y) => x - y).join("-");
const latest = (r: Room, i: number) =>
  current(r).pairs.find((p) => p.a === i || (p.mutual && p.b === i));
const slot = (i: number) => "Player " + (i + 1);
const storage = (s: string) => "oddly:private-qa:v1:" + s;
function owner(req: FastifyRequest) {
  return (
    !!process.env.ADMIN_OPS_SECRET &&
    req.headers["x-admin-secret"] === process.env.ADMIN_OPS_SECRET &&
    ["owner", "admin"].includes(String(req.headers["x-admin-role"])) &&
    !!req.headers["x-admin-id"]
  );
}
function monitor(r: Room) {
  const round = current(r);
  return {
    id: r.id,
    day: round.day,
    lane: r.lane,
    expires: r.expires,
    locked: round.locked,
    ticketSolves: Object.values(round.tickets ?? {}).filter((t) => t.route !== null).length,
    blocks: r.blocks,
    members: r.members.map((m, i) => ({
      label: slot(i),
      joined: !!m.player,
      submitted: !!round.answers[i],
    })),
    pairs: round.pairs.map((p) => ({
      ...p,
      keeps: r.bonds[key(p.a, p.b)]?.keeps.length ?? 0,
      chat: r.bonds[key(p.a, p.b)]?.state ?? "closed",
    })),
  };
}
async function exclusions(r: Room) {
  const ids = r.members.flatMap((m) => (m.player ? [m.player] : []));
  const blocks = await prisma.block.findMany({
    where: { blocker_id: { in: ids }, blocked_id: { in: ids } },
    select: { blocker_id: true, blocked_id: true },
  });
  const index = (s: string) => r.members.findIndex((m) => m.player === s);
  return new Set([
    ...r.blocks,
    ...blocks.map((b) => key(index(b.blocker_id), index(b.blocked_id))),
  ]);
}
async function match(r: Room, blocked: Set<string>) {
  const round = current(r);
  const rows = r.members.flatMap((m, i) =>
    m.player && round.answers[i]
      ? [
          {
            id: String(i),
            player_id: String(i),
            answers: round.answers[i]!,
            rhythm: null,
            player: { account_id: m.account!, did: m.did!, region: m.region! },
          },
        ]
      : []
  );
  const formats = new Map(r.questions.map((q) => [q.id, q.format]));
  const scoring = laneScoring(rows, formats);
  const history = new Map<string, Map<string, Map<string, string>>>();
  const recent = new Set<string>(),
    excluded = new Set<string>();
  const pairKey = (a: number, b: number) => JSON.stringify([String(a), String(b)].sort());
  for (const prev of r.rounds.slice(0, -1).filter((d) => round.day - d.day <= 28)) {
    for (const [i, answers] of Object.entries(prev.answers)) {
      if (!history.has(i)) history.set(i, new Map());
      history
        .get(i)!
        .set(
          String(prev.day),
          new Map(answers.map((a) => [a.question_id, JSON.stringify(a.value)]))
        );
    }
    for (const p of prev.pairs) if (p.mutual) recent.add(pairKey(p.a, p.b));
  }
  for (const entry of blocked) {
    const [a, b] = entry.split("-").map(Number);
    excluded.add(pairKey(a!, b!));
  }
  const path = "@oddly/worker/src/final-pairs.ts";
  const worker = await import(/* @vite-ignore */ path);
  // tsx on Render wraps this CommonJS workspace in a default export.
  const assignPairs = worker.assignPairs ?? worker.default.assignPairs;
  const records: Prisma.MatchCreateManyInput[] = assignPairs(
    { id: r.id + "-" + round.day, lane_id: r.lane, drop_date: new Date(round.day * 86400000) },
    rows,
    formats,
    new Map(rows.map((s) => [s.id, scoring.weights(s.answers)])),
    history,
    recent,
    excluded
  );
  round.pairs = records.map((p) => ({
    a: Number(p.player_a_id),
    b: Number(p.player_b_id),
    mutual: !!p.is_mutual,
    score: Number(p.similarity_score),
    reason: p.tie_break_reason ?? "similarity",
  }));
}
// The QA clock starts at the run's creation. Only the expiring room holds these plays.
function privateTickets(
  r: Room,
  i: number,
  blocked: Set<string>,
  cmd?: z.infer<typeof ticketInput>
): TicketState | null {
  const d = current(r),
    first = ticketDay(r.expires - ttl * 1000),
    day = first + d.day - 1;
  const rows = (d.tickets ??= {});
  if (cmd?.action === "open") rows[i] ??= { moves: 0, route: null, seek: false, halves: {} };
  const mine = rows[i];
  if (!mine || (cmd && cmd.action !== "open" && cmd.day !== day)) return null;
  mine.start ??= Date.now();
  const seed = (scope: string) =>
    createHash("sha256")
      .update(JSON.stringify([r.id, day, i, scope]))
      .digest();
  const game = r.edition?.[d.day - 1] ?? automatic(monday(day))[gameOf(day)]!;
  const board = { ...puzzle(day, seed("solo:" + game.seed)), game };
  const distance = (n: number) => {
    const other = rows[n]?.point;
    return mine.point && other
      ? Math.hypot(mine.point[0]! - other[0]!, mine.point[1]! - other[1]!)
      : Infinity;
  };
  let cooldown = false;
  if (cmd?.action === "move" && mine.route === null) {
    const route = solve(board, cmd.proof);
    if (route === null && Date.now() - (mine.last ?? 0) < 450) cooldown = true;
    else {
      mine.last = Date.now();
      mine.moves++;
      if (route !== null) {
        if (game.kind === 8) mine.point = cmd.proof;
        mine.route = route;
        mine.elapsed = Math.max(1, Math.round((Date.now() - mine.start!) / 1000));
      }
    }
  }
  const visible = (j: number) => i !== j && !blocked.has(key(i, j));
  if (cmd?.action === "seek") {
    if (mine.route === null) return null;
    if (mine.peer === undefined) {
      mine.seek = cmd.enabled;
      const j =
        r.members
          .map((_, n) => n)
          .filter(
            (n) =>
              visible(n) &&
              rows[n]?.seek &&
              (rows[n]?.route === mine.route || Number.isFinite(distance(n))) &&
              rows[n]?.peer === undefined
          )
          .sort((a, b) => distance(a) - distance(b))[0] ?? -1;
      if (mine.seek && j >= 0) {
        mine.peer = j;
        rows[j]!.peer = i;
        mine.seek = rows[j]!.seek = false;
      }
    }
  }
  const partners = r.members
    .map((_, j) => j)
    .filter((j) => visible(j) && r.bonds[key(i, j)]?.keeps.length === 2);
  const orbit = (j: number) =>
    digest(r.id + ":" + key(i, j)).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, "$1-$2-$3-$4-$5");
  const clue = (j: number) => seed(orbit(j))[0]! % 5;
  if (cmd?.action === "half") {
    const j = partners.find((n) => orbit(n) === cmd.orbit);
    if (j === undefined || mine.route === null) return null;
    if (cmd.answer === undefined) mine.halves[j] ??= { sent: clue(j), answered: false };
    else if (mine.halves[j] && rows[j]?.halves[i]?.sent === cmd.answer)
      mine.halves[j]!.answered = true;
  }
  const pages: TicketPage[] = [];
  for (const prev of [...r.rounds].reverse()) {
    const row = prev.tickets?.[i];
    if (!row || (prev !== d && row.route === null)) continue;
    const entries = Object.values(prev.tickets!);
    const peer = row.peer,
      paired = peer !== undefined && visible(peer) && prev.tickets?.[peer]?.peer === i;
    pages.push({
      day: first + prev.day - 1,
      game:
        r.edition?.[prev.day - 1] ??
        automatic(monday(first + prev.day - 1))[gameOf(first + prev.day - 1)]!,
      route: row.route,
      moves: row.moves,
      edition: 2,
      elapsed: row.elapsed ?? null,
      found: entries.length,
      solved: entries.filter((x) => x.route !== null).length,
      counts: [0, 0, 0, 0, 0],
      paired,
      coincidence:
        paired &&
        peer !== undefined &&
        prev.locked &&
        prev.pairs.some((p) => p.mutual && key(p.a, p.b) === key(i, peer)),
      together: partners.some(
        (j) => row.halves[j]?.answered && prev.tickets?.[j]?.halves[i]?.answered
      ),
    });
  }
  return {
    puzzle: { ...board, game: publicGame(game) },
    insights:
      mine.point && mine.peer != null && visible(mine.peer)
        ? {
            distance: Math.round(10 * distance(mine.peer)) / 10,
            tries: mine.moves,
            misses: 0,
            hinted: false,
            score: null,
            rank: null,
            density: null,
            percentile: null,
          }
        : undefined,
    pages: pages.map((p) => (p.game ? { ...p, game: publicGame(p.game) } : p)),
    efficiency: null,
    cooldown,
    seeking: mine.seek,
    canPair: mine.peer === undefined,
    coop:
      mine.route === null
        ? []
        : partners.map((j) => {
            const a = mine.halves[j],
              b = rows[j]?.halves[i];
            return {
              id: orbit(j),
              clue: clue(j),
              sent: !!a,
              received: a && b ? b.sent : null,
              answered: !!a?.answered,
              complete: !!(a?.answered && b?.answered),
            };
          }),
  };
}
async function move(r: Room, i: number, blocked: Set<string>, cmd?: z.infer<typeof play>) {
  const d = current(r),
    day = d.day;
  if (cmd && cmd.day !== day) return null;
  let ticketResult: TicketState | null = null;
  if (cmd?.action === "ticket") {
    if (!cmd.ticket) return null;
    ticketResult = privateTickets(r, i, blocked, cmd.ticket);
    if (!ticketResult) return null;
    cmd = undefined;
  }
  if (cmd?.action === "submit") {
    if (d.locked || d.answers[i] || !cmd.answers) return null;
    const list = cmd.answers;
    if (
      !r.questions.every((q) =>
        list.some(
          (a) =>
            a.question_id === q.id &&
            !a.type.startsWith("say") &&
            (a.type === q.type || a.type === q.format)
        )
      )
    )
      return null;
    d.answers[i] = list.map(({ question_id, value }) => ({ question_id, value }));
    await match(r, blocked);
  }
  const p = latest(r, i),
    other = p ? (p.a === i ? p.b : p.a) : -1;
  const k = key(i, other),
    visible = p && !blocked.has(k),
    mutual = !!(visible && p.mutual && d.locked);
  const result = visible
    ? { partner: slot(other), score: p.score, mutual, reason: p.reason }
    : null;
  if (cmd?.action === "sixth" && d.answers[i] && cmd.choice !== undefined && cmd.choice < 2)
    d.sixth[i] ??= cmd.choice;
  const meetings = r.rounds.filter(
    (x) => x.locked && x.pairs.some((m) => m.mutual && (m.a === i || m.b === i))
  );
  const repeats = mutual
    ? meetings.filter((x) => x.day !== day && x.pairs.some((m) => m.mutual && key(m.a, m.b) === k))
        .length
    : 0;
  const stamps = [
    meetings.length ? "First pair" : "",
    meetings.some((x) => x.pairs.some((m) => m.mutual && (m.a === i || m.b === i) && m.score === 1))
      ? "Perfect match"
      : "",
    repeats ? "Reunion" : "",
  ].filter(Boolean);
  const base = {
    pushKey: ready() ? process.env.VAPID_PUBLIC_KEY : null,
    alerts: !!r.members[i]?.device,
    tickets: ticketResult ?? (d.tickets?.[i] ? privateTickets(r, i, blocked) : null),
    id: r.id,
    lane: r.lane,
    day,
    me: slot(i),
    submitted: !!d.answers[i],
    locked: d.locked,
    result,
    questions: r.questions,
    stamps,
    repeats,
    sixth: sixth[day % sixth.length],
    sixthChoice: d.sixth[i],
    same:
      mutual && d.sixth[i] != null && d.sixth[other] != null ? d.sixth[i] === d.sixth[other] : null,
    wrapped: [7, 30].map((days) => ({
      days,
      plays: r.rounds.filter((x) => day - x.day < days && x.answers[i]).length,
      pairs: r.rounds.filter(
        (x) =>
          day - x.day < days &&
          x.locked &&
          x.pairs.some((m) => m.mutual && (m.a === i || m.b === i))
      ).length,
    })),
  };
  if (!mutual) return cmd && !["join", "submit", "sixth"].includes(cmd.action) ? null : base;
  const b: Bond = (r.bonds[k] ??= {
    keeps: [],
    trial: {},
    attempts: 0,
    state: "closed",
    consent: null,
    chat: [],
    garden: {},
    capsules: {},
    guesses: {},
  });
  if (cmd?.action === "keep" && !b.keeps.includes(i)) b.keeps.push(i);
  if (cmd?.action === "keep" && base.tickets) base.tickets = privateTickets(r, i, blocked);
  const kept = { ...base, kept: b.keeps.includes(i), orbit: b.keeps.length === 2 };
  if (!kept.orbit) return cmd && !["join", "keep", "sixth"].includes(cmd.action) ? null : kept;
  const limits = await getUnlockThresholds();
  const mark = Math.max(limits.door1Floor, limits.door1PassMark - b.attempts);
  if (cmd?.action === "trial") {
    if (b.passed || b.trial[i] || !cmd.choices) return null;
    b.trial[i] = cmd.choices;
    if (b.trial[other]) {
      const picks = (n: number) =>
        DEFAULT_TRIAL_PROMPTS.map((q, j) => ({
          prompt_id: q.id,
          choice: b.trial[n]![j] ? q.option_b : q.option_a,
        }));
      b.passed = scoreDuoTrial(picks(i), picks(other), mark).passed;
      if (!b.passed) {
        b.attempts++;
        b.trial = {};
      }
    }
  }
  let streak = 0;
  for (const prev of [...r.rounds].reverse()) {
    if (prev.day !== day - streak || !prev.pairs.some((x) => x.mutual && key(x.a, x.b) === k))
      break;
    streak++;
  }
  const puzzle = puzzles[day % puzzles.length]!;
  const tag = day + ":" + i;
  if (cmd?.action === "garden" && cmd.choice != null && cmd.choice < puzzle.length - 3)
    b.garden[tag] ??= cmd.choice;
  if (cmd?.action === "capsule" && cmd.choice != null && cmd.choice < 2)
    b.capsules[tag] ??= cmd.choice;
  if (cmd?.action === "guess" && cmd.choice != null && cmd.choice < 2)
    b.guesses[tag] ??= cmd.choice;
  b.textConsent ??= [];
  b.finalPicks ??= {};
  const safety=(r.safety??={});
  const restriction=safety[i];
  const restricted=!!restriction&&(restriction.permanent||restriction.untilDay>day);
  const safetyError=(message:string)=>({...base,safetyError:message});
  if(restricted&&["message","chat","coincidence"].includes(cmd?.action??""))return safetyError("Private QA account is restricted by the simulated chat safety ladder.");
  if(!b.question&&!Object.keys(b.finalPicks).length){
    const used=Object.entries(r.bonds).filter(([pair])=>pair.split("-").map(Number).some(n=>n===i||n===other)).flatMap(([,bond])=>bond.question?[bond.question.id]:[]);
    const [question]=await prisma.$queryRaw<NonNullable<Bond["question"]>[]>`SELECT id,prompt,option_a,option_b FROM coincidence_questions WHERE status='approved' AND language='en' AND activated_at<=now() AND NOT(id=ANY(${used}::text[])) ORDER BY reserve,md5(id||${r.id+k}) LIMIT 1`;
    if(question)b.question=question;
  }
  if (b.state === "chat_ready" && b.textConsent.length === 2 && !Object.keys(b.finalPicks).length) b.legacyChat = true;
  if (cmd?.action === "coincidence") {
    if (cmd.answer === undefined || cmd.guessChoice === undefined || cmd.consentEnabled !== true) return null;
    const choice = coincidenceChoice(cmd.answer, cmd.guessChoice);
    if (b.finalPicks[i] !== undefined && b.finalPicks[i] !== choice) return null;
    if (b.finalPicks[i] === undefined) {
      b.finalPicks[i] = choice;
      if (!b.textConsent.includes(i)) b.textConsent.push(i);
    }
  }
  const coincidence = finalCoincidence(r.id + k, b.finalPicks[i], b.finalPicks[other],b.question?[b.question.prompt,b.question.option_a,b.question.option_b]:undefined);
  const chatReady = coincidence.complete || !!b.legacyChat;
  if (chatReady) { b.state = "chat_ready"; b.unlocked = true; }
  if (cmd?.action === "confirm" && !chatReady) return null;
  const history=(from:number,to:number)=>{
    const daily=r.rounds.filter(x=>b.guesses[x.day+":"+from]!=null&&x.sixth[to]!=null).map(x=>({hit:b.guesses[x.day+":"+from]===x.sixth[to],baseline_p:.5,cluster:String(x.day)}));
    const final=coincidenceSyncRound(b.finalPicks![from],b.finalPicks![to]);
    return final?[...daily,{...final,cluster:"final-coincidence"}]:daily;
  };
  const ours=history(i,other),theirs=history(other,i);
  const summary=calculateSyncScore(ours),pair=ours.length&&theirs.length?calculatePairSyncScore([...ours,...theirs]):null;
  const rounds=summary.total_rounds;
  const sync=pair?.adjusted_score??null;
  if (cmd?.action === "chat") {
    if (!chatReady || !cmd.sticker || !APPROVED_STICKER_KEYS.has(cmd.sticker))
      return null;
    b.chat.push({ from: i, key: cmd.sticker });
    b.chat = b.chat.slice(-100);
  }
  if (cmd?.action === "textConsent") {
    if (cmd.consentEnabled && !chatReady) return null;
    b.textConsent = b.textConsent.filter((n) => n !== i);
    if (cmd.consentEnabled) b.textConsent.push(i);
  }
  const level = trustLevel(chatReady, b.textConsent.length === 2, true);
  if (cmd?.action === "message") {
    const kind = cmd.messageKind,
      value = cmd.messageValue;
    if (!kind || !value) return null;
    if (kind === "sticker" && APPROVED_STICKER_KEYS.has(value))
      b.chat.push({ from: i, key: value });
    else if (kind === "phrase" && level >= 1 && Object.hasOwn(CHAT_PHRASES, value))
      b.chat.push({
        from: i,
        key: "phrase",
        body: CHAT_PHRASES[value as keyof typeof CHAT_PHRASES],
      });
    else if (kind === "text" && level === 2) {
      const text = safeChatText(value);
      const context=b.chat.filter(m=>m.key==="text"&&m.body).slice(-6);
      const violation=chatViolation(value,context.filter(m=>m.from===i).map(m=>m.body!));
      if(!text||violation){
        const strikes=(restriction?.strikes??0)+1;
        safety[i]={strikes,untilDay:day+(strikes===1?1:7),permanent:strikes>=3};
        return safetyError(`Private QA confirmed safety violation. Simulated restriction: ${strikes===1?"1 day":strikes===2?"7 days":"permanent"}.`);
      }
      if(chatViolation(value,context.map(m=>m.body!)))return safetyError("Private QA contextual contact-sharing hold; no confirmed strike.");
      const model=await contextualReview(value,context.map(m=>m.body!));
      if(model.decision!=="clear")return safetyError(model.decision==="review"?"Private QA ML review hold; no confirmed strike.":"Private QA safety screening unavailable.");
      b.chat.push({ from: i, key: "text", body: text });
    } else return null;
    b.chat = b.chat.slice(-100);
  }
  return {
    ...kept,
    streak,
    sync,
    rounds,
    accuracy:rounds?summary.sync_score:null,
    syncConfidence:pair?.confidence??"developing",
    unlocked: chatReady,
    trial: DEFAULT_TRIAL_PROMPTS,
    answered: !!b.trial[i],
    attempts: b.attempts,
    mark,
    confirmed: b.consent === String(i),
    ready: chatReady,
    coincidence,
    partner: { nickname: slot(other), region: r.members[other]?.region ?? "Unknown" },
    trustLevel: level,
    shared: chatReady,
    qualifying: chatReady,
    textConsent: b.textConsent.includes(i),
    peerTextConsent: b.textConsent.includes(other),
    phrases: CHAT_PHRASES,
    messages: b.chat.map((m) => ({ from: slot(m.from), key: m.key, body: m.body })),
    safetyRestriction:restriction??null,
    puzzle,
    played: b.garden[tag] != null,
    guessed: b.guesses[tag] != null,
    flowers: r.rounds.filter(
      (x) => b.garden[x.day + ":" + i] != null && b.garden[x.day + ":" + other] != null
    ).length,
    sealed: b.capsules[tag] != null,
    capsules: Object.entries(b.capsules)
      .filter(([t]) => Number(t.split(":")[0]) + 7 <= day)
      .map(([t, v]) => ({ from: slot(Number(t.split(":")[1])), choice: v })),
  };
}

async function notifyChanges(before: Room, room: Room) {
  if (!ready() || !room.members.some((m) => m.device)) return;
  const d = current(room),
    prev = current(before);
  if (d.day !== prev.day) return;
  const blocked = await exclusions(room);
  await Promise.all(
    room.members.map(async (m, i) => {
      if (!m.device || !m.account) return;
      let body = "";
      const ticket = d.tickets?.[i],
        prior = prev.tickets?.[i];
      for (let j = 0; j < room.members.length; j++) {
        if (i === j || blocked.has(key(i, j))) continue;
        if (ticket?.peer === j && prior?.peer !== j) body = "Hidden Twin found";
        if (
          !prev.locked &&
          d.locked &&
          d.pairs.some((p) => p.mutual && key(p.a, p.b) === key(i, j))
        )
          body = "Your mutual Twin is ready";
        const old = before.bonds[key(i, j)],
          bond = room.bonds[key(i, j)];
        if (!bond) continue;
        if (bond.keeps.includes(j) && !old?.keeps.includes(j)) body = "Keep received";
        if (bond.keeps.length === 2 && old?.keeps.length !== 2) body = "Mutual Keep confirmed";
        if (bond.finalPicks?.[j] !== undefined && old?.finalPicks?.[j] === undefined) body = "Your Twin sealed their Final Coincidence";
        if (d.tickets?.[j]?.halves[i] && !prev.tickets?.[j]?.halves[i])
          body = "A cooperative half arrived";
        if (
          ticket?.halves[j]?.answered &&
          d.tickets?.[j]?.halves[i]?.answered &&
          !(prior?.halves[j]?.answered && prev.tickets?.[j]?.halves[i]?.answered)
        )
          body = "Cooperative ticket complete";
        if (bond.state === "chat_ready" && old?.state !== bond.state) body = "Chat unlocked";
        const last = bond.chat[bond.chat.length - 1];
        if (last?.from === j && JSON.stringify(bond.chat) !== JSON.stringify(old?.chat ?? [])) body = "Your Twin sent a chat message";
      }
      if (body) await send(m.device, randomUUID(), { room: room.id, body: "Private QA - " + body });
    })
  );
}
// Redis contains exclusively private state. An optimistic compare and swap keeps
// simultaneous submissions, confirmations and resets from overwriting each other.
async function change<T>(roomId: string, mutate: (room: Room) => Promise<T | null>, write = true, notify = true) {
  const redis = getRedisClient("cache"),
    name = storage(roomId);
  for (let attempt = 0; attempt < 6; attempt++) {
    const raw = await redis.get(name);
    if (!raw) return null;
    const room: Room = JSON.parse(raw);
    if (room.expires <= Date.now()) return null;
    const result = await mutate(room);
    const updated = JSON.stringify(room);
    if (!result || !write || raw === updated) return result;
    if (
      await redis.eval(
        "if redis.call('get',KEYS[1])==ARGV[1] then redis.call('set',KEYS[1],ARGV[2],'KEEPTTL');return 1 end return 0",
        1,
        name,
        raw,
        updated
      )
    ) {
      if (!notify) return result;
      publishChatEvents(room.members.flatMap(member => member.account ? [{ account: member.account, event: { orbitId: null, kind: "qa" as const, roomId } }] : []));
      if (room.members.some((m) => m.device))
        await notifyChanges(JSON.parse(raw), room).catch(() =>
          console.warn("Private QA push was unavailable")
        );
      return result;
    }
  }
  throw new Error("Private run busy. Retry.");
}

export const qaRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook("onRequest", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    if (req.routeOptions.url !== "/v1/qa/:id" && req.routeOptions.url !== "/v1/qa/:id/engine" && !owner(req))
      return reply
        .code(403)
        .send({ message: "Owner or admin access required. Check the private admin connection." });
    if (req.method === "POST" && !req.headers["content-type"]?.startsWith("application/json"))
      return reply.code(415).send();
  });
  app.get("/v1/admin/qa", async () => {
    const drops = await prisma.drop.findMany({
      where: {
        drop_date: { lte: new Date(todayDropDate()) },
        status: { in: ["live", "closed"] },
        lane: { status: "open" },
      },
      orderBy: { drop_date: "desc" },
      take: 30,
      select: {
        lane: { select: { slug: true } },
        questions: {
          orderBy: { position: "asc" },
          select: { id: true, payload: true, format: true },
        },
      },
    });
    return {
      questions: drops.flatMap((d) =>
        d.questions
          .filter((q) => !q.format.startsWith("say"))
          .map((q) => ({
            id: q.id,
            lane: d.lane!.slug,
            prompt: (q.payload as { prompt?: string })?.prompt ?? q.format,
          }))
      ),
    };
  });
  app.post<{ Body: z.infer<typeof create> }>(
    "/v1/admin/qa",
    { schema: { body: create } },
    async (req, reply) => {
      const { lane, emails, questions } = req.body;
      const selected = await prisma.question.findMany({
        where: {
          id: { in: questions },
          drop: {
            lane: { slug: lane, status: "open" },
            drop_date: { lte: new Date(todayDropDate()) },
            status: { in: ["live", "closed"] },
          },
        },
        select: { id: true, type: true, format: true, payload: true, render_variant: true },
      });
      if (
        selected.length !== 5 ||
        selected.some((q) => q.format.startsWith("say")) ||
        new Set(emails).size !== emails.length
      )
        return reply
          .code(400)
          .send({ message: "Select five published questions in one lane and unique addresses." });
      const today = ticketDay(Date.now());
      const edition = req.body.edition
        ? (
            await prisma.$queryRaw<
              { games: Game[] }[]
            >`SELECT games FROM ot_weeks WHERE id=${req.body.edition}::bigint`
          )[0]?.games
        : (await schedule(prisma, today)).slice(gameOf(today));
      if (!edition) return reply.code(400).send({ message: "Choose an existing Studio version." });
      const r: Room = {
        edition,
        id: randomUUID(),
        expires: Date.now() + ttl * 1000,
        lane,
        members: emails.map((hash) => ({ hash })),
        questions: questions.map((q) => selected.find((s) => s.id === q)!),
        rounds: [newRound(1)],
        bonds: {},
        blocks: [],
      };
      await getRedisClient("cache").set(storage(r.id), JSON.stringify(r), "EX", ttl);
      return monitor(r);
    }
  );
  const params = z.object({ id });
  app.get<{ Params: z.infer<typeof params> }>(
    "/v1/admin/qa/:id",
    { schema: { params } },
    async (req, reply) => {
      const result = await change(req.params.id, async (r) => monitor(r), false);
      return result ?? reply.code(404).send({ message: "Run expired or reset." });
    }
  );
  app.post<{ Params: z.infer<typeof params>; Body: z.infer<typeof admin> }>(
    "/v1/admin/qa/:id",
    { schema: { params, body: admin } },
    async (req, reply) => {
      const cmd = req.body;
      if (cmd.action === "reset") {
        await getRedisClient("cache").del(storage(req.params.id));
        return { reset: true };
      }
      const result = await change(req.params.id, async (r) => {
        const d = current(r);
        if (cmd.action === "lock") {
          if (!d.locked) {
            if (Object.keys(d.answers).length < 2) return null;
            await match(r, await exclusions(r));
            d.locked = true;
          }
        } else if (cmd.action === "advance") {
          const ticketOnly =
            !Object.keys(d.answers).length &&
            Object.values(d.tickets ?? {}).filter((t) => t.route !== null).length >= 2;
          if ((!d.locked && !ticketOnly) || r.rounds.length >= 60) return null;
          r.rounds.push(newRound(d.day + (cmd.days ?? 1)));
        } else if (cmd.action === "invite") {
          const hash = cmd.email;
          if (!hash || r.members.length >= 20 || r.members.some((m) => m.hash === hash))
            return null;
          r.members.push({ hash });
        } else {
          const [a, b] = cmd.pair ?? [-1, -1];
          if (a === b || !r.members[a] || !r.members[b]) return null;
          r.blocks = r.blocks.filter((s) => s !== key(a, b));
          if (cmd.action === "block") r.blocks.push(key(a, b));
          if (!d.locked) await match(r, await exclusions(r));
        }
        return monitor(r);
      });
      return (
        result ??
        reply.code(409).send({
          message:
            "Check the run, invitations and current day. Two submissions are needed before locking.",
        })
      );
    }
  );
  const liveExample=privateLiveExample();
  const liveInput=z.union([z.object({join:z.literal(true)}).strict(),z.object({retry:z.string().datetime()}).strict(),z.object({id,event:inputSchema}).strict()]);
  app.route({
    method:["GET","POST"],
    url:"/v1/qa/:id/engine",
    config:{rateLimit:{max:300,timeWindow:"1 minute"}},
    handler:async(req,reply)=>{
      const roomId=id.safeParse((req.params as {id:string}).id), auth=await getAuthAccount(req);
      const parsed=req.method==="POST"?liveInput.safeParse(req.body):null;
      if(!auth||!roomId.success)return reply.code(404).send({message:"Private test unavailable."});
      if(parsed&&!parsed.success)return reply.code(400).send({message:"Invalid private input."});
      const cmd=parsed?.data;
      const state=await change(roomId.data,async r=>{
        if(r.members.length!==2)return null;
        const role=r.members.findIndex(m=>m.account===auth.accountId&&m.hash===auth.emailHash&&!!m.player);
        if(role<0||r.blocks.includes("0-1"))return null;
        const peer=r.members[1-role]?.account;
        const adults=await prisma.player.count({where:{id:r.members[role]!.player,account_id:auth.accountId,age_confirmed_at:{not:null},account:{deleted_at:null}}});
        if(!adults)return null;
        if(peer&&await prisma.block.findFirst({where:{OR:[
          {blocker:{account_id:auth.accountId},blocked:{account_id:peer}},
          {blocker:{account_id:peer},blocked:{account_id:auth.accountId}},
        ]},select:{id:true}}))return null;
        const round=current(r);
        const match:NonNullable<Round["liveEngine"]>=round.liveEngine??{joined:[],startsAt:null,inputs:[]};
        const now=Date.now();
        if(cmd&&"join" in cmd&&!match.joined.includes(role)){
          match.joined.push(role);
          if(match.joined.length===2)match.startsAt=now+2000;
          round.liveEngine=match;
        }
        if(!match.joined.includes(role))return null;
        const tick=match.startsAt===null?0:Math.min(liveExample.maxTicks,Math.max(0,Math.floor((now-match.startsAt)/TICK_MS)));
        let frame=liveFrame(liveExample,match.inputs.map(x=>x.event),tick);
        if(cmd&&"retry" in cmd&&frame.result&&match.startsAt!==null && Date.parse(cmd.retry)===match.startsAt){
          const votes=match.retry??=[];
          if(!votes.includes(role))votes.push(role);
          if(votes.length===2){
            match.inputs=[];
            match.startsAt=now+2000;
            match.retry=[];
            frame=liveFrame(liveExample,[],0);
          }
        }
        let accepted:boolean|undefined;
        if(cmd&&"event" in cmd){
          accepted=false;
          if(match.startsAt!==null&&now>=match.startsAt&&!frame.result){
            const appended=admitLiveInput(match.inputs,cmd,role,tick,liveExample.maxTicks);
            accepted=appended.accepted;
            if(appended.entry)match.inputs.push(appended.entry);
          }
        }
        return {waiting:match.startsAt===null,startsAt:match.startsAt===null?null:new Date(match.startsAt).toISOString(),
          running:match.startsAt!==null&&now>=match.startsAt,frame,role,accepted,retryMine:match.retry?.includes(role)??false};
      },req.method==="POST",false);
      return state??reply.code(404).send({message:"Join an active two-account private test first."});
    },
  });
  app.post<{ Params: z.infer<typeof params>; Body: z.infer<typeof play> }>(
    "/v1/qa/:id",
    { schema: { params, body: play } },
    async (req, reply) => {
      if (process.env.NODE_ENV === "production" && !process.env.JWT_ACCESS_SECRET)
        return reply.code(503).send({ message: "QA requires configured account sign-in." });
      const auth = await getAuthAccount(req);
      if (!auth)
        return reply.code(401).send({ message: "Sign in to your invited Google account." });
      const player = await prisma.player.findFirst({
        where: {
          account_id: auth.accountId,
          age_confirmed_at: { not: null },
          account: { email_hash: auth.emailHash, deleted_at: null },
        },
        select: { id: true, did: true, region: true },
        orderBy: { created_at: "asc" },
      });
      if (!player)
        return reply.code(403).send({
          code: "AGE_CONFIRMATION_REQUIRED",
          message: "Confirm your age to join this private Drop.",
        });
      const result = await change(req.params.id, async (r) => {
        const i = r.members.findIndex((m) => m.hash === auth.emailHash);
        const m = r.members[i];
        if (!m || (m.account && m.account !== auth.accountId)) return null;
        if (!m.player) {
          if (
            req.body.action !== "join" ||
            r.members.some((x) => x.account === auth.accountId || x.did === player.did)
          )
            return null;
          Object.assign(m, {
            player: player.id,
            account: auth.accountId,
            did: player.did,
            region: player.region,
          });
        }
        if (m.player !== player.id) return null;
        if (req.body.action === "pushTest" || req.body.action === "pushOff") {
          if (req.body.action === "pushTest") {
            if (!req.body.device || !ready() || Date.now() - (m.lastTest ?? 0) < 15000) return null;
            m.device = req.body.device;
            m.lastTest = Date.now();
          } else delete m.device;
          return move(r, i, await exclusions(r));
        }
        return move(r, i, await exclusions(r), req.body.action === "join" ? undefined : req.body);
      });
      if (result && req.body.action === "pushTest" && req.body.device) {
        try {
          await send(req.body.device, randomUUID(), {
            room: req.params.id,
            body: "Private QA - test notification",
          });
        } catch {
          return reply.code(502).send({
            message:
              "Push service rejected the test. Check browser permissions and retry in 15 seconds.",
          });
        }
      }
      if(result&&"safetyError" in result)return reply.code(409).send({message:result.safetyError,code:"QA_CHAT_SAFETY"});
      return (
        result ??
        reply.code(409).send({
          message:
            "Check your invitation and refresh. The run may have changed, expired or already recorded this action.",
        })
      );
    }
  );
};
