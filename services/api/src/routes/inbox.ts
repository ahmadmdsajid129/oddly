import { z } from "zod";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { prisma as db } from "../db/client.js";
import { getAuthAccount } from "../auth/tokens.js";
import { isQuietHours } from "../notifications/orbit-push.js";
const messages = {
  recap: ["Your Drop results are ready.", "/recap"],
  twin: ["Your mutual Twin is ready.", "/recap"],
  perfect: ["Five shared picks. Meet your Twin.", "/recap"],
  reunion: ["You found each other again.", "/recap"],
  orbit: ["You both chose Keep. Open your Orbit.", "/orbit"],
  keep: ["Your Twin sent a Keep.", "/orbit"],
  hidden: ["Someone found the same secret ticket.", "/?tickets=1"],
  half: ["Your Orbit partner sent half a puzzle.", "/?tickets=1"],
  studio_half: ["Your Twin left half a new activity.", "/orbit"],
  studio_complete: ["A shared Orbit memory is ready.", "/orbit"],
  chat_message: ["Your Twin left a message.", "/orbit"],
  chat_nudge: ["Your Twin invited you back to your Orbit.", "/orbit"],
  coincidence_waiting: ["Your Twin sealed their Final Coincidence.", "/orbit"],
  chat_unlocked: ["Your Final Coincidence is ready. Open your chat.", "/orbit"],
  twin_hello: ["A mutual Twin sent you a sticker.", "/recap"],
  duo_half: ["Your Twin sealed their half of a Duo Challenge.", "/games/duo"],
  duo_complete: ["Your Duo Challenge result is ready!", "/games/duo"],
  duo_rematch: ["Your Twin wants another round.", "/games/duo"],
  duo_rematch_ready: ["Your private rematch is ready.", "/games/duo"],
  daily_game_ready: ["Your Twin left a new game result.", "/games"],
  friend_compare_ready: ["Your friend's five picks are ready to reveal.", "/friends"],
  paper_invite: ["Your Twin sent you a private game challenge.", "/games"],
  paper_result: ["Your private game result is ready.", "/games"],
  party_hour: ["Party Hour is open. Start a private room with your circle.", "/games/party"],
};
type News = {
  id: string;
  kind: keyof typeof messages;
  seen: Date | null;
  created: Date;
  ref: string;
};
function isDuoNews(kind:string):kind is "duo_half"|"duo_complete"|"duo_rematch"|"duo_rematch_ready" {return ["duo_half","duo_complete","duo_rematch","duo_rematch_ready"].includes(kind);}
function duoUrl(ref:string) { const [orbit,day,round]=ref.split(":");return `/games/duo?orbit=${orbit}&day=${day}&round=${round}`; }
function paperUrl(ref: string) {
  const [id, kind] = ref.split(":");
  return `/games/${kind === "perception" ? "perception-daily" : "mind-sprint"}?room=${id}`;
}
function isPaperNews(kind: string): kind is "paper_invite" | "paper_result" {
  return kind === "paper_invite" || kind === "paper_result";
}
function present(n: News) {
  const [body, url] = messages[n.kind]!;
  const chat = ["chat_message", "chat_nudge", "coincidence_waiting", "chat_unlocked"].includes(
    n.kind
  );
  return {
    id: n.id,
    body,
    channel: chat ? "chat" : "drop",
    url:
      isPaperNews(n.kind) ? paperUrl(n.ref) : isDuoNews(n.kind) ? duoUrl(n.ref) : n.kind === "daily_game_ready" ? `/games/${n.ref.split(":")[1] === "ghost" ? "ghost-twin" : "twin-perception"}?orbit=${n.ref.split(":")[0]}&day=${n.ref.split(":")[2]}` : n.kind === "friend_compare_ready" ? "/friends?id=" + n.ref : n.kind === "orbit"
        ? "/orbit/" + n.ref
        : n.kind === "chat_message" ||
            n.kind === "chat_nudge" ||
            n.kind === "coincidence_waiting" ||
            n.kind === "chat_unlocked"
          ? "/orbit/" + n.ref.split(":")[0] + "#conversation"
          : n.kind === "studio_half" || n.kind === "studio_complete"
            ? "/orbit/" + n.ref.split(":")[0] + "#studio"
            : url,
    seen: !!n.seen,
    created: n.created,
  };
}
export function pushHost(endpoint: string) {
  try {
    const u = new URL(endpoint);
    return (
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      ["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"].includes(
        u.hostname
      )
    );
  } catch {
    return false;
  }
}
const cmd = z.discriminatedUnion("action", [
  z.object({ action: z.literal("read"), id: z.string().regex(/^\d{1,18}$/) }),
  z.object({ action: z.literal("off"), channel: z.enum(["drop", "chat"]).default("drop") }),
  z.object({
    action: z.literal("enable"),
    channel: z.enum(["drop", "chat"]).default("drop"),
    endpoint: z.string().max(2048).refine(pushHost),
    keys: z.object({ p256dh: z.string().min(40).max(150), auth: z.string().min(12).max(80) }),
  }),
]);
export const ready = () =>
  !!(process.env.VAPID_PRIVATE_KEY && process.env.VAPID_PUBLIC_KEY && process.env.VAPID_SUBJECT);
export const inboxRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/v1/push/key", async (_req, reply) => {
    reply.header("Cache-Control", "no-store");
    return { key: ready() ? process.env.VAPID_PUBLIC_KEY : null };
  });
  app.route({
    method: ["GET", "POST"],
    url: "/v1/inbox",
    handler: async (req, reply) => {
      reply.header("Cache-Control", "private, no-store");
      const me = (await getAuthAccount(req))?.accountId;
      if (!me) return reply.code(401).send();
      if (req.method === "POST") {
        const parsed = cmd.safeParse(req.body);
        if (!parsed.success) return reply.code(400).send();
        const c = parsed.data;
        if (c.action === "read")
          await db.$executeRaw`UPDATE ot_news SET seen=now(),due=null WHERE id=${c.id}::bigint AND recipient=${me}`;
        if (c.action === "off") {
          await db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM accounts WHERE id=${me} FOR UPDATE`;
            if (c.channel === "chat")
              await tx.$executeRaw`UPDATE ot_devices SET chat_enabled=false WHERE recipient=${me}`;
            else {
              await tx.$executeRaw`UPDATE ot_devices SET drop_enabled=false WHERE recipient=${me}`;
              await tx.pushSubscription.updateMany({
                where: { player: { account_id: me }, is_active: true },
                data: { is_active: false },
              });
            }
            await tx.$executeRaw`DELETE FROM ot_devices WHERE recipient=${me} AND NOT chat_enabled AND NOT drop_enabled`;
          });
        }
        if (c.action === "enable") {
          if (!ready()) return reply.code(503).send();
          await db.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT id FROM accounts WHERE id=${me} FOR UPDATE`;
            const [prior] = await tx.$queryRaw<
              { chat: boolean | null; drop_on: boolean | null }[]
            >`SELECT bool_or(chat_enabled) AS chat, bool_or(drop_enabled) AS drop_on FROM ot_devices WHERE recipient=${me} AND enabled`;
            const chat = c.channel === "chat" || !!prior?.chat;
            const drop = c.channel === "drop" || !!prior?.drop_on;
            await tx.$executeRaw`DELETE FROM ot_devices WHERE recipient=${me}`;
            await tx.$executeRaw`INSERT INTO ot_devices(endpoint,recipient,keys,chat_enabled,drop_enabled) VALUES (${c.endpoint},${me},${JSON.stringify(c.keys)}::jsonb,${chat},${drop}) ON CONFLICT(endpoint) DO UPDATE SET recipient=excluded.recipient,keys=excluded.keys,enabled=true,chat_enabled=excluded.chat_enabled,drop_enabled=excluded.drop_enabled`;
            if (c.channel === "chat" && !prior?.chat)
              await tx.$executeRaw`UPDATE ot_news SET due=null WHERE recipient=${me} AND kind IN ('chat_message','chat_nudge','coincidence_waiting','chat_unlocked')`;
          });
        }
      }
      const items = await db.$queryRaw<
        News[]
      >`SELECT n.id::text,n.kind,n.created,n.seen,n.ref FROM ot_visible n WHERE n.recipient=${me} AND (n.kind NOT IN ('studio_half','studio_complete','chat_message','chat_nudge','coincidence_waiting','chat_unlocked') OR EXISTS(SELECT 1 FROM orbits o WHERE o.id=split_part(n.ref,':',1) AND o.status='active'))  AND (n.kind<>'daily_game_ready' OR EXISTS(SELECT 1 FROM orbits o JOIN daily_game_sharing a ON a.orbit_id=o.id AND a.account_id=n.recipient AND a.enabled JOIN daily_game_sharing b ON b.orbit_id=o.id AND b.account_id=n.peer AND b.enabled AND b.game=a.game WHERE o.id=split_part(n.ref,':',1) AND o.status='active' AND a.game=split_part(n.ref,':',2)))  AND (n.kind NOT LIKE 'duo_%' OR EXISTS(SELECT 1 FROM duo_challenges d JOIN orbits o ON o.id=d.orbit_id WHERE d.orbit_id=split_part(n.ref,':',1) AND d.day::text=split_part(n.ref,':',2) AND d.round::text=split_part(n.ref,':',3) AND o.status='active' AND d.day>=floor((extract(epoch FROM clock_timestamp())-5400)/86400)::int-90 AND ((d.account_a=n.recipient AND d.account_b=n.peer) OR (d.account_b=n.recipient AND d.account_a=n.peer)) AND (n.kind<>'duo_rematch' OR (d.completed_at>now()-interval '48 hours' AND ((d.account_a=n.peer AND d.rematch_a IS NOT NULL AND d.rematch_b IS NULL) OR (d.account_b=n.peer AND d.rematch_b IS NOT NULL AND d.rematch_a IS NULL)))))) AND (n.kind NOT IN ('paper_invite','paper_result') OR EXISTS(SELECT 1 FROM paper_rooms p WHERE p.id=split_part(n.ref,':',1) AND p.revoked_at IS NULL AND p.expires_at>now() AND (p.orbit_id IS NULL OR EXISTS(SELECT 1 FROM orbits o WHERE o.id=p.orbit_id AND o.status='active')) AND (p.friend_orbit IS NULL OR EXISTS(SELECT 1 FROM orbits o WHERE o.id=p.friend_orbit AND o.status='active')))) AND (n.kind<>'friend_compare_ready' OR EXISTS(SELECT 1 FROM friend_comparisons f WHERE f.id=n.ref AND f.revoked_at IS NULL AND f.completed_at IS NOT NULL)) ORDER BY n.created DESC,n.id DESC LIMIT 40`;
      const [devices] = await db.$queryRaw<
        { chat: boolean | null; drop_on: boolean | null }[]
      >`SELECT bool_or(chat_enabled) AS chat,bool_or(drop_enabled) AS drop_on FROM ot_devices WHERE recipient=${me} AND enabled`;
      const dropEnabled =
        !!devices?.drop_on ||
        !!(await db.pushSubscription.findFirst({
          where: { player: { account_id: me }, is_active: true },
          select: { id: true },
        }));
      return {
        items: items.map(present),
        enabled: dropEnabled,
        dropEnabled,
        chatEnabled: !!devices?.chat,
        key: ready() ? process.env.VAPID_PUBLIC_KEY : null,
      };
    },
  });
};
export type Device = { endpoint: string; keys: { auth: string; p256dh: string } };
type PushContext = { room: string; body: string } | { orbit: string; body: string } | { comparison: string; body: string } | { gameRef:string;body:string } | { duoRef:string;body:string } | { paperRef:string;body:string } | { partyHour:true;body:string };
export async function send(subscription: Device, id: string, context?: PushContext) {
  const { webpush } = require("@oddly/worker/src/push/vapid.ts");
  const qa = context && "room" in context ? context : undefined;
  const chat = context && "orbit" in context ? context : undefined;
  const duo = context && "duoRef" in context ? context : undefined;
  const paper = context && "paperRef" in context ? context : undefined;
  const game = context && "gameRef" in context ? context : undefined;
  const friend = context && "comparison" in context ? context : undefined;
  await webpush.sendNotification(
    subscription,
    JSON.stringify({
      title: chat ? "OmeTwin · Chat" : "OmeTwin",
      body: context?.body ?? "A new note is waiting in your inbox.",
      tag: chat ? `ot-chat-${chat.orbit}` : "ot-" + id,
      url: context && "partyHour" in context ? "/games/party" : paper ? paperUrl(paper.paperRef) : duo ? duoUrl(duo.duoRef) : qa ? "/qa/" + qa.room : chat ? `/orbit/${chat.orbit}#conversation` : friend ? `/friends?id=${friend.comparison}` : game ? `/games/${game.gameRef.split(":")[1] === "ghost" ? "ghost-twin" : "twin-perception"}?orbit=${game.gameRef.split(":")[0]}&day=${game.gameRef.split(":")[2]}` : "/?inbox=1",
      channel: chat ? "chat" : "drop_live",
    }),
    {
      timeout: 5000,
      TTL: qa ? 120 : 3600,
      vapidDetails: {
        subject: process.env.VAPID_SUBJECT,
        privateKey: process.env.VAPID_PRIVATE_KEY,
        publicKey: process.env.VAPID_PUBLIC_KEY,
      },
    }
  );
}
export async function flushInbox(dispatch = send, now = new Date()) {
  if ((dispatch === send && !ready()) || isQuietHours(now)) return;
  const jobs = await db.$queryRaw<(Device & { recipient: string; id: string; attempts: number; kind: string; ref: string })[]>`
 WITH batch AS (
 SELECT n.id,d.endpoint,d.keys FROM ot_news n JOIN ot_devices d ON d.recipient=n.recipient AND d.enabled AND d.drop_enabled
 WHERE n.due<=now() AND (n.kind<>'party_hour' OR EXISTS(SELECT 1 FROM party_reminders r WHERE r.account_id=n.recipient)) AND n.created>now()-interval '24 hours' AND n.seen IS NULL AND n.attempts<5
 AND n.kind NOT IN ('chat_message','chat_nudge','coincidence_waiting','chat_unlocked')
 AND NOT EXISTS(SELECT 1 FROM ot_news o WHERE o.recipient=n.recipient AND o.id<n.id AND o.attempts<5 AND o.due IS NOT NULL AND o.created>now()-interval '24 hours' AND o.kind NOT IN ('chat_message','chat_nudge','coincidence_waiting','chat_unlocked'))
 AND (SELECT count(*) FROM ot_news x WHERE x.recipient=n.recipient AND x.delivered>now()-interval '24 hours' AND x.kind NOT IN ('chat_message','chat_nudge','coincidence_waiting','chat_unlocked'))<2
 ORDER BY n.id LIMIT 12 FOR UPDATE OF n SKIP LOCKED)
 UPDATE ot_news SET due=now()+interval '2 minutes',attempts=attempts+1 FROM batch WHERE ot_news.id=batch.id
 RETURNING ot_news.id::text,recipient,attempts,kind,ref,batch.endpoint,batch.keys`;
  await Promise.all(
    jobs.map(async (j) => {
      const visible = await db.$queryRaw<
        unknown[]
        >`SELECT 1 FROM ot_visible n JOIN ot_devices d ON n.recipient=d.recipient WHERE n.id=${j.id}::bigint AND d.endpoint=${j.endpoint} AND d.enabled AND d.drop_enabled AND n.seen IS NULL AND (n.kind<>'party_hour' OR EXISTS(SELECT 1 FROM party_reminders r WHERE r.account_id=n.recipient)) AND (n.kind NOT IN ('studio_half','studio_complete') OR EXISTS(SELECT 1 FROM orbits o WHERE o.id=split_part(n.ref,':',1) AND o.status='active'))  AND (n.kind<>'daily_game_ready' OR EXISTS(SELECT 1 FROM orbits o JOIN daily_game_sharing a ON a.orbit_id=o.id AND a.account_id=n.recipient AND a.enabled JOIN daily_game_sharing b ON b.orbit_id=o.id AND b.account_id=n.peer AND b.enabled AND b.game=a.game WHERE o.id=split_part(n.ref,':',1) AND o.status='active' AND a.game=split_part(n.ref,':',2)))  AND (n.kind NOT LIKE 'duo_%' OR EXISTS(SELECT 1 FROM duo_challenges d JOIN orbits o ON o.id=d.orbit_id WHERE d.orbit_id=split_part(n.ref,':',1) AND d.day::text=split_part(n.ref,':',2) AND d.round::text=split_part(n.ref,':',3) AND o.status='active' AND d.day>=floor((extract(epoch FROM clock_timestamp())-5400)/86400)::int-90 AND ((d.account_a=n.recipient AND d.account_b=n.peer) OR (d.account_b=n.recipient AND d.account_a=n.peer)) AND (n.kind<>'duo_rematch' OR (d.completed_at>now()-interval '48 hours' AND ((d.account_a=n.peer AND d.rematch_a IS NOT NULL AND d.rematch_b IS NULL) OR (d.account_b=n.peer AND d.rematch_b IS NOT NULL AND d.rematch_a IS NULL)))))) AND (n.kind NOT IN ('paper_invite','paper_result') OR EXISTS(SELECT 1 FROM paper_rooms p WHERE p.id=split_part(n.ref,':',1) AND p.revoked_at IS NULL AND p.expires_at>now() AND (p.orbit_id IS NULL OR EXISTS(SELECT 1 FROM orbits o WHERE o.id=p.orbit_id AND o.status='active')) AND (p.friend_orbit IS NULL OR EXISTS(SELECT 1 FROM orbits o WHERE o.id=p.friend_orbit AND o.status='active')))) AND (n.kind<>'friend_compare_ready' OR EXISTS(SELECT 1 FROM friend_comparisons f WHERE f.id=n.ref AND f.revoked_at IS NULL AND f.completed_at IS NOT NULL))`;
      let sent = false,
        retry = false;
      if (visible.length && pushHost(j.endpoint))
        try {
          await dispatch({ endpoint: j.endpoint, keys: j.keys }, j.id, j.kind==="party_hour" ? {partyHour:true,body:messages.party_hour[0]} : isPaperNews(j.kind) ? {paperRef:j.ref,body:messages[j.kind][0]} : isDuoNews(j.kind) ? {duoRef:j.ref,body:messages[j.kind][0]} : j.kind === "friend_compare_ready" ? { comparison:j.ref, body:messages.friend_compare_ready[0] } : j.kind === "daily_game_ready" ? { gameRef:j.ref, body:messages.daily_game_ready[0] } : undefined);
          sent = true;
        } catch (err) {
          if ([404, 410].includes((err as { statusCode: number }).statusCode))
            await db.$executeRaw`DELETE FROM ot_devices WHERE recipient=${j.recipient} AND endpoint=${j.endpoint}`;
          else retry = j.attempts < 5;
        }
      await db.$executeRaw`UPDATE ot_news SET due=CASE WHEN ${retry} THEN now()+${2 ** j.attempts}::int*interval '1 minute' END, delivered=CASE WHEN ${sent} THEN now() END WHERE id=${j.id}::bigint`;
    })
  );
}

/** One bounded, coalesced chat push per active conversation, independent of the Drop budget. */
export async function flushChatInbox(dispatch = send) {
  if (dispatch === send && !ready()) return;
  const jobs = await db.$queryRaw<
    (Device & { recipient: string; id: string; orbit: string; attempts: number })[]
  >`
    WITH batch AS (
      SELECT n.id,d.endpoint,d.keys,split_part(n.ref,':',1) AS orbit
      FROM ot_news n JOIN ot_devices d ON d.recipient=n.recipient AND d.enabled AND d.chat_enabled
      WHERE n.due<=now()-interval '2 seconds' AND n.created>now()-interval '24 hours' AND n.seen IS NULL AND n.attempts<5
      AND n.kind IN ('chat_message','chat_nudge','coincidence_waiting','chat_unlocked')
      AND NOT EXISTS(SELECT 1 FROM ot_news o WHERE o.recipient=n.recipient AND split_part(o.ref,':',1)=split_part(n.ref,':',1) AND o.id<n.id AND o.seen IS NULL AND o.attempts<5 AND o.due IS NOT NULL AND o.created>now()-interval '24 hours' AND o.kind IN ('chat_message','chat_nudge','coincidence_waiting','chat_unlocked'))
      AND NOT EXISTS(SELECT 1 FROM ot_news o WHERE o.recipient=n.recipient AND split_part(o.ref,':',1)=split_part(n.ref,':',1) AND o.delivered>now()-interval '20 seconds' AND o.kind IN ('chat_message','chat_nudge','coincidence_waiting','chat_unlocked'))
      ORDER BY n.id LIMIT 12 FOR UPDATE OF n SKIP LOCKED
    ) UPDATE ot_news SET due=now()+interval '2 minutes',attempts=attempts+1 FROM batch WHERE ot_news.id=batch.id
    RETURNING ot_news.id::text,recipient,attempts,batch.endpoint,batch.keys,batch.orbit`;
  await Promise.all(
    jobs.map(async (job) => {
      const [latest] = await db.$queryRaw<
        { id: string; kind: keyof typeof messages; total: number }[]
      >`
      SELECT n.id::text,n.kind,count(*) OVER()::int AS total FROM ot_visible n
      JOIN ot_devices d ON d.recipient=n.recipient AND d.enabled AND d.chat_enabled AND d.endpoint=${job.endpoint}
      JOIN orbits o ON o.id=${job.orbit} AND o.status='active'
      WHERE n.recipient=${job.recipient} AND split_part(n.ref,':',1)=${job.orbit} AND n.seen IS NULL AND n.due IS NOT NULL
      AND n.created>now()-interval '24 hours' AND n.kind IN ('chat_message','chat_nudge','coincidence_waiting','chat_unlocked')
      ORDER BY n.id DESC LIMIT 1`;
      if (!latest || !pushHost(job.endpoint)) {
        await db.$executeRaw`UPDATE ot_news SET due=null WHERE id=${job.id}::bigint`;
        return;
      }
      try {
        const body =
          latest.total > 1
            ? `${latest.total} new updates from your Twin.`
            : messages[latest.kind][0];
        await dispatch({ endpoint: job.endpoint, keys: job.keys }, latest.id, {
          orbit: job.orbit,
          body,
        });
        await db.$executeRaw`UPDATE ot_news SET due=null,delivered=now() WHERE recipient=${job.recipient} AND split_part(ref,':',1)=${job.orbit} AND id<=${latest.id}::bigint AND due IS NOT NULL AND kind IN ('chat_message','chat_nudge','coincidence_waiting','chat_unlocked')`;
      } catch (error) {
        if ([404, 410].includes((error as { statusCode?: number }).statusCode ?? 0)) {
          await db.$executeRaw`DELETE FROM ot_devices WHERE recipient=${job.recipient} AND endpoint=${job.endpoint}`;
          await db.$executeRaw`UPDATE ot_news SET due=null WHERE id=${job.id}::bigint`;
        } else {
          await db.$executeRaw`UPDATE ot_news SET due=CASE WHEN attempts<5 THEN now()+${2 ** job.attempts}::int*interval '1 minute' END WHERE id=${job.id}::bigint`;
        }
      }
    })
  );
}

let chatWake: ReturnType<typeof setTimeout> | undefined;
export function wakeChatPush() {
  if (chatWake || !ready() || process.env.NODE_ENV === "test") return;
  chatWake = setTimeout(() => {
    chatWake = undefined;
    void flushChatInbox().catch(() => undefined);
  }, 2200);
  chatWake.unref();
}
