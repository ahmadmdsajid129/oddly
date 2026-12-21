import { recordContentSignal } from "../services/content-engagement.js";
import { randomUUID } from "node:crypto";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  finalCoincidence, finalCoincidenceScope, coincidenceChoice, FINAL_COINCIDENCE_KIND,
  extractWhyYouTwo,
  screenSayItText,
  todayDropDate,
  type Prisma,
  type StoredAnswer,
} from "@oddly/shared";
import { getAuthAccount } from "../auth/tokens.js";
import { prisma } from "../db/client.js";
import { APPROVED_STICKER_KEYS } from "./nx.js";
import { publishChatEvents, type ChatEvent } from "../realtime/chat-live.js";
import { wakeChatPush } from "./inbox.js";
import { assignCoincidence } from "../db/coincidence-library.js";
import { accountRestriction, chatViolation, contextualReview, holdForReview, restrictAccount } from "../db/chat-safety.js";

export const CHAT_PHRASES = {
  hello: "Glad we found each other!",
  again: "Want to play another round?",
  surprise: "Which answer surprised you most?",
  evening: "See you at the next Drop!",
} as const;
export function trustLevel(
  ready: boolean,
  agreed: boolean,
  released: boolean
) {
  return !ready ? 0 : agreed && released ? 2 : 1;
}
export function safeChatText(value: string) {
  const text = value
    .normalize("NFKC")
    .replace(/[\p{Cf}\p{Cc}]/gu, "")
    .trim();
  const screened = screenSayItText(text);
  if (
    !screened.allowed ||
    chatViolation(text) ||
    /(?:\b(?:snapchat|whatsapp|telegram|instagram|discord|nudes?|naked|sext(?:ing)?|sex|sexual|porn|onlyfans|doxx?|kill|rape|suicide|otp|upi|paytm)\b|@|(?:\b[a-z0-9-]+\.(?:com|net|org|io|in)\b))/i.test(
      text
    )
  )
    return null;
  return text;
}
const command = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("send"),
    kind: z.enum(["sticker", "phrase", "text"]),
    value: z.string().min(1).max(80),
    requestId: z.string().uuid(),
  }).strict(),
  z.object({ action: z.literal("read"), through: z.string().regex(/^\d{1,18}$/) }),
  z.object({ action: z.literal("consent"), enabled: z.boolean() }),
  z.object({ action: z.literal("coincidence"), answer: z.number().int().min(0).max(1), guess: z.number().int().min(0).max(1), consent: z.literal(true), questionId:z.string().max(80).optional() }),
  z.object({ action: z.literal("coincidence_shortage"), consent: z.literal(true) }),
  z.object({ action: z.literal("nudge") }),
  z.object({
    action: z.literal("report"),
    messageId: z.string().uuid(),
    reason: z.enum(["harassment", "contact_attempt", "underage_suspected", "other"]),
  }),
  z.object({ action: z.literal("block") }),
]);
type Pref = {
  account_id: string;
  text_consent: boolean;
  nudge_day: Date | null;
  strikes: number;
  muted_until: Date | null;
  banned: boolean;
};
type Message = {
  id: string;
  sequence: string;
  from_player_id: string;
  expression_key: string;
  message_kind: string;
  body: string | null;
  created_at: Date;
  read_at: Date | null;
};

export async function membership(db: Prisma.TransactionClient, orbitId: string, accountId: string) {
  const orbit = await db.orbit.findUnique({
    where: { id: orbitId },
    include: { player_a: { include: { account: true } }, player_b: { include: { account: true } } },
  });
  if (!orbit || orbit.status !== "active") return null;
  const mine =
    orbit.player_a.account_id === accountId
      ? orbit.player_a
      : orbit.player_b.account_id === accountId
        ? orbit.player_b
        : null;
  const other = mine === orbit.player_a ? orbit.player_b : orbit.player_a;
  if (
    !mine ||
    !other.account_id ||
    other.account_id === accountId ||
    !mine.account ||
    !other.account ||
    mine.account.deleted_at ||
    other.account.deleted_at ||
    !mine.age_confirmed_at ||
    !other.age_confirmed_at
  )
    return null;
  const blocked = await db.block.findFirst({
    where: {
      OR: [
        { blocker: { account_id: accountId }, blocked: { account_id: other.account_id } },
        { blocker: { account_id: other.account_id }, blocked: { account_id: accountId } },
      ],
    },
  });
  return blocked ? null : { orbit, mine, other, peer: other.account_id };
}

async function sharedQuestion(
  db: Prisma.TransactionClient,
  left: string,
  right: string,
  lane: string | null
) {
  const match = await db.match.findFirst({
    where: {
      player_a_id: { in: [left, right] },
      player_b_id: { in: [left, right] },
      lane_id: lane,
      is_mutual: true,
      is_provisional: false,
      is_synthetic: { not: true },
    },
    orderBy: { drop_date: "desc" },
  });
  if (!match?.submission_a_id || !match.submission_b_id) return null;
  const rows = await db.submission.findMany({
    where: {
      id: { in: [match.submission_a_id, match.submission_b_id] },
      drop_date: match.drop_date,
    },
    select: { answers: true },
  });
  if (rows.length !== 2 || !Array.isArray(rows[0]?.answers) || !Array.isArray(rows[1]?.answers))
    return null;
  const shared = extractWhyYouTwo(
    rows[0].answers as unknown as StoredAnswer[],
    rows[1].answers as unknown as StoredAnswer[],
    new Map()
  );
  const questions = await db.question.findMany({where:{drop_id:match.drop_id,id:{in:shared.map(a=>a.question_id)},format:{in:["pick1","scene"]}},select:{id:true,payload:true,answerOptions:{select:{value:true,label:true}}}});
  const optionsSchema=z.object({options:z.array(z.object({value:z.string(),label:z.string()})).optional(),illustrations:z.array(z.object({value:z.string(),label:z.string()})).optional()});
  for(const a of shared){
    if(typeof a.value!=="string")continue;
    const q=questions.find(item=>item.id===a.question_id);
    if(!q)continue;
    const payload=optionsSchema.safeParse(q.payload);
    const label=[...q.answerOptions,...(payload.success?payload.data.options??payload.data.illustrations??[]:[])].find(option=>option.value===a.value)?.label;
    if(label&&label.length<=36&&safeChatText(label))return `We both chose “${label}”. What made you pick it?`;
  }
  const count = shared.length;
  return count
    ? `We shared ${count} ${count === 1 ? "pick" : "picks"} in our Drop. Which surprised you?`
    : null;
}

export const conversationRoutes: FastifyPluginAsyncZod = async (app) => {
  app.route({
    method: ["GET", "POST"],
    url: "/v1/matches/:dropId/hello",
    schema: { params: z.object({ dropId: z.string().uuid() }) },
    handler: async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      const account = (await getAuthAccount(req))?.accountId;
      if (!account) return reply.code(401).send({ error: "SIGN_IN_REQUIRED" });
      const { dropId } = req.params as { dropId: string };
      const input = z.object({ sticker: z.string() }).safeParse(req.body);
      if (
        req.method === "POST" &&
        (!input.success || !APPROVED_STICKER_KEYS.has(input.data.sticker))
      )
        return reply.code(400).send({ error: "INVALID_STICKER_KEY" });
      const keys = [...APPROVED_STICKER_KEYS];
      const result = await prisma.$transaction(async (db) => {
        const match = await db.match.findFirst({
          where: {
            drop_id: dropId,
            is_mutual: true,
            is_provisional: false,
            OR: [{ player_a: { account_id: account } }, { player_b: { account_id: account } }],
          },
          include: {
            player_a: { include: { account: true } },
            player_b: { include: { account: true } },
          },
          orderBy: { matched_at: "desc" },
        });
        if (!match || match.is_synthetic) return null;
        const mine = match.player_a.account_id === account ? match.player_a : match.player_b,
          other = mine === match.player_a ? match.player_b : match.player_a,
          peer = other.account_id;
        if (
          !peer ||
          peer === account ||
          !mine.age_confirmed_at ||
          !other.age_confirmed_at ||
          !mine.account ||
          !other.account ||
          mine.account.deleted_at ||
          other.account.deleted_at
        )
          return null;
        const blocked = await db.block.findFirst({
          where: {
            OR: [
              { blocker: { account_id: account }, blocked: { account_id: peer } },
              { blocker: { account_id: peer }, blocked: { account_id: account } },
            ],
          },
        });
        if (
          blocked ||
          (await db.orbit.findFirst({
            where: {
              status: "ended",
              OR: [
                { player_a_id: mine.id, player_b_id: other.id },
                { player_a_id: other.id, player_b_id: mine.id },
              ],
            },
          }))
        )
          return null;
        const scope = "hello:" + dropId + ":" + [mine.id, other.id].sort().join(":");
        if (input.success && req.method === "POST") {
          const restriction=await accountRestriction(db,account);
          if(restriction?.banned || (restriction?.muted_until && restriction.muted_until>new Date()))return {error:"CHAT_RESTRICTED"};
          const created = await db.discoveryPlay.createMany({
            data: [
              {
                player_id: mine.id,
                scope,
                kind: "hello",
                choice: keys.indexOf(input.data.sticker),
              },
            ],
            skipDuplicates: true,
          });
          if (created.count)
            await db.$executeRaw`INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(${peer},${account},'twin_hello',${dropId}) ON CONFLICT DO NOTHING`;
        }
        const rows = await db.discoveryPlay.findMany({
          where: { scope, kind: "hello", player_id: { in: [mine.id, other.id] } },
        });
        return {
          mine: keys[rows.find((r) => r.player_id === mine.id)?.choice ?? -1] ?? null,
          theirs: keys[rows.find((r) => r.player_id === other.id)?.choice ?? -1] ?? null,
        };
      });
      if(result && "error" in result)return reply.code(403).send(result);
      return result ?? reply.code(404).send({ error: "TWIN_UNAVAILABLE" });
    },
  });
  app.route({
    method: ["GET", "POST"],
    url: "/v1/orbits/:id/conversation",
    schema: {
      params: z.object({ id: z.string().uuid() }),
      querystring: z.object({
        before: z
          .string()
          .regex(/^\d{1,18}$/)
          .optional(),
      }),
    },
    handler: async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      const account = (await getAuthAccount(req))?.accountId;
      if (!account) return reply.code(401).send({ error: "SIGN_IN_REQUIRED" });
      const { id } = req.params as { id: string };
      const { before } = req.query as { before?: string };
      const parsed = command.safeParse(req.body);
      if (req.method === "POST" && !parsed.success)
        return reply.code(400).send({ error: "INVALID_ACTION" });
      const cmd = req.method === "POST" && parsed.success ? parsed.data : null;
      let changed: { account: string; event: ChatEvent }[] = [];
      let sharedPeer: string | undefined;
      const result = await prisma.$transaction(async (db) => {
        if (cmd) await db.$queryRaw`SELECT id FROM orbits WHERE id=${id} FOR UPDATE`;
        const m = await membership(db, id, account);
        if (!m) return { status: 404, data: { error: "ORBIT_UNAVAILABLE" } };
        const { orbit, mine, other, peer } = m;
        if(cmd)await db.$queryRaw`SELECT id FROM accounts WHERE id IN (${account},${peer}) ORDER BY id FOR UPDATE`;
        const notify = (kind: ChatEvent["kind"], target: string | null = id) => {
          changed = [{ account: peer, event: { orbitId: target, kind } }, { account, event: { orbitId: target, kind: "change" } }];
        };
        const scope = finalCoincidenceScope(id);
        const [flag, preferences, icebreaker] = await Promise.all([
          db.appConfig.findUnique({ where: { key: "feature.orbit_free_text" } }),
          db.$queryRaw<Pref[]>`SELECT * FROM orbit_chat_preferences WHERE orbit_id=${id}`,
          sharedQuestion(db, mine.id, other.id, orbit.lane_id),
        ]);
        const shortagePicks=await db.discoveryPlay.findMany({where:{scope,kind:"coincidence_shortage",player_id:{in:[mine.id,other.id]}}});
        const assigned = shortagePicks.length?null:await assignCoincidence(db, id, account, peer);
        const picks=await db.discoveryPlay.findMany({where:{scope,kind:FINAL_COINCIDENCE_KIND,player_id:{in:[mine.id,other.id]}}});
        let own = picks.find(p => p.player_id === mine.id)?.choice;
        const partner = picks.find(p => p.player_id === other.id)?.choice;
        const prompt = assigned ? [assigned.prompt, assigned.option_a, assigned.option_b] as const : undefined;
        let coincidence = prompt ? finalCoincidence(id, own, partner, prompt) : null;
        const released = flag?.value !== false;
        const me = preferences.find((p) => p.account_id === account),
          them = preferences.find((p) => p.account_id === peer);
        const muted = !!me?.muted_until && me.muted_until > new Date();
        const sanction=await accountRestriction(db,account);
        const restricted=!!me?.banned||muted||!!sanction?.banned||!!(sanction?.muted_until&&sanction.muted_until>new Date());
        let consent = !!me?.text_consent;
        const peerConsent = !!them?.text_consent;
        const legacy = orbit.chat_state === "chat_ready" && (orbit.unlocked_by === "legacy_chat" || orbit.unlocked_by==="coincidence_shortage" || (consent && peerConsent));
        let ready = !!coincidence?.complete || legacy || shortagePicks.length===2;
        let level = trustLevel(ready, consent && peerConsent, released);
        const phrases: Record<string, string> = {
          ...CHAT_PHRASES,
          ...(icebreaker ? { shared: icebreaker } : {}),
        };
        const fail = (status: number, error: string) => ({ status, data: { error } });
        if(cmd?.action==="coincidence_shortage"){
          if(prompt||own!==undefined||partner!==undefined||!released||restricted)return fail(403,"CHAT_RESTRICTED");
          if(!shortagePicks.some(p=>p.player_id===mine.id)){
            await db.discoveryPlay.create({data:{player_id:mine.id,scope,kind:"coincidence_shortage",choice:1}});
            await db.$executeRaw`INSERT INTO orbit_chat_preferences(orbit_id,account_id,text_consent) VALUES(${id},${account},true) ON CONFLICT(orbit_id,account_id) DO UPDATE SET text_consent=true`;
            consent=true;
            const complete=shortagePicks.some(p=>p.player_id===other.id);
            ready=complete||legacy;
            level=trustLevel(ready,consent&&peerConsent,released);
            if(complete){
              await db.orbit.update({where:{id},data:{chat_state:"chat_ready",unlock_state:"unlocked",unlocked_by:"coincidence_shortage",unlocked_at:new Date(),consent_at:new Date(),consent_player_id:null}});
              await db.$executeRaw`INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(${peer},${account},'chat_unlocked',${id}),(${account},${peer},'chat_unlocked',${id}) ON CONFLICT DO NOTHING`;
            }else{
              await db.$executeRaw`INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(${peer},${account},'coincidence_waiting',${id}) ON CONFLICT DO NOTHING`;
            }
            notify("challenge");
          }
        }
        if (cmd?.action === "coincidence") {
          if (!prompt) return fail(409, "COINCIDENCE_INVENTORY_EMPTY");
          if(cmd.questionId!==assigned?.id && (cmd.questionId!==undefined||!assigned?.id.startsWith("legacy-")))return fail(409,"COINCIDENCE_CHANGED");
          if (!released || restricted) return fail(403, "CHAT_RESTRICTED");
          const choice = coincidenceChoice(cmd.answer, cmd.guess);
          if (own !== undefined && own !== choice) return fail(409, "COINCIDENCE_SEALED");
          if (own === undefined) {
            await db.discoveryPlay.create({ data: { player_id: mine.id, scope, kind: FINAL_COINCIDENCE_KIND, choice } });
            await db.$executeRaw`INSERT INTO orbit_chat_preferences(orbit_id,account_id,text_consent) VALUES(${id},${account},true) ON CONFLICT(orbit_id,account_id) DO UPDATE SET text_consent=true`;
            own = choice;
            consent = true;
            coincidence = finalCoincidence(id, own, partner, prompt);
            if (coincidence.complete) {
              sharedPeer = other.id;
              await db.orbit.update({ where: { id }, data: { chat_state: "chat_ready", unlock_state: "unlocked", unlocked_by: "final_coincidence", unlocked_at: new Date(), consent_at: new Date(), consent_player_id: null } });
              await db.$executeRaw`INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(${peer},${account},'chat_unlocked',${id}),(${account},${peer},'chat_unlocked',${id}) ON CONFLICT DO NOTHING`;
            } else {
              await db.$executeRaw`INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(${peer},${account},'coincidence_waiting',${id}) ON CONFLICT DO NOTHING`;
            }
            ready = coincidence.complete || legacy;
            level = trustLevel(ready, consent && peerConsent, released);
            notify("challenge");
          }
        }
        if (cmd?.action === "block") {
          await db.block.upsert({
            where: { blocker_id_blocked_id: { blocker_id: mine.id, blocked_id: other.id } },
            create: { blocker_id: mine.id, blocked_id: other.id },
            update: {},
          });
          await db.orbit.updateMany({
            where: {
              status: "active",
              OR: [
                { player_a: { account_id: account }, player_b: { account_id: peer } },
                { player_a: { account_id: peer }, player_b: { account_id: account } },
              ],
            },
            data: {
              status: "ended",
              ended_on: new Date(todayDropDate(new Date()) + "T00:00:00Z"),
              ended_by: mine.id,
            },
          });
          notify("change", null);
          return { status: 200, data: { ok: true, blocked: true } };
        }
        if (cmd?.action === "consent") {
          if (cmd.enabled && (!ready || !released || restricted))
            return fail(403, "TEXT_LOCKED");
          if (legacy && !coincidence?.complete && orbit.unlocked_by !== "legacy_chat" && orbit.unlocked_by!=="coincidence_shortage")
            await db.orbit.update({ where: { id }, data: { unlocked_by: "legacy_chat" } });
          await db.$executeRaw`INSERT INTO orbit_chat_preferences(orbit_id,account_id,text_consent) VALUES(${id},${account},${cmd.enabled}) ON CONFLICT(orbit_id,account_id) DO UPDATE SET text_consent=excluded.text_consent`;
          consent = cmd.enabled;
          level = trustLevel(ready, consent && peerConsent, released);
          notify("change");
        }
        if (cmd?.action === "read") {
          const read = await db.$executeRaw`UPDATE orbit_stickers SET read_at=now() WHERE orbit_id=${id} AND from_player_id=${other.id} AND sequence<=${cmd.through}::bigint AND read_at IS NULL`;
          await db.$executeRaw`UPDATE ot_news SET seen=now(),due=null WHERE recipient=${account} AND kind='chat_message' AND ref IN (SELECT ${id}||':'||sequence::text FROM orbit_stickers WHERE orbit_id=${id} AND sequence<=${cmd.through}::bigint)`;
          if (read) notify("change");
        }
        if (cmd?.action === "nudge") {
          if(restricted)return fail(403,"CHAT_RESTRICTED");
          const day = todayDropDate(new Date());
          const count =
            await db.$executeRaw`INSERT INTO orbit_chat_preferences(orbit_id,account_id,nudge_day) VALUES(${id},${account},${day}::date) ON CONFLICT(orbit_id,account_id) DO UPDATE SET nudge_day=excluded.nudge_day WHERE orbit_chat_preferences.nudge_day IS DISTINCT FROM excluded.nudge_day`;
          if (count)
            await db.$executeRaw`INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(${peer},${account},'chat_nudge',${id + ":" + day}) ON CONFLICT DO NOTHING`;
        }
        if (cmd?.action === "report") {
          const evidence = await db.$queryRaw<
            Message[]
          >`SELECT id,sequence::text,from_player_id,expression_key,message_kind,body,created_at,read_at FROM orbit_stickers WHERE orbit_id=${id} AND sequence <= (SELECT sequence FROM orbit_stickers WHERE id=${cmd.messageId} AND orbit_id=${id} AND from_player_id=${other.id}) ORDER BY sequence DESC LIMIT 20`;
          if (!evidence.some((e) => e.id === cmd.messageId))
            return fail(404, "MESSAGE_UNAVAILABLE");
          await db.$executeRaw`INSERT INTO orbit_chat_reports(orbit_id,reporter,subject,message_id,reason,evidence) VALUES(${id},${account},${peer},${cmd.messageId},${cmd.reason},${JSON.stringify(evidence)}::jsonb) ON CONFLICT DO NOTHING`;
        }
        if (cmd?.action === "send") {
          const prior = await db.$queryRaw<
            { id: string }[]
          >`SELECT id FROM orbit_stickers WHERE orbit_id=${id} AND from_player_id=${mine.id} AND client_key=${cmd.requestId}`;
          if (!prior.length) {
            if (restricted) return fail(403, "CHAT_RESTRICTED");
            const [attempts]=await db.$queryRaw<{n:bigint}[]>`SELECT (SELECT count(*) FROM (SELECT 1 FROM orbit_stickers WHERE orbit_id=${id} AND from_player_id=${mine.id} AND created_at>now()-interval '1 minute' LIMIT 10) recent)+(SELECT count(*) FROM (SELECT 1 FROM account_chat_violations WHERE account_id=${account} AND created_at>now()-interval '1 minute' LIMIT 10) rejected) AS n`;
            if((attempts?.n??0n)>=10n)return fail(429,"RATE_LIMITED");
            if (cmd.kind === "sticker" && !APPROVED_STICKER_KEYS.has(cmd.value))
              return fail(400, "INVALID_STICKER_KEY");
            if (cmd.kind === "phrase" && (level < 1 || !Object.hasOwn(phrases, cmd.value)))
              return fail(403, "PHRASES_LOCKED");
            if (cmd.kind === "text" && level < 2) return fail(403, "TEXT_LOCKED");
            let body = cmd.kind === "phrase" ? phrases[cmd.value]! : null;
            if (cmd.kind === "text") {
              const recentText=await db.$queryRaw<{body:string;from_player_id:string}[]>`SELECT body,from_player_id FROM orbit_stickers WHERE orbit_id=${id} AND message_kind='text' AND body IS NOT NULL AND created_at>now()-interval '10 minutes' ORDER BY sequence DESC LIMIT 6`;
              recentText.reverse();
              const violation=chatViolation(cmd.value,recentText.filter(row=>row.from_player_id===mine.id).map(row=>row.body));
              const combinedViolation=chatViolation(cmd.value,recentText.map(row=>row.body));
              body = safeChatText(cmd.value);
              if (!body || violation) {
                await restrictAccount(db,account,cmd.requestId,id,violation??"unsafe_text",{text:cmd.value,context:recentText.map(r=>r.body)});
                return fail(400, "MESSAGE_REJECTED");
              }
              if(combinedViolation){
                await holdForReview(db,account,cmd.requestId,id,combinedViolation,{text:cmd.value,context:recentText.map(r=>r.body)});
                return fail(400,"MESSAGE_REJECTED");
              }
              const model=await contextualReview(cmd.value,recentText.map(row=>row.body));
              if(model.decision==="unavailable")return fail(503,"SCREENING_UNAVAILABLE");
              if(model.decision==="review"){
                const unsupported=model.model?.category==="unsupported_script";
                await holdForReview(db,account,cmd.requestId,id,unsupported?"unsupported_script":"contextual_risk",{text:cmd.value,context:recentText.map(r=>r.body),model:model.model});
                return fail(400,unsupported?"LANGUAGE_REVIEW_REQUIRED":"MESSAGE_HELD");
              }
            }
            const [created] = await db.$queryRaw<
              { sequence: string }[]
            >`INSERT INTO orbit_stickers(id,orbit_id,from_player_id,expression_key,message_kind,body,client_key) VALUES(${randomUUID()},${id},${mine.id},${cmd.kind === "sticker" ? cmd.value : cmd.kind},${cmd.kind},${body},${cmd.requestId}) RETURNING sequence::text`;
            if (created) {
              await db.$executeRaw`INSERT INTO ot_news(recipient,peer,kind,ref) VALUES(${peer},${account},'chat_message',${id + ":" + created.sequence}) ON CONFLICT DO NOTHING`;
              notify("message");
            }
          }
        }
        const rows = await db.$queryRaw<
          Message[]
        >`SELECT id,sequence::text,from_player_id,expression_key,message_kind,body,created_at,read_at FROM orbit_stickers WHERE orbit_id=${id} AND (${before ?? null}::bigint IS NULL OR sequence<${before ?? null}::bigint) ORDER BY sequence DESC LIMIT 51`;
        const [unread] = await db.$queryRaw<
          { n: bigint }[]
        >`SELECT count(*) AS n FROM orbit_stickers WHERE orbit_id=${id} AND from_player_id=${other.id} AND read_at IS NULL`;
        return {
          status: 200,
          data: {
            ok: true,
            level,
            coincidence,
            questionId:assigned?.id??null,
            shortageAccepted:shortagePicks.some(p=>p.player_id===mine.id)||cmd?.action==="coincidence_shortage",
            shared: ready,
            qualifying: ready,
            chatReady: ready,
            released,
            consent,
            peerConsent,
            partner: { nickname: `Twin #${other.id.slice(0, 4).toUpperCase()}`, region: other.region },
            coStreak: orbit.co_streak_current,
            bestStreak: orbit.co_streak_best,
            streakStamps: [3, 7, 14, 30].filter((days) => days <= orbit.co_streak_best),
            restricted,
            restriction: sanction,
            phrases,
            unread: Number(unread?.n ?? 0),
            hasMore: rows.length > 50,
            messages: rows
              .slice(0, 50)
              .reverse()
              .map((r) => ({
                id: r.id,
                sequence: r.sequence,
                from_me: r.from_player_id === mine.id,
                expression_key: r.expression_key,
                kind: r.message_kind,
                body: r.body,
                created_at: r.created_at,
                read: !!r.read_at,
              })),
          },
        };
      });
      if (result.status === 200 && result.data.questionId && result.data.coincidence) {
        if (!cmd && !before && !result.data.coincidence.mine) await recordContentSignal(req, { surface: "coincidence", content: result.data.questionId, mode: "orbit", stage: "exposed" });
        if (cmd?.action === "coincidence" && changed.length) await recordContentSignal(req, { surface: "coincidence", content: result.data.questionId, mode: "orbit", stage: "completed" });
        if (result.data.coincidence.complete && cmd?.action === "coincidence" && changed.length) await recordContentSignal(req, { surface: "coincidence", content: result.data.questionId, mode: "orbit", stage: "shared" }, undefined, sharedPeer);
      }
      if (result.status === 200 && changed.length) {
        publishChatEvents(changed);
        if (cmd?.action === "send" || cmd?.action === "coincidence" || cmd?.action==="coincidence_shortage") wakeChatPush();
      }
      if (result.status === 200 && cmd?.action === "nudge") wakeChatPush();
      return reply.code(result.status).send(result.data);
    },
  });
};
