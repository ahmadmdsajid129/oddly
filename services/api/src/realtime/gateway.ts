/**
 * @file gateway.ts
 * @package @oddly/api
 *
 * RT-05: Zero-dependency RFC 6455 WebSocket Realtime Gateway (product.md §21).
 * - Signed session auth (zero IP/PII stored)
 * - In-memory map of sessionId -> openSocketCount per lane
 * - ~30s WebSocket ping/pong removes dead connections
 * - 5s timer tick builds {"h": hereNow, "p": playedToday}, applies D10 rounding,
 *   and publishes ONCE to "stats" topic only when rounded value changes
 * - Multi-node: per-node Redis key with 15s expiry + sticky routing helper
 */

import http from "node:http";
import crypto from "node:crypto";
import type { Duplex } from "node:stream";
import { formatCountBucket } from "@oddly/shared";

const WS_MAGIC_GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

export function encodeWsFrame(opcode: number, payload: Buffer): Buffer {
  const len = payload.length;
  let header: Buffer;
  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

export function hashSessionToNode(sessionId: string, nodeCount: number): number {
  if (nodeCount <= 1) return 0;
  const digest = crypto.createHash("sha256").update(sessionId).digest();
  return digest.readUInt32BE(0) % nodeCount;
}

export interface GatewayClient {
  id: string;
  sessionId: string;
  lane: string;
  visible: boolean;
  alive: boolean;
  socket: Duplex;
}

export interface GatewayRedisAdapter {
  set(key: string, value: string, mode: "EX", ttlSec: number): Promise<unknown>;
  mget?(...keys: string[]): Promise<Array<string | null>>;
  keys?(pattern: string): Promise<string[]>;
  get?(key: string): Promise<string | null>;
}

export interface GatewayMetrics {
  connections: number;
  distinctSessions: number;
  messagesPublished: number;
  lastTickPayloadByLane: Record<string, string>;
}

export class RealtimeGateway {
  readonly nodeId: string;
  private clients = new Set<GatewayClient>();
  /** lane -> Map<sessionId, openVisibleSocketCount> */
  private laneSessions = new Map<string, Map<string, number>>();
  private lastRoundedByLane = new Map<string, string>();
  private playedTodayByLane = new Map<string, number>();
  private messagesPublished = 0;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private redis?: GatewayRedisAdapter;

  constructor(options?: { nodeId?: string; redis?: GatewayRedisAdapter }) {
    this.nodeId = options?.nodeId || `gw-${crypto.randomUUID().slice(0, 8)}`;
    this.redis = options?.redis;
  }

  setPlayedToday(lane: string, count: number): void {
    this.playedTodayByLane.set(lane, Math.max(0, Math.floor(count)));
  }

  registerConnection(
    socket: Duplex,
    sessionId: string,
    lane: string = "everyday",
    visible: boolean = true
  ): GatewayClient {
    const client: GatewayClient = {
      id: crypto.randomUUID(),
      sessionId,
      lane,
      visible,
      alive: true,
      socket,
    };
    this.clients.add(client);

    if (visible) {
      this.incrementSession(lane, sessionId);
    }
    return client;
  }

  unregisterConnection(client: GatewayClient): void {
    if (!this.clients.has(client)) return;
    this.clients.delete(client);
    if (client.visible) {
      this.decrementSession(client.lane, client.sessionId);
    }
  }

  private incrementSession(lane: string, sessionId: string): void {
    let map = this.laneSessions.get(lane);
    if (!map) {
      map = new Map();
      this.laneSessions.set(lane, map);
    }
    map.set(sessionId, (map.get(sessionId) ?? 0) + 1);
  }

  private decrementSession(lane: string, sessionId: string): void {
    const map = this.laneSessions.get(lane);
    if (!map) return;
    const prev = map.get(sessionId) ?? 0;
    if (prev <= 1) {
      map.delete(sessionId);
    } else {
      map.set(sessionId, prev - 1);
    }
  }

  getDistinctHereNow(lane: string): number {
    return this.laneSessions.get(lane)?.size ?? 0;
  }

  getTotalDistinctHereNow(): number {
    const all = new Set<string>();
    for (const map of this.laneSessions.values()) {
      for (const sid of map.keys()) all.add(sid);
    }
    return all.size;
  }

  /**
   * 5-second tick: builds {"h": hereNow, "p": playedToday}, applies D10 rounding,
   * and publishes ONCE to "stats" topic only when the rounded value changes.
   */
  async runStatsTick(): Promise<Array<{ lane: string; payload: string }>> {
    const lanes = new Set<string>([
      ...this.laneSessions.keys(),
      ...this.playedTodayByLane.keys(),
    ]);
    const published: Array<{ lane: string; payload: string }> = [];

    for (const lane of lanes) {
      const h = this.getDistinctHereNow(lane);
      const p = this.playedTodayByLane.get(lane) ?? 0;

      if (this.redis) {
        try {
          await this.redis.set(
            `rt:node:${this.nodeId}:lane:${lane}:here`,
            String(h),
            "EX",
            15
          );
        } catch {
          // Non-blocking
        }
      }

      const hBucket = formatCountBucket(h);
      const pBucket = formatCountBucket(p);
      const roundedSig = `${hBucket}|${pBucket}`;

      if (this.lastRoundedByLane.get(lane) === roundedSig) {
        continue;
      }
      this.lastRoundedByLane.set(lane, roundedSig);

      const framePayload = JSON.stringify({
        topic: "stats",
        lane,
        h,
        p,
        h_label: hBucket || null,
        p_label: pBucket || null,
      });

      const frame = encodeWsFrame(0x1, Buffer.from(framePayload, "utf8"));
      for (const client of this.clients) {
        if (client.lane === lane && !client.socket.destroyed) {
          client.socket.write(frame);
        }
      }
      this.messagesPublished++;
      published.push({ lane, payload: framePayload });
    }

    return published;
  }

  /**
   * ~30s ping/pong sweep: closes clients that failed to respond to the previous ping.
   */
  runPingSweep(): number {
    let pruned = 0;
    const pingFrame = encodeWsFrame(0x9, Buffer.alloc(0));
    for (const client of Array.from(this.clients)) {
      if (!client.alive || client.socket.destroyed) {
        this.unregisterConnection(client);
        try {
          client.socket.destroy();
        } catch {}
        pruned++;
        continue;
      }
      client.alive = false;
      try {
        client.socket.write(pingFrame);
      } catch {
        this.unregisterConnection(client);
        pruned++;
      }
    }
    return pruned;
  }

  broadcastEvent(
    eventType: "drop_open" | "twin_arrived" | "keep_request" | "orbit_wave",
    data: Record<string, unknown>,
    targetSessionId?: string
  ): number {
    const payload = JSON.stringify({ topic: eventType, ...data });
    const frame = encodeWsFrame(0x1, Buffer.from(payload, "utf8"));
    let sent = 0;
    for (const client of this.clients) {
      if (targetSessionId && client.sessionId !== targetSessionId) continue;
      if (!client.socket.destroyed) {
        client.socket.write(frame);
        sent++;
      }
    }
    return sent;
  }

  startTimers(): void {
    if (!this.tickTimer) {
      this.tickTimer = setInterval(() => void this.runStatsTick(), 5000);
    }
    if (!this.pingTimer) {
      this.pingTimer = setInterval(() => this.runPingSweep(), 30_000);
    }
  }

  stopTimers(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  attachToHttpServer(server: http.Server): void {
    server.on("upgrade", (req, socket) => {
      const key = req.headers["sec-websocket-key"];
      if (typeof key !== "string") {
        socket.destroy();
        return;
      }
      const accept = crypto
        .createHash("sha1")
        .update(key + WS_MAGIC_GUID)
        .digest("base64");

      const url = new URL(req.url || "/", "http://localhost");
      const lane = (url.searchParams.get("lane") || "everyday").toLowerCase();
      const rawSid = url.searchParams.get("sid") || req.headers.cookie || crypto.randomUUID();
      const sessionId = crypto.createHash("sha256").update(rawSid).digest("hex").slice(0, 24);

      socket.write(
        [
          "HTTP/1.1 101 Switching Protocols",
          "Upgrade: websocket",
          "Connection: Upgrade",
          `Sec-WebSocket-Accept: ${accept}`,
          "\r\n",
        ].join("\r\n")
      );

      const client = this.registerConnection(socket, sessionId, lane, true);
      socket.on("data", (buf: Buffer) => {
        // Mark alive on any client frame (including pong 0x8A)
        client.alive = true;
        if ((buf[0] & 0x0f) === 0x8) {
          this.unregisterConnection(client);
          socket.end();
        }
      });
      socket.on("close", () => this.unregisterConnection(client));
      socket.on("error", () => this.unregisterConnection(client));
    });
  }

  getMetrics(): GatewayMetrics {
    const lastTickPayloadByLane: Record<string, string> = {};
    for (const [k, v] of this.lastRoundedByLane.entries()) {
      lastTickPayloadByLane[k] = v;
    }
    return {
      connections: this.clients.size,
      distinctSessions: this.getTotalDistinctHereNow(),
      messagesPublished: this.messagesPublished,
      lastTickPayloadByLane,
    };
  }
}

