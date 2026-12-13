import { createHmac, timingSafeEqual } from "node:crypto";

export const ADMIN_ROLES = [
  "owner",
  "admin",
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

export function signAdminSession(
  input: { email: string; name: string; role: AdminRole },
  nowSec = Math.floor(Date.now() / 1000)
): string {
  const payload: AdminSession = {
    email: input.email.trim().toLowerCase(),
    name: input.name,
    role: input.role,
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

