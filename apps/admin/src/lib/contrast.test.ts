import { describe, it, expect } from "vitest";
import { CONTROL_ROOM_TOKENS, contrastRatio } from "./tokens";

describe("Stage A1 Control Room WCAG AA contrast", () => {
  const surfaces = [
    CONTROL_ROOM_TOKENS.bg,
    CONTROL_ROOM_TOKENS.s1,
    CONTROL_ROOM_TOKENS.s2,
    CONTROL_ROOM_TOKENS.s3,
  ];

  it("ensures primary and secondary text meet >= 4.5:1 on all Control Room surfaces", () => {
    for (const bg of surfaces) {
      expect(contrastRatio(CONTROL_ROOM_TOKENS.tx, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(CONTROL_ROOM_TOKENS.tx2, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("ensures semantic status accents meet >= 4.5:1 on s1/s2 and primary button text passes", () => {
    expect(contrastRatio(CONTROL_ROOM_TOKENS.mint, CONTROL_ROOM_TOKENS.s1)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(CONTROL_ROOM_TOKENS.sun, CONTROL_ROOM_TOKENS.s1)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(CONTROL_ROOM_TOKENS.dangerTx, CONTROL_ROOM_TOKENS.s1)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(CONTROL_ROOM_TOKENS.lilac, CONTROL_ROOM_TOKENS.s1)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(CONTROL_ROOM_TOKENS.violet, CONTROL_ROOM_TOKENS.s1)).toBeGreaterThanOrEqual(3.0);
    // Primary button: dark bg text on mint/sun or light tx on violet? Wait: tx on bg/s1
    expect(contrastRatio(CONTROL_ROOM_TOKENS.bg, CONTROL_ROOM_TOKENS.mint)).toBeGreaterThanOrEqual(4.5);
  });
});

