import { describe, it, expect } from "vitest";
import { canTransitionDpdpState, transitionDpdpState } from "./dpdp-state";

describe("Stage A5 DPDP state machine", () => {
  it("allows valid sequential transitions and rejects invalid jumps", () => {
    expect(canTransitionDpdpState("received", "verified")).toBe(true);
    expect(transitionDpdpState("verified", "processing")).toBe("processing");
    expect(transitionDpdpState("processing", "completed")).toBe("completed");

    expect(() => transitionDpdpState("received", "completed")).toThrow();
    expect(() => transitionDpdpState("completed", "processing")).toThrow();
  });
});

