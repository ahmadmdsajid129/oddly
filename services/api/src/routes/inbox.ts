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
};
type News = {
  id: string;
  kind: keyof typeof messages;
  seen: Date | null;
  created: Date;
  ref: string;
};
function present(n: News) {
  const [body, url] = messages[n.kind]!;
  return {
    id: n.id,
    body,
    url:
      n.kind === "orbit"
        ? "/orbit/" + n.ref
        : n.kind === "chat_message" || n.kind === "chat_nudge" || n.kind === "coincidence_waiting" || n.kind === "chat_unlocked"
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
  z.object({ action: z.literal("off") }),
  z.object({
    action: z.literal("enable"),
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
        if (c.action === "off") await db.$executeRaw`DELETE FROM ot_devices WHERE recipient=${me}`;
        if (c.action === "enable") {
          if (!ready()) return reply.code(503).send();
          await db.$transaction(async (tx) => {
            await tx.$executeRaw`DELETE FROM ot_devices WHERE recipient=${me}`;
            await tx.$executeRaw`INSERT INTO ot_devices(endpoint,recipient,keys) VALUES (${c.endpoint},${me},${JSON.stringify(c.keys)}::jsonb) ON CONFLICT(endpoint) DO UPDATE SET recipient=excluded.recipient,keys=excluded.keys,enabled=true`;
          });
        }
      }
      const items = await db.$queryRaw<
        News[]
      >`SELECT n.id::text,n.kind,n.created,n.seen,n.ref FROM ot_visible n WHERE n.recipient=${me} AND (n.kind NOT IN ('studio_half','studio_complete','chat_message','chat_nudge','coincidence_waiting','chat_unlocked') OR EXISTS(SELECT 1 FROM orbits o WHERE o.id=split_part(n.ref,':',1) AND o.status='active')) ORDER BY n.created DESC,n.id DESC LIMIT 40`;
      const devices =
        (await db.$queryRaw`SELECT 1 FROM ot_devices WHERE recipient=${me} AND enabled`) as unknown[];
      return {
        items: items.map(present),
        enabled: devices.length > 0,
        key: ready() ? process.env.VAPID_PUBLIC_KEY : null,
      };
    },
  });
};
export type Device = { endpoint: string; keys: { auth: string; p256dh: string } };
export async function send(subscription: Device, id: string, qa?: { room: string; body: string }) {
  const { webpush } = require("@oddly/worker/src/push/vapid.ts");
  await webpush.sendNotification(
    subscription,
    JSON.stringify({
      title: "OmeTwin",
      body: qa?.body ?? "A new note is waiting in your inbox.",
      tag: "ot-" + id,
      url: qa ? "/qa/" + qa.room : "/?inbox=1",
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
  const jobs = await db.$queryRaw<(Device & { recipient: string; id: string; attempts: number })[]>`
 WITH batch AS (
 SELECT n.id,d.endpoint,d.keys FROM ot_news n JOIN ot_devices d ON d.recipient=n.recipient AND d.enabled
 WHERE n.due<=now() AND n.created>now()-interval '24 hours' AND n.seen IS NULL AND n.attempts<5
 AND NOT EXISTS(SELECT 1 FROM ot_news o WHERE o.recipient=n.recipient AND o.id<n.id AND o.attempts<5 AND o.due IS NOT NULL AND o.created>now()-interval '24 hours')
 AND (SELECT count(*) FROM ot_news x WHERE x.recipient=n.recipient AND x.delivered>now()-interval '24 hours')<2
 ORDER BY n.id LIMIT 12 FOR UPDATE OF n SKIP LOCKED)
 UPDATE ot_news SET due=now()+interval '2 minutes',attempts=attempts+1 FROM batch WHERE ot_news.id=batch.id
 RETURNING ot_news.id::text,recipient,attempts,batch.endpoint,batch.keys`;
  await Promise.all(
    jobs.map(async (j) => {
      const visible = await db.$queryRaw<
        unknown[]
      >`SELECT 1 FROM ot_visible n JOIN ot_devices d ON n.recipient=d.recipient WHERE n.id=${j.id}::bigint AND d.endpoint=${j.endpoint} AND d.enabled AND n.seen IS NULL AND (n.kind NOT IN ('studio_half','studio_complete','chat_message','chat_nudge','coincidence_waiting','chat_unlocked') OR EXISTS(SELECT 1 FROM orbits o WHERE o.id=split_part(n.ref,':',1) AND o.status='active'))`;
      let sent = false,
        retry = false;
      if (visible.length && pushHost(j.endpoint))
        try {
          await dispatch({ endpoint: j.endpoint, keys: j.keys }, j.id);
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
