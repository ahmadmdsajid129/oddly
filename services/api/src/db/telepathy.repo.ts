import { prisma } from "./client.js";
import { randomUUID } from "node:crypto";
import {
  todayDropDate,
  selectTelepathyQuestion,
  isEligibleTelepathyQuestion,
  telepathyOptions,
  predictionBaseline,
  calculateSyncScore,
  calculatePairSyncScore,
  coincidenceSyncRound,
  finalCoincidenceScope,
  FINAL_COINCIDENCE_KIND,
  type TelepathySyncSummary,
  type Prisma,
} from "@oddly/shared";

export interface TelepathyRoundState {
  drop_date: string;
  question: {
    id: string;
    position: number;
    type: "text" | "image";
    prompt: string;
    answer_options: Array<{
      id: string;
      label: string;
      value: string;
      display_order: number;
      illustration_key?: string | null;
    }>;
  } | null;
  has_both_submitted: boolean;
  caller_submitted: boolean;
  partner_submitted: boolean;
  my_guess: {
    guessed_option: string;
    locked_at: string;
  } | null;
  partner_guess_locked: boolean;
  reveal: {
    partner_pick: string;
    is_match: boolean;
    baseline_p: number;
  } | null;
  sync_summary: TelepathySyncSummary | null;
  pair_summary: TelepathySyncSummary | null;
  peer_summary: TelepathySyncSummary | null;
}

async function member(db: Prisma.TransactionClient, orbitId: string, playerId: string) {
  const caller = await db.player.findUnique({
    where: { id: playerId },
    include: { account: true },
  });
  const orbit = await db.orbit.findUnique({
    where: { id: orbitId },
    include: { player_a: { include: { account: true } }, player_b: { include: { account: true } } },
  });
  if (!orbit) throw Error("ORBIT_NOT_FOUND");
  const account = caller?.account_id;
  const mine =
    account && orbit.player_a.account_id === account
      ? orbit.player_a
      : account && orbit.player_b.account_id === account
        ? orbit.player_b
        : null;
  const peer = mine?.id === orbit.player_a_id ? orbit.player_b : orbit.player_a;
  if (
    !mine ||
    !caller?.age_confirmed_at ||
    !mine.age_confirmed_at ||
    !peer.age_confirmed_at ||
    !mine.account ||
    !peer.account ||
    mine.account.deleted_at ||
    peer.account.deleted_at ||
    !peer.account_id ||
    peer.account_id === account
  )
    throw Error("FORBIDDEN");
  if (orbit.status !== "active") throw Error("ORBIT_NOT_ACTIVE");
  if (
    await db.block.findFirst({
      where: {
        OR: [
          { blocker: { account_id: account }, blocked: { account_id: peer.account_id } },
          { blocker: { account_id: peer.account_id }, blocked: { account_id: account } },
        ],
      },
    })
  )
    throw Error("PARTNER_BLOCKED");
  return { orbit, mine: mine.id, peer: peer.id };
}

const actual = (answers: unknown, questionId: string, options: string[]) => {
  if (!Array.isArray(answers)) return null;
  const value = answers.find((a) => a?.question_id === questionId)?.value;
  return typeof value === "string" && options.includes(value) ? value : null;
};

async function context(
  db: Prisma.TransactionClient,
  orbitId: string,
  playerId: string,
  dateStr: string
) {
  const { orbit, mine, peer } = await member(db, orbitId, playerId);
  const date = new Date(dateStr + "T00:00:00.000Z");
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== dateStr)
    throw Error("INVALID_DATE");
  const guesses = await db.telepathyGuess.findMany({
    where: { orbit_id: orbitId, drop_date: date },
  });
  const pinned = guesses[0]?.question_id;
  const drops = await db.drop.findMany({
    where: {
      drop_date: date,
      ...(orbit.lane_id ? { lane_id: orbit.lane_id } : {}),
      ...(pinned ? { questions: { some: { id: pinned } } } : {}),
    },
    include: { questions: { include: { answerOptions: true }, orderBy: { position: "asc" } } },
    orderBy: [{ lane_id: "asc" }, { id: "asc" }],
  });
  const submissions = drops.length
    ? await db.submission.findMany({
        where: {
          drop_date: date,
          drop_id: { in: drops.map((d) => d.id) },
          player_id: { in: [mine, peer] },
        },
      })
    : [];
  const drop =
    drops.find((d) => submissions.filter((s) => s.drop_id === d.id).length === 2) ?? drops[0];
  const mySub = submissions.find((s) => s.drop_id === drop?.id && s.player_id === mine);
  const peerSub = submissions.find((s) => s.drop_id === drop?.id && s.player_id === peer);
  const questions = drop?.questions ?? [];
  const eligible = questions.filter((q) => isEligibleTelepathyQuestion(q));
  const valid = eligible.filter((q) => {
    const options = telepathyOptions(q).map((o) => o.value);
    return (
      (!mySub || actual(mySub.answers, q.id, options) !== null) &&
      (!peerSub || actual(peerSub.answers, q.id, options) !== null)
    );
  });
  const question = pinned
    ? questions.find((q) => q.id === pinned)
    : (valid.find((q) => q.id === drop?.telepathy_question_id) ?? selectTelepathyQuestion(valid));
  return { orbit, mine, peer, date, drop, mySub, peerSub, question, guesses };
}

async function state(
  db: Prisma.TransactionClient,
  orbitId: string,
  playerId: string,
  dateStr: string
): Promise<TelepathyRoundState> {
  const c = await context(db, orbitId, playerId, dateStr);
  const pending = await db.$queryRaw<
    { id: string; drop_date: Date; question_id: string; guessed_option_key: string }[]
  >`SELECT g.id,g.drop_date,g.question_id,g.guessed_option_key FROM telepathy_guesses g JOIN questions q ON q.id=g.question_id JOIN drops d ON d.id=q.drop_id WHERE g.orbit_id=${orbitId} AND g.baseline_pending AND d.pairing_locked_at IS NOT NULL`;
  for (const guess of pending) {
    const q = await db.question.findUnique({
      where: { id: guess.question_id },
      include: { answerOptions: true },
    });
    if (!q) continue;
    const values = telepathyOptions(q).map((o) => o.value);
    if (!values.includes(guess.guessed_option_key)) continue;
    const stats = await db.answerStat.findMany({
      where: { question_id: guess.question_id, drop_date: guess.drop_date },
      select: { value: true, count: true },
    });
    const baseline = predictionBaseline(values, guess.guessed_option_key, stats);
    await db.$executeRaw`UPDATE telepathy_guesses SET baseline_p=${baseline},baseline_pending=false WHERE id=${guess.id} AND drop_date=${guess.drop_date} AND baseline_pending`;
  }
  const [history, picks] = await Promise.all([
    db.telepathyGuess.findMany({
      where: { orbit_id: orbitId, guesser_player_id: { in: [c.mine, c.peer] } },
      select: { id: true, guesser_player_id: true, hit: true, baseline_p: true,drop_date:true },
    }),
    db.discoveryPlay.findMany({
      where: {
        scope: finalCoincidenceScope(orbitId),
        kind: FINAL_COINCIDENCE_KIND,
        player_id: { in: [c.mine, c.peer] },
      },
    }),
  ]);
  const own = picks.find((p) => p.player_id === c.mine)?.choice,
    other = picks.find((p) => p.player_id === c.peer)?.choice;
  const directional = (id: string, final: ReturnType<typeof coincidenceSyncRound>) => [
      ...history.filter((r) => r.guesser_player_id === id).map(r=>({...r,cluster:r.drop_date.toISOString().slice(0,10)})),
      ...(final ? [{...final,cluster:"final-coincidence"}] : []),
  ];
  const myHistory = directional(c.mine, coincidenceSyncRound(own, other)),
    peerHistory = directional(c.peer, coincidenceSyncRound(other, own));
  const mySummary = calculateSyncScore(myHistory),
    peerSummary = calculateSyncScore(peerHistory);
  const guess = c.guesses.find((g) => g.guesser_player_id === c.mine);
  const options = c.question ? telepathyOptions(c.question) : [];
  const payload = c.question?.payload as Record<string, unknown> | null | undefined;
  const today = todayDropDate(new Date());
  return {
    drop_date: dateStr,
    question: c.question
      ? {
          id: c.question.id,
          position: c.question.position ?? 1,
          type: c.question.type === "image" ? "image" : "text",
          prompt:
            typeof payload?.prompt === "string"
              ? payload.prompt
              : "Which option did your Twin pick?",
          answer_options: options,
        }
      : null,
    has_both_submitted: dateStr === today && !!c.mySub && !!c.peerSub && !!c.question && !c.drop?.pairing_locked_at,
    caller_submitted: !!c.mySub,
    partner_submitted: !!c.peerSub,
    my_guess: guess
      ? { guessed_option: guess.guessed_option_key, locked_at: guess.created_at.toISOString() }
      : null,
    partner_guess_locked: c.guesses.some((g) => g.guesser_player_id === c.peer),
    reveal:
      guess && guess.partner_option_key !== null && guess.hit !== null
        ? {
            partner_pick: guess.partner_option_key,
            is_match: guess.hit,
            baseline_p: history.find((r) => r.id === guess.id)?.baseline_p ?? guess.baseline_p,
          }
        : null,
    sync_summary: mySummary,
    peer_summary: peerSummary,
    pair_summary:
      mySummary.total_rounds && peerSummary.total_rounds
        ? calculatePairSyncScore([...myHistory, ...peerHistory])
        : null,
  };
}

export class TelepathyRepository {
  static async getRoundState(orbitId: string, playerId: string, targetDateStr?: string) {
    const date = targetDateStr ?? todayDropDate(new Date());
    return state(prisma, orbitId, playerId, date);
  }
  static async lockInGuess(
    orbitId: string,
    playerId: string,
    guessedOption: string,
    targetDateStr?: string
  ) {
    const today = todayDropDate(new Date());
    if (targetDateStr && targetDateStr !== today) throw Error("ROUND_CLOSED");
    return prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM orbits WHERE id=${orbitId} FOR UPDATE`;
      const c = await context(db, orbitId, playerId, today);
      if (c.guesses.some((g) => g.guesser_player_id === c.mine))
        throw Error("GUESS_ALREADY_LOCKED");
      if (!c.mySub || !c.peerSub) throw Error("SUBMISSION_REQUIRED");
      if (!c.question || !c.drop) throw Error("TELEPATHY_QUESTION_NOT_FOUND");
      if(c.drop.pairing_locked_at)throw Error("ROUND_CLOSED");
      const options = telepathyOptions(c.question).map((o) => o.value);
      if (!options.includes(guessedOption)) throw Error("INVALID_GUESS");
      const picked = actual(c.peerSub.answers, c.question.id, options);
      if (picked === null) throw Error("SUBMISSION_REQUIRED");
      if (today !== todayDropDate(new Date())) throw Error("ROUND_CLOSED");
      const baseline = predictionBaseline(options, guessedOption, []);
      const id = randomUUID();
      await db.telepathyGuess.create({
        data: {
          id,
          orbit_id: orbitId,
          lane_id: c.drop.lane_id,
          drop_date: c.date,
          guesser_player_id: c.mine,
          question_id: c.question.id,
          guessed_option_key: guessedOption,
          partner_option_key: picked,
          hit: picked === guessedOption,
          baseline_p: baseline,
        },
      });
      await db.$executeRaw`UPDATE telepathy_guesses SET scoring_version=2,baseline_pending=true WHERE id=${id} AND drop_date=${c.date}`;
      return state(db, orbitId, playerId, today);
    });
  }
}
