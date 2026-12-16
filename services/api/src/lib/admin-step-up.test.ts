import { describe, expect, it } from "vitest";
import { consumeStepUpToken, mintStepUpToken, validateTypedConfigValue } from "./admin-step-up.js";

describe("admin-step-up and typed config validation", () => {
  it("mints a 120s single-use token bound to actor and action", () => {
    const t0 = 1_700_000_000_000;
    const minted = mintStepUpToken({
      actor: "owner@oddly.app",
      action: "incident.toggle",
      reason: "Enabling incident mode for DB failover",
      nowMs: t0,
    });
    expect(minted.ok).toBe(true);
    if (!minted.ok) return;

    // Mismatched action fails without consuming or with mismatch
    const wrongAction = consumeStepUpToken({
      token: minted.token,
      actor: "owner@oddly.app",
      action: "feature.flag",
      nowMs: t0 + 1_000,
    });
    expect(wrongAction.ok).toBe(false);

    // Valid consumption succeeds once
    const ok = consumeStepUpToken({
      token: minted.token,
      actor: "owner@oddly.app",
      action: "incident.toggle",
      nowMs: t0 + 10_000,
    });
    expect(ok.ok).toBe(true);

    // Reuse is rejected
    const reused = consumeStepUpToken({
      token: minted.token,
      actor: "owner@oddly.app",
      action: "incident.toggle",
      nowMs: t0 + 11_000,
    });
    expect(reused.ok).toBe(false);
    if (!reused.ok) expect(reused.code).toBe("STEP_UP_REUSED");
  });

  it("rejects expired step-up tokens after 120s", () => {
    const t0 = 1_700_000_000_000;
    const minted = mintStepUpToken({
      actor: "owner@oddly.app",
      action: "degradation.override",
      reason: "Testing expiry window on step-up",
      nowMs: t0,
    });
    expect(minted.ok).toBe(true);
    if (!minted.ok) return;

    const expired = consumeStepUpToken({
      token: minted.token,
      actor: "owner@oddly.app",
      action: "degradation.override",
      nowMs: t0 + 120_001,
    });
    expect(expired.ok).toBe(false);
    if (!expired.ok) expect(expired.code).toBe("STEP_UP_EXPIRED");
  });

  it("rejects string 'true' for boolean feature flags", () => {
    const strTrue = validateTypedConfigValue("feature.meme_lab", "true", false);
    expect(strTrue.ok).toBe(false);

    const realBool = validateTypedConfigValue("feature.meme_lab", true, false);
    expect(realBool.ok).toBe(true);

    const strNum = validateTypedConfigValue("privacy.k_anonymity_min_size", "20", 20);
    expect(strNum.ok).toBe(false);
  });
});

