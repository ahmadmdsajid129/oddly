/**
 * @file sound-haptics.ts
 * @package @oddly/web
 *
 * EF-10: Lightweight synthesized sound & haptic feedback for lock-in and reveal.
 * Zero external audio assets; respects user mute/haptics toggles.
 */

export const SOUND_PREF_KEY = "oddly_sound_enabled";
export const HAPTICS_PREF_KEY = "oddly_haptics_enabled";

export function isSoundEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage?.getItem(SOUND_PREF_KEY) !== "false";
}

export function isHapticsEnabled(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage?.getItem(HAPTICS_PREF_KEY) !== "false";
}

export function triggerHaptic(pattern: number | number[] = 14): boolean {
  if (!isHapticsEnabled()) return false;
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    return navigator.vibrate(pattern);
  }
  return false;
}

export function playFeedbackTone(kind: "lock" | "reveal"): boolean {
  if (!isSoundEnabled()) return false;
  if (typeof window === "undefined") return false;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;

  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = kind === "lock" ? 520 : 680;
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (kind === "lock" ? 0.08 : 0.22));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (kind === "lock" ? 0.09 : 0.23));
    return true;
  } catch {
    return false;
  }
}

