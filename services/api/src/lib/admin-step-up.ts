import { randomBytes } from "node:crypto";

export interface StepUpEntry {
  actor: string;
  action: string;
  reason: string;
  expiresAt: number;
  used: boolean;
}

const STEP_UP_TTL_MS = 120_000;
const stepUpStore = new Map<string, StepUpEntry>();

export function mintStepUpToken(params: {
  actor: string;
  action: string;
  reason: string;
  nowMs?: number;
}): { ok: true; token: string; expiresInSec: number } | { ok: false; code: string; message: string } {
  const reason = params.reason.trim();
  if (reason.length < 10) {
    return { ok: false, code: "REASON_REQUIRED", message: "Reason must be at least 10 characters." };
  }
  const action = params.action.trim();
  if (!action) {
    return { ok: false, code: "ACTION_REQUIRED", message: "Action is required." };
  }
  const nowMs = params.nowMs ?? Date.now();
  const token = randomBytes(24).toString("hex");
  stepUpStore.set(token, {
    actor: params.actor,
    action,
    reason,
    expiresAt: nowMs + STEP_UP_TTL_MS,
    used: false,
  });
  return { ok: true, token, expiresInSec: 120 };
}

export function consumeStepUpToken(params: {
  token: string;
  actor: string;
  action: string;
  nowMs?: number;
}): { ok: true } | { ok: false; code: string; message: string } {
  const entry = stepUpStore.get(params.token);
  if (!entry) {
    return { ok: false, code: "STEP_UP_INVALID", message: "Step-up token is missing or invalid." };
  }
  if (entry.used) {
    return { ok: false, code: "STEP_UP_REUSED", message: "Step-up token has already been used." };
  }
  const nowMs = params.nowMs ?? Date.now();
  if (nowMs > entry.expiresAt) {
    stepUpStore.delete(params.token);
    return { ok: false, code: "STEP_UP_EXPIRED", message: "Step-up token has expired (120s TTL)." };
  }
  if (entry.actor !== params.actor || entry.action !== params.action) {
    return { ok: false, code: "STEP_UP_MISMATCH", message: "Step-up token does not match actor or action." };
  }
  entry.used = true;
  return { ok: true };
}

export function validateTypedConfigValue(
  key: string,
  value: unknown,
  existingValue?: unknown
): { ok: true } | { ok: false; message: string } {
  const isBooleanKey =
    key.startsWith("feature.") ||
    key === "incident_mode.active" ||
    typeof existingValue === "boolean";

  if (isBooleanKey) {
    if (typeof value !== "boolean") {
      return {
        ok: false,
        message: `Config key '${key}' is a boolean flag and rejects non-boolean value (${typeof value}).`,
      };
    }
    return { ok: true };
  }

  const isNumericKey =
    typeof existingValue === "number" ||
    /(\.min_size|\.threshold|\.limit|\.days|\.max_|\.ttl_|_hours$|_sec$)/.test(key);

  if (isNumericKey) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return {
        ok: false,
        message: `Config key '${key}' is numeric and rejects non-number value (${typeof value}).`,
      };
    }
    return { ok: true };
  }

  return { ok: true };
}

