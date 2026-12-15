import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  HAPTICS_PREF_KEY,
  SOUND_PREF_KEY,
  isHapticsEnabled,
  isSoundEnabled,
  playFeedbackTone,
  triggerHaptic,
} from "./sound-haptics";

describe("EF-10 sound & haptics toggles", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
      },
    });
  });

  it("silences sound and haptics when user toggles are false", () => {
    expect(isSoundEnabled()).toBe(true);
    expect(isHapticsEnabled()).toBe(true);

    window.localStorage.setItem(SOUND_PREF_KEY, "false");
    window.localStorage.setItem(HAPTICS_PREF_KEY, "false");

    expect(isSoundEnabled()).toBe(false);
    expect(isHapticsEnabled()).toBe(false);
    expect(playFeedbackTone("lock")).toBe(false);
    expect(triggerHaptic(15)).toBe(false);
  });
});

