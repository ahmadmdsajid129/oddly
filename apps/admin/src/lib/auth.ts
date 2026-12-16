import { createHmac, timingSafeEqual } from "node:crypto";

export const ADMIN_ROLES = [
  "owner",
  "admin",
  "editor",
  "approver",
  "question_writer",
  "moderator",
  "analyst",
  "support",
  "developer",
] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];

export type AdminPermission =
  | "manage_roles"
  | "approve_drops"
  | "write_questions"
  | "moderate_reports"
  | "edit_config"
  | "view_audit_log"
  | "trigger_incident"
  | "view_metrics";

export const ROLE_PERMISSIONS: Record<AdminRole, ReadonlySet<AdminPermission>> = {
  owner: new Set([
    "manage_roles",
    "approve_drops",
    "write_questions",
    "moderate_reports",
    "edit_config",
    "view_audit_log",
    "trigger_incident",
    "view_metrics",
  ]),
  admin: new Set([
    "approve_drops",
    "write_questions",
    "moderate_reports",
    "edit_config",
    "view_audit_log",
    "trigger_incident",
    "view_metrics",
  ]),
  editor: new Set(["write_questions", "view_metrics"]),
  approver: new Set(["approve_drops", "view_audit_log", "view_metrics"]),
  question_writer: new Set(["write_questions", "view_metrics"]),
  moderator: new Set(["moderate_reports", "view_audit_log", "view_metrics"]),
  analyst: new Set(["view_metrics"]),
  support: new Set(["view_audit_log", "view_metrics"]),
  developer: new Set(["trigger_incident", "view_audit_log", "view_metrics"]),
};

export interface AdminSession {
  email: string;
  name: string;
  role: AdminRole;
  totpVerified: boolean;
  exp: number; // unix seconds
}

const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours absolute (spec §2)

function getSecret(): string {
  return process.env.ADMIN_SESSION_SECRET || process.env.JWT_ACCESS_SECRET || "oddly_admin_dev_secret_change_me";
}

export function isEmailAllowlisted(
  email: string,
  allowlistRaw = process.env.ADMIN_EMAIL_ALLOWLIST || "founder@oddly.app,admin@oddly.app"
): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized || !normalized.includes("@")) return false;
  const allowed = allowlistRaw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(normalized);
}

export function resolveRoleForEmail(email: string): AdminRole {
  const normalized = email.trim().toLowerCase();
  if (normalized.startsWith("founder@")) return "owner";
  if (normalized.startsWith("mod")) return "moderator";
  if (normalized.startsWith("approver")) return "approver";
  if (normalized.startsWith("writer")) return "question_writer";
  return "admin";
}

export function hasPermission(role: AdminRole, permission: AdminPermission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

/**
 * P11.46: Lane-scoped admin permission check (owner/admin have global access;
 * lane-scoped editors/approvers can only mutate their assigned lanes).
 */
export function canAccessLane(
  role: AdminRole,
  laneSlug: string,
  assignedLanes?: readonly string[]
): boolean {
  if (role === "owner" || role === "admin") return true;
  if (!assignedLanes || assignedLanes.length === 0) return false;
  return assignedLanes.includes(laneSlug);
}

/**
 * Generates a 6-digit RFC 6238 TOTP code using HMAC-SHA1 and 30-second time steps.
 */
export function generateTotpCode(secret: string, nowMs = Date.now()): string {
  const counter = Math.floor(nowMs / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = createHmac("sha1", Buffer.from(secret, "utf8")).update(buf).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const code =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff);
  return String(code % 1_000_000).padStart(6, "0");
}

/**
 * Verifies a 6-digit TOTP code allowing +-1 step (30s) clock skew.
 */
export function verifyTotpCode(secret: string, code: string, nowMs = Date.now()): boolean {
  const clean = code.trim();
  if (!/^\d{6}$/.test(clean)) return false;
  for (const drift of [-30_000, 0, 30_000]) {
    if (generateTotpCode(secret, nowMs + drift) === clean) {
      return true;
    }
  }
  return false;
}

export function signAdminSession(
  input: { email: string; name: string; role: AdminRole; totpVerified?: boolean },
  nowSec = Math.floor(Date.now() / 1000)
): string {
  const payload: AdminSession = {
    email: input.email.trim().toLowerCase(),
    name: input.name,
    role: input.role,
    totpVerified: input.totpVerified ?? true,
    exp: nowSec + SESSION_TTL_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", getSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifyAdminSession(
  token: string | undefined,
  nowSec = Math.floor(Date.now() / 1000)
): AdminSession | null {
  if (!token || !token.includes(".")) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;

  const expectedSig = createHmac("sha256", getSecret()).update(encoded).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as AdminSession;
    if (!parsed.email || !ADMIN_ROLES.includes(parsed.role)) return null;
    if (typeof parsed.exp !== "number" || parsed.exp <= nowSec) return null;
    return parsed;
  } catch {
    return null;
  }
}

