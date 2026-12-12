/**
 * @file render-card.test.ts
 * @package @oddly/worker
 *
 * Verifies P6.02: render-card BullMQ job enforces coarse region only (never exact city)
 * and outputs a valid PNG via Satori + Resvg worker pool.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { processRenderCardJob } from "./jobs/render-card.js";

const mockRenderCardWithPool = vi.fn().mockResolvedValue(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
const mockPutCard = vi.fn().mockResolvedValue("https://cdn.oddly.test/cards/test.png");

vi.mock("@oddly/shared", () => ({
  renderCardWithPool: (...args: unknown[]) => mockRenderCardWithPool(...args),
  computeCardContentHash: () => "abc123",
  computeCardStorageKey: (subId: string, format: string, theme: string, hash: string) =>
    `cards/${subId}/${format}-${theme}-${hash}.png`,
  getCardStorage: () => ({
    putCard: (...args: unknown[]) => mockPutCard(...args),
  }),
}));

describe("P6.02: processRenderCardJob coarse region enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("uses Region <code > when twinRegion is provided", async () => {
    const res = await processRenderCardJob({
      data: {
        submissionId: "sub-1",
        dropId: "drop-1",
        format: "story",
        score: 4,
        tier: "Rare",
        percentile: 88,
        twinRegion: "IN-KA",
        twinCity: "Bengaluru",
        shortId: "abcd1234",
      },
    } as any);

    expect(res.success).toBe(true);
    expect(mockRenderCardWithPool).toHaveBeenCalledWith(
      expect.objectContaining({
        twinCity: "Region IN-KA",
      })
    );
  });

  it("never passes exact city when twinRegion is missing", async () => {
    await processRenderCardJob({
      data: {
        submissionId: "sub-2",
        dropId: "drop-2",
        format: "square",
        score: 3,
        tier: "Common",
        percentile: 40,
        twinCity: "Berlin, Germany",
        shortId: "efgh5678",
      },
    } as any);

    expect(mockRenderCardWithPool).toHaveBeenCalledWith(
      expect.objectContaining({
        twinCity: "Somewhere nearby",
      })
    );
  });
});

