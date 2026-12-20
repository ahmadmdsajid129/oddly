import { randomUUID } from "node:crypto";
import type { ServerResponse } from "node:http";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { getAuthAccount, signChatStreamToken, verifyChatStreamToken } from "../auth/tokens.js";
import { prisma } from "../db/client.js";
import { redis } from "../lib/redis.js";

export type ChatEvent = {
  orbitId: string | null;
  kind: "message" | "change" | "challenge" | "qa" | "friend" | "game" | "duo";
  roomId?: string;
  comparisonId?: string;
};
type Delivery = { account: string; event: ChatEvent };
type Connection = { response: ServerResponse; started: number };
const channel = "oddly:chat:live:v1";
const node = randomUUID();
const streams = new Map<string, Set<Connection>>();
let count = 0;
let subscriber: ReturnType<typeof redis.duplicate> | undefined;
let subscriptionReady: Promise<unknown> | undefined;
let heartbeat: ReturnType<typeof setInterval> | undefined;

function remove(account: string, client: Connection) {
  const pool = streams.get(account);
  if (pool?.delete(client)) count--;
  if (!pool?.size) streams.delete(account);
}

function send(account: string, client: Connection, data: string) {
  if (client.response.destroyed || !client.response.write(data)) {
    remove(account, client);
    client.response.destroy();
  }
}

function deliver(deliveries: Delivery[]) {
  for (const { account, event } of deliveries) {
    const pool = streams.get(account);
    if (!pool) continue;
    const frame = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of pool) send(account, client, frame);
  }
}

export function publishChatEvents(deliveries: Delivery[]) {
  if (!deliveries.length) return;
  deliver(deliveries);
  // Invalidation only: persisted messages are always fetched through the authorized conversation route.
  if (redis.status === "ready")
    void redis.publish(channel, JSON.stringify({ node, deliveries })).catch(() => undefined);
}

function signalAll(kind: "connected" | "degraded") {
  for (const [account, pool] of streams)
    for (const client of pool) send(account, client, `data: ${JSON.stringify({ kind })}\n\n`);
}

function start() {
  if (!subscriber) {
    if (redis.status === "wait") void redis.connect().catch(() => undefined);
    subscriber = redis.duplicate({ lazyConnect: true, maxRetriesPerRequest: 1 });
    subscriber.on("error", () => {});
    subscriber.on("close", () => signalAll("degraded"));
    subscriber.on("ready", () => signalAll("connected"));
    subscriber.on("message", (_channel, payload) => {
      try {
        const data = JSON.parse(payload);
        if (data.node !== node && Array.isArray(data.deliveries)) deliver(data.deliveries);
      } catch {
        /* A malformed invalidation is harmless. */
      }
    });
    subscriptionReady = subscriber.subscribe(channel).catch(() => undefined);
  }
  if (!heartbeat) {
    const timer = setInterval(() => {
      for (const [account, pool] of streams)
        for (const client of pool) {
          if (Date.now() - client.started > 10 * 60_000) client.response.end();
          else send(account, client, ": heartbeat\n\n");
        }
    }, 20_000);
    timer.unref();
    heartbeat = timer;
  }
  return subscriptionReady;
}

export const chatLiveRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get("/v1/chat/live-token", async (req, reply) => {
    reply.header("Cache-Control", "private, no-store");
    const auth = await getAuthAccount(req);
    if (!auth || (process.env.NODE_ENV === "production" && !process.env.JWT_ACCESS_SECRET))
      return reply.code(401).send();
    const account = await prisma.account.findUnique({
      where: { id: auth.accountId },
      select: { deleted_at: true },
    });
    if (!account || account.deleted_at) return reply.code(401).send();
    const base =
      process.env.RENDER_EXTERNAL_URL ||
      (process.env.RENDER_SERVICE_ID ? "https://oddly-api.onrender.com" : "");
    return {
      token: await signChatStreamToken(auth.accountId),
      url: base.replace(/\/$/, "") + "/v1/chat/live",
    };
  });
  app.get("/v1/chat/live", async (req, reply) => {
    const header = req.headers.authorization;
    const account = header?.startsWith("Bearer ")
      ? await verifyChatStreamToken(header.slice(7))
      : null;
    if (!account || (process.env.NODE_ENV === "production" && !process.env.JWT_ACCESS_SECRET))
      return reply.code(401).send();
    let pool = streams.get(account);
    if ((pool?.size ?? 0) >= 4 || count >= 5000) return reply.code(503).send();
    await start();
    pool = streams.get(account);
    if ((pool?.size ?? 0) >= 4 || count >= 5000) return reply.code(503).send();
    if (!pool) {
      pool = new Set();
      streams.set(account, pool);
    }
    const response = reply.raw;
    const client = { response, started: Date.now() };
    pool.add(client);
    count++;
    response.on("close", () => remove(account, client));
    response.on("error", () => remove(account, client));
    const headers = reply.getHeaders();
    reply.hijack();
    for (const [name, value] of Object.entries(headers)) {
      if (typeof value === "string" || typeof value === "number" || Array.isArray(value))
        response.setHeader(name, value);
    }
    response.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "private, no-cache, no-transform",
      "X-Accel-Buffering": "no",
    });
    send(
      account,
      client,
      `data: ${JSON.stringify({ kind: subscriber?.status === "ready" ? "connected" : "degraded" })}\n\n`
    );
  });
  app.addHook("preClose", async () => {
    for (const pool of streams.values()) for (const client of pool) client.response.destroy();
    streams.clear();
    count = 0;
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = undefined;
    subscriber?.disconnect();
    subscriber = undefined;
    subscriptionReady = undefined;
  });
};
