/**
 * @file auth.test.ts
 * @package @oddly/admin
 *
 * Tests for Phase 11 (P11.01): Google SSO allowlist, role permissions matrix,
 * and signed admin session verification.
 */

import { describe, expect, it } from "vitest";
import {
  isEmailAllowlisted,
  resolveRoleForEmail,
  hasPermission,
  signAdminSession,
  verifyAdminSession,
  generateTotpCode,
  verifyTotpCode,
  canAccessLane,
} from "./lib/auth.js";

describe("Phase 11 (P11.01): Admin Host Auth, Allowlist & Role Guards", () => {
  it("enforces ADMIN_EMAIL_ALLOWLIST strictly", () => {
    expect(isEmailAllowlisted("founder@oddly.app", "founder@oddly.app,admin@oddly.app")).toBe(true);
    expect(isEmailAllowlisted("FOUNDER@ODDLY.APP ", "founder@oddly.app")).toBe(true);
    expect(isEmailAllowlisted("stranger@gmail.com", "founder@oddly.app,admin@oddly.app")).toBe(false);
    expect(isEmailAllowlisted("", "founder@oddly.app")).toBe(false);
  });

  it("enforces role permissions matrix from admin-panel-spec.md §2", () => {
    expect(resolveRoleForEmail("founder@oddly.app")).toBe("owner");
    expect(hasPermission("owner", "manage_roles")).toBe(true);
    expect(hasPermission("admin", "manage_roles")).toBe(false);
    expect(hasPermission("moderator", "moderate_reports")).toBe(true);
    expect(hasPermission("moderator", "edit_config")).toBe(false);
    expect(hasPermission("analyst", "view_metrics")).toBe(true);
    expect(hasPermission("analyst", "approve_drops")).toBe(false);
  });

  it("signs, verifies, and expires HMAC-SHA256 admin session tokens", () => {
    const now = 1_700_000_000;
    const token = signAdminSession({ email: "founder@oddly.app", name: "Founder", role: "owner" }, now);

    const valid = verifyAdminSession(token, now + 60);
    expect(valid?.email).toBe("founder@oddly.app");
    expect(valid?.role).toBe("owner");

    // Expired after 8 hours
    expect(verifyAdminSession(token, now + 8 * 60 * 60 + 1)).toBeNull();
    // Tampered
    expect(verifyAdminSession(`${token}x`, now + 60)).toBeNull();
  });

  it("generates and verifies RFC 6238 TOTP 2FA codes with 30s skew tolerance", () => {
    const secret = "oddly_totp_test_secret";
    const nowMs = 1_700_000_000_000;
    const code = generateTotpCode(secret, nowMs);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotpCode(secret, code, nowMs)).toBe(true);
    expect(verifyTotpCode(secret, code, nowMs + 25_000)).toBe(true);
    expect(verifyTotpCode(secret, "000000", nowMs)).toBe(false);
  });

  it("enforces lane-scoped admin permissions (P11.46)", () => {
    expect(canAccessLane("owner", "memes", [])).toBe(true);
    expect(canAccessLane("approver", "memes", ["memes"])).toBe(true);
    expect(canAccessLane("approver", "everyday", ["memes"])).toBe(false);
  });
});

