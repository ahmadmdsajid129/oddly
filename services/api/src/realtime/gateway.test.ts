import { describe, it, expect, vi } from "vitest";
import { PassThrough } from "node:stream";
import { RealtimeGateway, hashSessionToNode } from "./gateway.js";

describe("RT-05 RealtimeGateway", () => {
  it("counts distinct sessions across multiple tabs and publishes stats only when rounded value changes", async () => {
    const redisSet = vi.fn(async () => "OK");
    const gw = new RealtimeGateway({ nodeId: "node-a", redis: { set: redisSet } });

    const s1 = new PassThrough();
    const s2 = new PassThrough();
    const s3 = new PassThrough();

    // Two sockets for the same session -> counts as 1 distinct session
    gw.registerConnection(s1, "sess-1", "everyday", true);
    gw.registerConnection(s2, "sess-1", "everyday", true);
    gw.registerConnection(s3, "sess-2", "everyday", true);

    expect(gw.getDistinctHereNow("everyday")).toBe(2);
    gw.setPlayedToday("everyday", 245);

    const first = await gw.runStatsTick();
    expect(first).toHaveLength(1);
    expect(first[0].payload).toContain('"h":2');
    expect(first[0].payload).toContain('"p":245');
    expect(redisSet).toHaveBeenCalledWith(
      "rt:node:node-a:lane:everyday:here",
      "2",
      "EX",
      15
    );

    // Second tick with unchanged rounded values publishes 0 messages
    const second = await gw.runStatsTick();
    expect(second).toHaveLength(0);
  });

  it("prunes dead connections on ping sweep and supports deterministic sticky routing", () => {
    const gw = new RealtimeGateway({ nodeId: "node-b" });
    const sock = new PassThrough();
    gw.registerConnection(sock, "sess-x", "memes", true);
    expect(gw.getDistinctHereNow("memes")).toBe(1);

    // First sweep sends ping (marks alive = false)
    expect(gw.runPingSweep()).toBe(0);
    // Second sweep with no pong prunes the dead socket
    expect(gw.runPingSweep()).toBe(1);
    expect(gw.getDistinctHereNow("memes")).toBe(0);

    // Sticky routing is deterministic
    expect(hashSessionToNode("sess-abc", 4)).toBe(hashSessionToNode("sess-abc", 4));
  });
});

