/**
 * @file index.ts
 * @package @oddly/api
 *
 * Boot script for Oddly API service with graceful shutdown (R1.3).
 */

import { rollupDueContentEngagement, runContentIntelligence } from "@oddly/shared";
import { buildServer } from "./server.js";
import { prisma } from "./db/client.js";
import { redis } from "./lib/redis.js";

export * from "./server.js";
export * from "./db/index.js";

const SHUTDOWN_GRACE_MS = Number(process.env.SHUTDOWN_GRACE_MS) || 15000;
let isShuttingDown = false;
let serverInstance: Awaited<ReturnType<typeof buildServer>> | null = null;

export async function shutdownApi(signal = "SIGTERM"): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`[Oddly API] Received ${signal}. Draining connections and shutting down gracefully (grace: ${SHUTDOWN_GRACE_MS}ms)...`);

  const forceExitTimer = setTimeout(() => {
    console.warn("[Oddly API] Shutdown grace period exceeded. Forcing exit.");
    process.exit(1);
  }, SHUTDOWN_GRACE_MS);

  try {
    if (serverInstance) {
      await serverInstance.close();
      console.log("[Oddly API] HTTP server closed cleanly.");
    }
    if (redis.status === "ready") {
      await redis.quit();
      console.log("[Oddly API] Redis connection closed.");
    }
    await prisma.$disconnect();
    console.log("[Oddly API] Database connections disconnected.");

    clearTimeout(forceExitTimer);
    console.log("[Oddly API] Graceful shutdown complete. Exiting cleanly.");
    if (process.env.NODE_ENV !== "test") {
      process.exit(0);
    }
  } catch (err) {
    console.error("[Oddly API] Error during graceful shutdown:", err);
    clearTimeout(forceExitTimer);
    if (process.env.NODE_ENV !== "test") {
      process.exit(1);
    }
  }
}

process.on("SIGTERM", () => shutdownApi("SIGTERM"));
process.on("SIGINT", () => shutdownApi("SIGINT"));

const start = async () => {
  if (process.env.RENDER_SERVICE_ID === "srv-dcfokd0473hc73dauo7g") {
    const { migratePairing } = await import("./db/pairing-migration.js");
    console.log("[Oddly] Pairing, Orbit and content migrations 024-057", await migratePairing(prisma, "oddly_db"));
    const { publishWorkshopCollection } = await import("./db/workshop-collection.js");
    try {
      await publishWorkshopCollection(prisma);
    } catch (error) {
      console.error("[Oddly] Workshop collection release failed", error);
    }
    try {
      const { configurePush } = await import("./notifications/vapid.js");
      await configurePush(prisma);
    } catch {
      delete process.env.VAPID_PRIVATE_KEY;
      console.error("Push identity unavailable. Check key configuration before rotating secrets.");
    }
    const { openScheduled, runCycle } = await import("./db/render-cycle.js");
    await openScheduled();
    const tick = async () => {
      try {
        await runCycle();
      } catch (error) {
        console.error("[Oddly] Drop cycle will retry", error);
      }
      if (!isShuttingDown) setTimeout(tick, 60000).unref();
    };
    void tick();
    const {flushInbox,flushChatInbox}=await import("./routes/inbox.js");
    const {runPartyHour}=await import("./services/party-hour.js");
    const deliver=async()=>{
      try {await runPartyHour(prisma)} catch{console.error("Party Hour scheduling will retry")}
      try {await flushInbox()} catch{console.error("Inbox delivery will retry")}
      if(!isShuttingDown)setTimeout(deliver,30000).unref()
    }
    void deliver();
    const deliverChats = async () => {
      try { await flushChatInbox(); } catch { console.error("Chat notification delivery will retry"); }
      if (!isShuttingDown) setTimeout(deliverChats, 15000).unref();
    };
    void deliverChats();
    const pruneConversation = async () => {
      try {
        await prisma.$executeRaw`DELETE FROM orbit_stickers WHERE message_kind='text' AND created_at < now()-interval '30 days'`;
        await prisma.$executeRaw`DELETE FROM orbit_chat_reports WHERE created_at < now()-interval '90 days'`;
        await prisma.$executeRaw`UPDATE account_chat_violations SET evidence=NULL WHERE created_at<now()-interval '90 days' AND evidence IS NOT NULL`;
        await prisma.$executeRaw`DELETE FROM party_rooms WHERE expires_at<now()`;
      } catch { console.error("Conversation retention will retry"); }
      if (!isShuttingDown) setTimeout(pruneConversation, 24 * 60 * 60 * 1000).unref();
    };
    void pruneConversation();
    const { settleGameSeasons } = await import("./services/game-seasons.js");
    const rollup = async () => {
      try { await rollupDueContentEngagement(prisma); } catch { console.error("Content engagement rollup will retry"); }
      try { await settleGameSeasons(prisma); } catch { console.error("Game season settlement will retry"); }
      try { await runContentIntelligence(prisma); } catch (err) { console.error("Content Radar job will retry", err instanceof Error ? err.message : "unknown error"); }
      if (!isShuttingDown) setTimeout(rollup, 15 * 60_000).unref();
    };
    void rollup();
  }
  const server = await buildServer({
    isShuttingDown: () => isShuttingDown,
  });
  serverInstance = server;
  const port = Number(process.env.PORT) || 4000;
  const host = process.env.HOST || "0.0.0.0";

  try {
    await server.listen({ port, host });
    server.log.info(`Oddly API service running at http://${host}:${port}`);
    server.log.info(`Interactive API docs available at http://${host}:${port}/docs`);
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }
};

if (process.env.NODE_ENV !== "test") {
  start();
}
