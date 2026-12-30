import { recordContentSignal } from "../services/content-engagement.js";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { ticketDay, type Prisma } from "@oddly/shared";
import {
  DUO_VERSION,
  duoKind,
  duoPuzzle,
  duoResult,
  validDuoInput,
  type DuoKind,
  type DuoResult,
  type DuoInput,
} from "@oddly/shared/duo";
import { prisma } from "../db/client.js";
import { getAuthAccount } from "../auth/tokens.js";
import { membership } from "./conversation.js";
import { publishChatEvents } from "../realtime/chat-live.js";
type DB = Prisma.TransactionClient;
type Member = NonNullable<Awaited<ReturnType<typeof membership>>>;
type Row = {
  id: string;
  orbit_id: string;
  day: number;
  round: number;
  version: number;
  kind: DuoKind;
  seed: bigint;
  account_a: string;
  account_b: string;
  input_a: DuoInput | null;
  input_b: DuoInput | null;
  result: DuoResult | null;
  completed_at: Date | null;
  on_time: boolean;
  rematch_a: Date | null;
  rematch_b: Date | null;
};
type History = {
  day: number;
  round: number;
  kind: DuoKind;
  score: number | null;
  on_time: boolean;
  mineReady: boolean;
  partnerReady: boolean;
};
const daySchema = z.coerce.number().int();
const roundSchema = z.coerce.number().int().min(0).max(1);
const body = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("submit"),
      day: z.number().int(),
      round: z.number().int().min(0).max(1),
      input: z.array(z.number().int().min(0).max(2048)).min(1).max(20),
    })
    .strict(),
  z.object({ action: z.literal("rematch"), day: z.number().int(), enabled: z.boolean() }).strict(),
  z.object({ action: z.literal("feedback"), day:z.number().int(), rating:z.number().int().min(1).max(5).nullable() }).strict(),
]);
const orbitId = z.string().uuid();
const rematchWindow = 48 * 60 * 60 * 1000;
function side(member: Member, account: string) {
  return member.orbit.player_a.account_id === account ? 0 : 1;
}
function earliest(member: Member, today: number) {
  return Math.max(today - 90, Math.floor(member.orbit.started_on.getTime() / 86400000));
}
function owned(row: Row, member: Member) {
  return (
    row.account_a === member.orbit.player_a.account_id &&
    row.account_b === member.orbit.player_b.account_id
  );
}
function rematchOpen(row: Row) {
  return (
    row.round === 0 && !!row.completed_at && Date.now() - row.completed_at.getTime() < rematchWindow
  );
}
async function select(db: DB, orbit: string, day: number, round: number, lock = false) {
  const rows = lock
    ? await db.$queryRaw<
        Row[]
      >`SELECT * FROM duo_challenges WHERE orbit_id=${orbit} AND day=${day} AND round=${round} AND version=${DUO_VERSION} FOR UPDATE`
    : await db.$queryRaw<
        Row[]
      >`SELECT * FROM duo_challenges WHERE orbit_id=${orbit} AND day=${day} AND round=${round} AND version=${DUO_VERSION}`;
  return rows[0] ?? null;
}
async function ensure(db: DB, member: Member, day: number, round: number) {
  const orbit = member.orbit.id;
  let row = await select(db, orbit, day, round);
  if (!row && round === 0) {
    await db.$executeRaw`INSERT INTO duo_challenges(id,orbit_id,day,round,version,kind,seed,account_a,account_b) VALUES(${randomUUID()},${orbit},${day},0,${DUO_VERSION},${duoKind(day)},${BigInt(randomBytes(4).readUInt32LE(0))},${member.orbit.player_a.account_id!},${member.orbit.player_b.account_id!}) ON CONFLICT(orbit_id,day,round,version) DO NOTHING`;
    row = await select(db, orbit, day, round);
  }
  return row && owned(row, member) ? row : null;
}
async function state(db: DB, member: Member, account: string, day: number, round: number) {
  const today = ticketDay(Date.now()),
    min = earliest(member, today);
  if (day < min || day > today) return null;
  const row = await ensure(db, member, day, round);
  if (!row) return null;
  const index = side(member, account),
    mine = index === 0 ? row.input_a : row.input_b,
    partner = index === 0 ? row.input_b : row.input_a;
  const history = await db.$queryRaw<
    History[]
  >`SELECT day,round,kind,(result->>'score')::int AS score,on_time,CASE WHEN account_a=${account} THEN input_a IS NOT NULL ELSE input_b IS NOT NULL END AS "mineReady",CASE WHEN account_a=${account} THEN input_b IS NOT NULL ELSE input_a IS NOT NULL END AS "partnerReady" FROM duo_challenges WHERE orbit_id=${row.orbit_id} AND version=${DUO_VERSION} AND account_a=${row.account_a} AND account_b=${row.account_b} AND day BETWEEN ${min} AND ${today} ORDER BY day DESC,round DESC LIMIT 182`;
  const [progress] = await db.$queryRaw<
    { total: number; streak: number }[]
  >`WITH ranked AS (SELECT day,row_number() OVER(ORDER BY day DESC)::int AS n FROM duo_challenges WHERE orbit_id=${row.orbit_id} AND version=${DUO_VERSION} AND account_a=${row.account_a} AND account_b=${row.account_b} AND round=0 AND on_time AND day<=${today}), anchor AS (SELECT CASE WHEN max(day)=${today} THEN ${today} ELSE ${today - 1} END AS day FROM ranked) SELECT count(*)::int AS total,count(*) FILTER(WHERE ranked.day=anchor.day-ranked.n+1)::int AS streak FROM ranked CROSS JOIN anchor`;
  const rematch = round === 0 ? await select(db, row.orbit_id, day, 1) : null;
  const [ownFeedback] = row.result && round===0 ? await db.$queryRaw<{rating:number}[]>`
    SELECT rating FROM duo_feedback WHERE orbit_id=${row.orbit_id} AND account_id=${account} AND day=${day}` : [];
  return {
    id: row.id,
    day,
    round,
    today,
    earliest: min,
    kind: row.kind,
    side: index,
    part: duoPuzzle(row.kind, Number(row.seed)).parts[index],
    mine,
    partnerReady: partner !== null,
    result: row.result,
    completedAt: row.completed_at,
    onTime: row.on_time,
    history,
    streak: progress?.streak ?? 0,
    dailyFinishes: progress?.total ?? 0,
    feedback:ownFeedback?.rating??null,
    rematch:
      round === 0 && row.completed_at
        ? {
            available: rematchOpen(row) && !rematch,
            mine: !!(index === 0 ? row.rematch_a : row.rematch_b),
            theirs: !!(index === 0 ? row.rematch_b : row.rematch_a),
            ready: !!rematch,
            expires: new Date(row.completed_at.getTime() + rematchWindow),
          }
        : null,
  };
}
function ref(orbit: string, day: number, round: number) {
  return `${orbit}:${day}:${round}`;
}
async function news(db: DB, recipient: string, peer: string, kind: string, reference: string) {
  await db.$executeRaw`INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(${recipient},${peer},${kind},${reference}) ON CONFLICT DO NOTHING`;
}
export const duoRoutes: FastifyPluginAsyncZod = async (app) => {
  app.addHook("onRequest", async (_req, reply) => {
    reply.header("Cache-Control", "private, no-store");
  });
  app.get("/v1/orbits/:id/duo", async (req, reply) => {
    const account = (await getAuthAccount(req))?.accountId;
    if (!account) return reply.code(401).send({ error: "SIGN_IN_REQUIRED" });
    const id = orbitId.safeParse((req.params as { id: string }).id),
      query = z
        .object({ day: daySchema.optional(), round: roundSchema.default(0) })
        .safeParse(req.query);
    if (!id.success || !query.success) return reply.code(400).send({ error: "INVALID_CHALLENGE" });
    const member = await membership(prisma, id.data, account);
    if (!member) return reply.code(404).send({ error: "ORBIT_UNAVAILABLE" });
    const value = await state(
      prisma,
      member,
      account,
      query.data.day ?? ticketDay(Date.now()),
      query.data.round
    );
    if (value && value.day === value.today && value.mine === null) await recordContentSignal(req, { surface: "duo", content: `${DUO_VERSION}:${value.day}:${value.kind}`, mode: "orbit", stage: "exposed" });
    return value ?? reply.code(404).send({ error: "CHALLENGE_UNAVAILABLE" });
  });
  app.post(
    "/v1/orbits/:id/duo",
    { config: { rateLimit: { max: 40, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const account = (await getAuthAccount(req))?.accountId;
      if (!account) return reply.code(401).send({ error: "SIGN_IN_REQUIRED" });
      const id = orbitId.safeParse((req.params as { id: string }).id),
        parsed = body.safeParse(req.body);
      if (!id.success || !parsed.success)
        return reply.code(400).send({ error: "INVALID_CHALLENGE" });
      const cmd = parsed.data,
        today = ticketDay(Date.now());
      let peer: string | undefined,
        changed = false,
        activeRound = cmd.action === "submit" ? cmd.round : 0;
      const outcome = await prisma.$transaction(async (db) => {
        const member = await membership(db, id.data, account);
        if (!member) return { error: "ORBIT_UNAVAILABLE" };
        peer = member.peer!;
        if (cmd.day < earliest(member, today) || cmd.day > today)
          return { error: "CHALLENGE_UNAVAILABLE" };
        const index = side(member, account);
        const original = cmd.action==="feedback" ? await select(db,id.data,cmd.day,0) : await ensure(db, member, cmd.day, activeRound);
        if (!original) return { error: "CHALLENGE_UNAVAILABLE" };
        const row = await select(db, id.data, cmd.day, activeRound, true);
        if (!row || !owned(row, member)) return { error: "CHALLENGE_UNAVAILABLE" };
        if(cmd.action==="feedback"){
          if(!row.result)return {error:"CHALLENGE_UNAVAILABLE"};
          if(cmd.rating===null)await db.$executeRaw`DELETE FROM duo_feedback WHERE orbit_id=${id.data} AND account_id=${account} AND day=${cmd.day}`;
          else await db.$executeRaw`INSERT INTO duo_feedback(orbit_id,account_id,day,rating) VALUES(${id.data},${account},${cmd.day},${cmd.rating}) ON CONFLICT(orbit_id,account_id,day) DO UPDATE SET rating=excluded.rating`;
          return {ok:true};
        }
        if (cmd.action === "submit") {
          const existing = index === 0 ? row.input_a : row.input_b;
          if (existing !== null) return { ok: true };
          const puzzle = duoPuzzle(row.kind, Number(row.seed));
          if (!validDuoInput(puzzle.parts[index], cmd.input)) return { error: "INVALID_PICKS" };
          const a = index === 0 ? cmd.input : row.input_a,
            b = index === 1 ? cmd.input : row.input_b;
          const result = a && b ? duoResult(puzzle, a, b) : null;
          if (a && b && !result) return { error: "INVALID_PICKS" };
          await db.$executeRaw`UPDATE duo_challenges SET input_a=${a ? JSON.stringify(a) : null}::jsonb,input_b=${b ? JSON.stringify(b) : null}::jsonb,result=${result ? JSON.stringify(result) : null}::jsonb,completed_at=CASE WHEN ${!!result} THEN clock_timestamp() END,on_time=${!!result && row.round === 0 && ticketDay(Date.now()) === row.day} WHERE id=${row.id}`;
          if (result) {
            await db.$executeRaw`DELETE FROM ot_news WHERE kind='duo_half' AND ref=${ref(row.orbit_id, row.day, row.round)}`;
            await news(db, peer, account, "duo_complete", ref(row.orbit_id, row.day, row.round));
          } else await news(db, peer, account, "duo_half", ref(row.orbit_id, row.day, row.round));
          changed = true;
          return { ok: true };
        }
        if (!rematchOpen(row)) return { error: "REMATCH_EXPIRED" };
        const previous = await select(db, row.orbit_id, row.day, 1);
        if (previous) {
          activeRound = 1;
          return { ok: true };
        }
        const own = index === 0 ? row.rematch_a : row.rematch_b,
          other = index === 0 ? row.rematch_b : row.rematch_a;
        if (cmd.enabled === !!own) return { ok: true };
        const now = cmd.enabled ? new Date() : null;
        if (index === 0)
          await db.$executeRaw`UPDATE duo_challenges SET rematch_a=${now} WHERE id=${row.id}`;
        else await db.$executeRaw`UPDATE duo_challenges SET rematch_b=${now} WHERE id=${row.id}`;
        if (!cmd.enabled)
          await db.$executeRaw`UPDATE ot_news SET seen=now(),due=NULL WHERE recipient=${peer} AND peer=${account} AND kind='duo_rematch' AND ref=${ref(row.orbit_id, row.day, 0)}`;
        else if (other) {
          const seed = createHash("sha256")
            .update(JSON.stringify([row.seed.toString(), row.input_a, row.input_b, 1]))
            .digest()
            .readUInt32LE(0);
          await db.$executeRaw`INSERT INTO duo_challenges(id,orbit_id,day,round,version,kind,seed,account_a,account_b) VALUES(${randomUUID()},${row.orbit_id},${row.day},1,${DUO_VERSION},${row.kind},${BigInt(seed)},${row.account_a},${row.account_b}) ON CONFLICT DO NOTHING`;
          await db.$executeRaw`DELETE FROM ot_news WHERE kind='duo_rematch' AND ref=${ref(row.orbit_id, row.day, 0)}`;
          await news(db, peer, account, "duo_rematch_ready", ref(row.orbit_id, row.day, 1));
          activeRound = 1;
        } else await news(db, peer, account, "duo_rematch", ref(row.orbit_id, row.day, 0));
        changed = true;
        return { ok: true };
      });
      if ("error" in outcome)
        return reply
          .code(
            outcome.error === "ORBIT_UNAVAILABLE" || outcome.error === "CHALLENGE_UNAVAILABLE"
              ? 404
              : 409
          )
          .send(outcome);
      if (changed && peer)
        publishChatEvents([{ account: peer, event: { kind: "duo", orbitId: id.data } }]);
      const member = await membership(prisma, id.data, account);
      if (!member) return reply.code(404).send({ error: "ORBIT_UNAVAILABLE" });
      const value = await state(prisma, member, account, cmd.day, activeRound);
      if (changed && value && cmd.action === "submit") await recordContentSignal(req, { surface: "duo", content: `${DUO_VERSION}:${value.day}:${value.kind}`, mode: "orbit", stage: value.round === 0 ? "completed" : "replayed" });
      if (value?.result && changed && cmd.action === "submit") await recordContentSignal(req, { surface: "duo", content: `${DUO_VERSION}:${value.day}:${value.kind}`, mode: "orbit", stage: "shared" }, undefined, member.other.id);
      return value ?? reply.code(404).send({ error: "CHALLENGE_UNAVAILABLE" });
    }
  );
};
