import { recordContentSignal } from "../services/content-engagement.js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  AnswerPayloadSchema,
  StoredAnswersSchema,
  computeFormatInformationWeight,
  computeQuestionSimilarity,
  submissionSimilarity,
  type StoredAnswer,
  type Prisma,
} from "@oddly/shared";
import { getAuthAccount } from "../auth/tokens.js";
import { prisma } from "../db/client.js";
import { publishChatEvents } from "../realtime/chat-live.js";

const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const uuid = z.string().uuid();
const digest = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");
const expires = () => new Date(Date.now() + 7 * 86400_000);
const validSubmission: Prisma.SubmissionWhereInput = {
  is_bot_flagged: false,
  OR: [{ is_synthetic: false }, { is_synthetic: null }],
};
type Tx = Prisma.TransactionClient;
type Question = {
  id: string;
  order: number;
  type: string;
  format: string;
  render_variant: string;
  template_key?: string;
  template_illustration_key?: string;
  payload: Record<string, any>;
};
type ComparisonResult = {
  score: number;
  exact: number;
  rows: { question: string; owner: string; guest: string; similarity: number }[];
};
type Row = {
  id: string;
  owner_account: string;
  guest_account: string | null;
  owner_submission: string;
  drop_id: string;
  drop_date: Date;
  expires_at: Date;
  created_at: Date;
  completed_at: Date | null;
  revoked_at: Date | null;
  guest_answers: unknown;
  result: ComparisonResult | null;
};

function status(row: Row) {
  if (row.revoked_at) return "revoked";
  if (row.completed_at) return "complete";
  if (row.expires_at <= new Date()) return "expired";
  return row.guest_account ? "playing" : "waiting";
}

async function adult(db: Tx, id: string) {
  return !!(await db.player.findFirst({
    where: { account_id: id, age_confirmed_at: { not: null }, account: { deleted_at: null } },
    select: { id: true },
  }));
}

async function blocked(db: Tx, a: string, b: string) {
  return !!(await db.block.findFirst({
    where: {
      OR: [
        { blocker: { account_id: a }, blocked: { account_id: b } },
        { blocker: { account_id: b }, blocked: { account_id: a } },
      ],
    },
    select: { blocker_id: true },
  }));
}

async function readDrop(db: Tx, id: string) {
  const drop = await db.drop.findUnique({
    where: { id },
    include: {
      lane: { select: { slug: true } },
      questions: {
        orderBy: { position: "asc" },
        include: {
          answerOptions: true,
          memeTemplate: { select: { key: true, illustration_registry_key: true } },
        },
      },
    },
  });
  if (!drop || drop.questions.length !== 5) return null;
  const questions: Question[] = [];
  for (const q of drop.questions) {
    const p = q.payload as Record<string, any>;
    if (
      !p ||
      typeof p.prompt !== "string" ||
      p.is_pulled ||
      q.format === "say_it" ||
      p.format === "say_it"
    )
      return null;
    // Published question labels and values only; no authoring metadata or correct-answer fields.
    const options = (items: unknown) =>
      Array.isArray(items)
        ? items
            .filter((i) => i && typeof i.label === "string" && typeof i.value === "string")
            .map((i) => ({
              label: i.label,
              value: i.value,
              ...(typeof i.illustration_key === "string"
                ? { illustration_key: i.illustration_key }
                : {}),
              ...(typeof i.caption === "string" ? { caption: i.caption } : {}),
            }))
        : undefined;
    const answerOptions = q.answerOptions.map((o) => ({
      label: o.label,
      value: o.value,
      illustration_key: o.illustration_key,
    }));
    const payload = {
      prompt: p.prompt,
      format: q.format,
      options: options(p.options) ?? answerOptions,
      items: options(p.items),
      cards: options(p.cards),
      illustrations: options(p.illustrations),
      chips: options(p.chips),
      max_selections: p.max_selections,
      swatches: Array.isArray(p.swatches)
        ? p.swatches
            .filter(
              (o: any) =>
                typeof o?.label === "string" &&
                typeof o?.value === "string" &&
                typeof o?.hex === "string"
            )
            .map((o: any) => ({ label: o.label, value: o.value, hex: o.hex }))
        : undefined,
      left_label: p.left_label,
      right_label: p.right_label,
      mid_label: p.mid_label,
      min: p.min,
      max: p.max,
      step: p.step,
      unit: p.unit,
    };
    questions.push({
      id: q.id,
      order: q.position,
      type: q.type,
      format: q.format,
      render_variant: q.render_variant,
      template_key: q.memeTemplate?.key,
      template_illustration_key: q.memeTemplate?.illustration_registry_key,
      payload,
    });
  }
  return { drop, questions, lane: drop.lane?.slug ?? "Everyday" };
}

function labels(q: Question) {
  const p = q.payload;
  const options = [
    ...(p.options ?? []),
    ...(p.items ?? []),
    ...(p.cards ?? []),
    ...(p.illustrations ?? []),
    ...(p.chips ?? []),
  ];
  return new Map<string, string>(options.map((o) => [o.value, o.label]));
}

export function validPicks(questions: Question[], picks: StoredAnswer[]) {
  if (
    picks.length !== questions.length ||
    new Set(picks.map((p) => p.question_id)).size !== questions.length
  )
    return false;
  const byId = new Map(picks.map((p) => [p.question_id, p.value]));
  return questions.every((q) => {
    const value = byId.get(q.id),
      choices = labels(q);
    if (q.format === "slider7")
      return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 7;
    if (q.format === "rank3" || q.format === "pick2of6" || q.type === "word") {
      const size =
        q.format === "rank3" ? 3 : q.format === "pick2of6" ? 2 : (q.payload.max_selections ?? 3);
      return (
        Array.isArray(value) &&
        (q.type === "word" && q.format !== "rank3" && q.format !== "pick2of6"
          ? value.length >= 1 && value.length <= size
          : value.length === size) &&
        new Set(value).size === value.length &&
        value.every((v) => choices.has(v))
      );
    }
    if (q.type === "number")
      return (
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= (q.payload.min ?? 1) &&
        value <= (q.payload.max ?? 50)
      );
    if (q.type === "colour") return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
    return typeof value === "string" && choices.has(value);
  });
}

async function source(db: Tx, row: Row) {
  const submission = await db.submission.findFirst({
    where: {
      id: row.owner_submission,
      drop_date: row.drop_date,
      drop_id: row.drop_id,
      ...validSubmission,
      player: {
        account_id: row.owner_account,
        age_confirmed_at: { not: null },
        account: { deleted_at: null },
      },
    },
    select: { answers: true },
  });
  const parsed = StoredAnswersSchema.safeParse(submission?.answers);
  return parsed.success ? parsed.data : null;
}

async function savedPicks(db: Tx, account: string, row: Row) {
  const saved = await db.submission.findFirst({
    where: {
      drop_id: row.drop_id,
      drop_date: row.drop_date,
      ...validSubmission,
      player: { account_id: account, age_confirmed_at: { not: null } },
    },
    orderBy: { submitted_at: "asc" },
    select: { answers: true },
  });
  const parsed = StoredAnswersSchema.safeParse(saved?.answers);
  return parsed.success ? parsed.data : null;
}

async function score(
  db: Tx,
  row: Row,
  questions: Question[],
  owner: StoredAnswer[],
  guest: StoredAnswer[]
): Promise<ComparisonResult> {
  const formats = new Map(questions.map((q) => [q.id, q.format]));
  const requested = [owner, guest].flatMap((answers, side) =>
    answers.map((a) => ({
      side,
      q: a.question_id,
      value: a.value,
      format: formats.get(a.question_id) ?? "pick1",
    }))
  );
  // Aggregate just the ten requested frequency counts in Postgres. No other player's picks leave the database.
  const counts = await db.$queryRaw<
    { side: number; q: string; n: number; total: number }[]
  >`WITH pool AS MATERIALIZED (SELECT answers FROM submissions WHERE drop_id=${row.drop_id} AND drop_date=${row.drop_date} AND NOT is_bot_flagged AND is_synthetic IS DISTINCT FROM true AND jsonb_typeof(answers)='array'), expanded AS (SELECT a->>'question_id' AS q,a->'value' AS value FROM pool CROSS JOIN LATERAL jsonb_array_elements(answers) a), requested AS (SELECT * FROM jsonb_to_recordset(${JSON.stringify(requested)}::jsonb) AS r(side int,q text,value jsonb,format text)) SELECT r.side,r.q,count(e.q)::int AS n,(SELECT count(*) FROM pool)::int AS total FROM requested r LEFT JOIN expanded e ON e.q=r.q AND CASE WHEN r.format='pick2of6' THEN e.value @> r.value AND e.value <@ r.value ELSE e.value=r.value END GROUP BY r.side,r.q`;
  const weights = [owner, guest].map(
    (answers, side) =>
      new Map(
        answers.map((a) => {
          const count = counts.find((c) => c.side === side && c.q === a.question_id);
          return [
            a.question_id,
            computeFormatInformationWeight(
              formats.get(a.question_id) ?? "pick1",
              a.value,
              count?.total ?? 0,
              undefined,
              count?.n ?? 0
            ),
          ];
        })
      )
  );
  const left = new Map(owner.map((a) => [a.question_id, a.value])),
    right = new Map(guest.map((a) => [a.question_id, a.value]));
  const rows = questions.map((q) => {
    const a = left.get(q.id)!,
      b = right.get(q.id)!,
      names = labels(q);
    const text = (v: StoredAnswer["value"]) =>
      Array.isArray(v)
        ? v.map((x) => names.get(x) ?? x).join(" · ")
        : (names.get(String(v)) ?? String(v));
    return {
      question: q.payload.prompt,
      owner: text(a),
      guest: text(b),
      similarity: Math.round(100 * computeQuestionSimilarity(q.format, a, b)),
    };
  });
  return {
    score: Math.round(
      100 * submissionSimilarity(owner, guest, undefined, formats, weights[0], weights[1])
    ),
    exact: rows.filter((r) => r.similarity === 100).length,
    rows,
  };
}

async function allowed(db: Tx, row: Row, account: string) {
  if (account !== row.owner_account && account !== row.guest_account) return false;
  if (row.revoked_at || !(await adult(db, row.owner_account))) return false;
  if (
    row.guest_account &&
    (!(await adult(db, row.guest_account)) ||
      (await blocked(db, row.owner_account, row.guest_account)))
  )
    return false;
  return account === row.owner_account || account === row.guest_account;
}

async function view(db: Tx, row: Row, account: string) {
  if (!(await allowed(db, row, account))) return null;
  const edition = await readDrop(db, row.drop_id);
  const owner = await source(db, row);
  if (!edition || !owner || !validPicks(edition.questions, owner)) return null;
  const role = account === row.owner_account ? "owner" : "guest";
  const state = status(row);
  const open = edition.drop.closes_at > new Date();
  const guestPlaying = role === "guest" && state === "playing";
  const checkSaved = row.guest_account && (guestPlaying || (state === "complete" && open));
  const existing = checkSaved ? await savedPicks(db, row.guest_account!, row) : null;
  const saved = !!existing && validPicks(edition.questions, existing);
  const replayAfter = open && !saved && (guestPlaying || state === "complete")
    ? edition.drop.closes_at
    : null;
  const result = state === "complete" && row.result && !replayAfter
    ? {
        score: row.result.score,
        exact: row.result.exact,
        rows: row.result.rows.map((r) => ({
          question: r.question,
          yours: role === "owner" ? r.owner : r.guest,
          theirs: role === "owner" ? r.guest : r.owner,
          similarity: r.similarity,
        })),
      }
    : null;
  return {
    id: row.id,
    role,
    status: state,
    lane: edition.lane,
    date: row.drop_date.toISOString().slice(0, 10),
    expires: row.expires_at,
    result,
    questions: guestPlaying && !saved && !replayAfter ? edition.questions : [],
    saved,
    replay_after: replayAfter,
  };
}

const actions = z.discriminatedUnion("action", [
  z.object({ action: z.literal("submit"), answers: z.array(AnswerPayloadSchema).length(5) }),
  z.object({ action: z.literal("saved") }),
  z.object({ action: z.literal("revoke") }),
  z.object({ action: z.literal("rotate") }),
]);

export const friendCompareRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook("onRequest", async (_req, reply) => {
    reply.header("Cache-Control", "private, no-store");
  });
  async function identity(req: Parameters<typeof getAuthAccount>[0]) {
    const auth = await getAuthAccount(req);
    return auth?.accountId ?? null;
  }
  app.get("/v1/friends", async (req, reply) => {
    const account = await identity(req);
    if (!account) return reply.code(401).send({ error: "SIGN_IN_REQUIRED" });
    if (!(await adult(prisma, account)))
      return reply.code(403).send({ error: "AGE_CONFIRMATION_REQUIRED" });
    const [submissions, rows] = await Promise.all([
      prisma.submission.findMany({
        where: {
          ...validSubmission,
          player: { account_id: account, age_confirmed_at: { not: null } },
        },
        orderBy: { submitted_at: "desc" },
        take: 20,
        select: {
          drop_id: true,
          drop_date: true,
          drop: { select: { lane: { select: { slug: true } } } },
        },
      }),
      prisma.$queryRaw<
        (Row & { lane: string | null; closes_at: Date })[]
      >`SELECT f.*,l.slug AS lane,d.closes_at FROM friend_comparisons f JOIN drops d ON d.id=f.drop_id LEFT JOIN lanes l ON l.id=d.lane_id WHERE (f.owner_account=${account} OR f.guest_account=${account}) AND f.revoked_at IS NULL AND NOT EXISTS(SELECT 1 FROM blocks b JOIN players p ON p.id=b.blocker_id JOIN players q ON q.id=b.blocked_id WHERE (p.account_id=f.owner_account AND q.account_id=f.guest_account) OR (p.account_id=f.guest_account AND q.account_id=f.owner_account)) AND EXISTS(SELECT 1 FROM accounts a WHERE a.id=f.owner_account AND a.deleted_at IS NULL) AND (f.guest_account IS NULL OR EXISTS(SELECT 1 FROM accounts a WHERE a.id=f.guest_account AND a.deleted_at IS NULL)) ORDER BY f.created_at DESC LIMIT 40`,
    ]);
    return {
      drops: [
        ...new Map(
          submissions.map((s) => [
            s.drop_id,
            {
              id: s.drop_id,
              date: s.drop_date.toISOString().slice(0, 10),
              lane: s.drop.lane?.slug ?? "Everyday",
            },
          ])
        ).values(),
      ],
      comparisons: rows.map((r) => ({
        id: r.id,
        role: r.owner_account === account ? "owner" : "guest",
        status: status(r),
        lane: r.lane ?? "Everyday",
        date: r.drop_date.toISOString().slice(0, 10),
        score: status(r) === "complete" && r.closes_at <= new Date() ? r.result?.score : null,
        expires: r.expires_at,
      })),
    };
  });
  app.post("/v1/friends", async (req, reply) => {
    const account = await identity(req);
    if (!account) return reply.code(401).send({ error: "SIGN_IN_REQUIRED" });
    if (!(await adult(prisma, account)))
      return reply.code(403).send({ error: "AGE_CONFIRMATION_REQUIRED" });
    const input = z.object({ dropId: uuid }).safeParse(req.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_DROP" });
    const outcome = await prisma.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM accounts WHERE id=${account} FOR UPDATE`;
      const [counts] = await db.$queryRaw<
        { daily: number; open: number }[]
      >`SELECT count(*) FILTER(WHERE created_at>now()-interval '24 hours')::int daily,count(*) FILTER(WHERE revoked_at IS NULL AND completed_at IS NULL AND expires_at>now())::int open FROM friend_comparisons WHERE owner_account=${account}`;
      if ((counts?.daily ?? 0) >= 20 || (counts?.open ?? 0) >= 8) return { error: "INVITE_LIMIT" };
      const edition = await readDrop(db, input.data.dropId);
      if (!edition) return { error: "DROP_UNAVAILABLE" };
      const submission = await db.submission.findFirst({
        where: {
          drop_id: edition.drop.id,
          drop_date: edition.drop.drop_date,
          ...validSubmission,
          player: {
            account_id: account,
            age_confirmed_at: { not: null },
            account: { deleted_at: null },
          },
        },
        orderBy: { submitted_at: "asc" },
        select: { id: true, answers: true },
      });
      const parsed = StoredAnswersSchema.safeParse(submission?.answers);
      if (!submission || !parsed.success || !validPicks(edition.questions, parsed.data))
        return { error: "COMPLETE_DROP_FIRST" };
      const id = randomUUID(),
        token = newToken();
      await db.$executeRaw`INSERT INTO friend_comparisons(id,token_hash,owner_account,drop_id,drop_date,owner_submission,expires_at) VALUES(${id},${digest(token)},${account},${edition.drop.id},${edition.drop.drop_date},${submission.id},${expires()})`;
      return { id, token };
    });
    return "error" in outcome
      ? reply.code(outcome.error === "INVITE_LIMIT" ? 429 : 409).send(outcome)
      : outcome;
  });
  app.post("/v1/friends/open", async (req, reply) => {
    const account = await identity(req);
    if (!account) return reply.code(401).send({ error: "SIGN_IN_REQUIRED" });
    if (!(await adult(prisma, account)))
      return reply.code(403).send({ error: "AGE_CONFIRMATION_REQUIRED" });
    const input = z
      .object({ token: tokenSchema, accept: z.boolean().default(false) })
      .safeParse(req.body);
    if (!input.success) return reply.code(400).send({ error: "INVALID_INVITE" });
    let peer: string | undefined;
    let comparisonId: string | undefined;
    const outcome = await prisma.$transaction(async (db) => {
      const [row] = await db.$queryRaw<
        Row[]
      >`SELECT * FROM friend_comparisons WHERE token_hash=${digest(input.data.token)} FOR UPDATE`;
      if (
        !row ||
        row.revoked_at ||
        row.expires_at <= new Date() ||
        !(await adult(db, row.owner_account))
      )
        return null;
      if (account === row.owner_account) {
        if (input.data.accept) return { error: "SELF_INVITE" };
        return view(db, row, account);
      }
      if (row.guest_account && row.guest_account !== account) return null;
      if (await blocked(db, row.owner_account, account)) return null;
      const edition = await readDrop(db, row.drop_id),
        host = await source(db, row);
      if (!edition || !host || !validPicks(edition.questions, host)) return null;
      if (!row.guest_account) {
        if (!input.data.accept)
          return {
            id: row.id,
            status: "invited",
            lane: edition.lane,
            date: row.drop_date.toISOString().slice(0, 10),
            expires: row.expires_at,
          };
        await db.$executeRaw`UPDATE friend_comparisons SET guest_account=${account},accepted_at=now() WHERE id=${row.id}`;
        row.guest_account = account;
        peer = row.owner_account;
        comparisonId = row.id;
      }
      return view(db, row, account);
    });
    if (peer && comparisonId && outcome)
      publishChatEvents([
        { account: peer, event: { orbitId: null, kind: "friend", comparisonId } },
      ]);
    return !outcome
      ? reply.code(404).send({ error: "INVITE_UNAVAILABLE" })
      : "error" in outcome
        ? reply.code(409).send(outcome)
        : outcome;
  });
  app.get("/v1/friends/:id", async (req, reply) => {
    const account = await identity(req);
    if (!account) return reply.code(401).send({ error: "SIGN_IN_REQUIRED" });
    const id = uuid.safeParse((req.params as { id: string }).id);
    if (!id.success) return reply.code(404).send({ error: "INVITE_UNAVAILABLE" });
    const [row] = await prisma.$queryRaw<
      Row[]
    >`SELECT * FROM friend_comparisons WHERE id=${id.data}`;
    const data = row ? await view(prisma, row, account) : null;
    if (data && row && !row.completed_at) await recordContentSignal(req, { surface: "friend", content: row.drop_id, mode: "friend", stage: "exposed" });
    return data ?? reply.code(404).send({ error: "INVITE_UNAVAILABLE" });
  });
  app.post("/v1/friends/:id", async (req, reply) => {
    const account = await identity(req);
    if (!account) return reply.code(401).send({ error: "SIGN_IN_REQUIRED" });
    const id = uuid.safeParse((req.params as { id: string }).id),
      input = actions.safeParse(req.body);
    if (!id.success || !input.success) return reply.code(400).send({ error: "INVALID_ACTION" });
    let peer: string | null = null;
    let signalContent: string | null = null;
    const outcome = await prisma.$transaction(async (db) => {
      const [row] = await db.$queryRaw<
        Row[]
      >`SELECT * FROM friend_comparisons WHERE id=${id.data} FOR UPDATE`;
      if (!row || (account !== row.owner_account && account !== row.guest_account)) return null;
      const cmd = input.data;
      if (cmd.action === "revoke") {
        await db.$executeRaw`UPDATE friend_comparisons SET revoked_at=now(),guest_answers=null,result=null WHERE id=${row.id}`;
        await db.$executeRaw`DELETE FROM ot_news WHERE kind='friend_compare_ready' AND ref=${row.id}`;
        peer = row.owner_account === account ? row.guest_account : row.owner_account;
        return { revoked: true };
      }
      if (!(await allowed(db, row, account))) return null;
      if (cmd.action === "rotate") {
        if (account !== row.owner_account || row.guest_account)
          return { error: "INVITE_ALREADY_CLAIMED" };
        const token = newToken();
        await db.$executeRaw`UPDATE friend_comparisons SET token_hash=${digest(token)},expires_at=${expires()} WHERE id=${row.id}`;
        return { id: row.id, token };
      }
      if (account !== row.guest_account) return { error: "INVITE_UNAVAILABLE" };
      if (row.completed_at) return view(db, row, account);
      if (row.expires_at <= new Date()) return { error: "INVITE_EXPIRED" };
      const edition = await readDrop(db, row.drop_id),
        owner = await source(db, row);
      if (!edition || !owner || !validPicks(edition.questions, owner))
        return { error: "DROP_UNAVAILABLE" };
      const existing = await savedPicks(db, account, row);
      const saved = existing && validPicks(edition.questions, existing) ? existing : null;
      if (cmd.action === "submit" && edition.drop.closes_at > new Date())
        return { error: saved ? "USE_SAVED_PICKS" : "DROP_STILL_OPEN" };
      if (saved && cmd.action !== "saved") return { error: "USE_SAVED_PICKS" };
      const guest =
        cmd.action === "saved"
          ? saved
          : cmd.answers.map((a) => ({ question_id: a.question_id, value: a.value }));
      if (!guest || !validPicks(edition.questions, guest)) return { error: "INVALID_PICKS" };
      const result = await score(db, row, edition.questions, owner, guest);
      await db.$executeRaw`UPDATE friend_comparisons SET guest_answers=${JSON.stringify(guest)}::jsonb,result=${JSON.stringify(result)}::jsonb,completed_at=now() WHERE id=${row.id}`;
      await db.$executeRaw`INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(${row.owner_account},${account},'friend_compare_ready',${row.id}) ON CONFLICT DO NOTHING`;
      row.result = result;
      row.completed_at = new Date();
      signalContent = row.drop_id;
      peer = row.owner_account;
      return view(db, row, account);
    });
    if (signalContent && outcome && !("error" in outcome)) await recordContentSignal(req, { surface: "friend", content: signalContent, mode: "friend", stage: "completed" });
    if (peer && outcome && !("error" in outcome))
      publishChatEvents([
        { account: peer, event: { orbitId: null, kind: "friend", comparisonId: id.data } },
      ]);
    return !outcome
      ? reply.code(404).send({ error: "INVITE_UNAVAILABLE" })
      : "error" in outcome
        ? reply.code(409).send(outcome)
        : outcome;
  });
};
