import { describe, expect, it } from "vitest";
import { coincidenceChoice, coincidenceSyncRound, finalCoincidence } from "./final-coincidence.js";

describe("Final Coincidence", () => {
  it("seals both choices until both players respond, without leaking the partner's answer", () => {
    const pending = finalCoincidence("orbit-a", undefined, coincidenceChoice(1, 0));
    expect(pending).toMatchObject({ complete: false, peerSubmitted: true, mine: null, theirs: null, hits: null });
    expect(coincidenceSyncRound(undefined, 2)).toBeNull();
  });
  it.each([0, 1, 2])("completes when %i predictions are correct", (hits) => {
    const own = coincidenceChoice(0, hits === 2 ? 0 : 1);
    const peer = coincidenceChoice(0, hits === 0 ? 1 : 0);
    const first = finalCoincidence("orbit-a", own, peer);
    const second = finalCoincidence("orbit-a", peer, own);
    expect(first).toMatchObject({ complete: true, hits });
    expect(second).toMatchObject({ complete: true, hits, question: first.question });
    expect(second.mine).toEqual(first.theirs);
    expect(coincidenceSyncRound(own, peer)).toEqual({ hit: hits === 2, baseline_p: 0.5 });
  });
});
