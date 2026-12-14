import { NextRequest, NextResponse } from "next/server";
import {
  isEmailAllowlisted,
  resolveRoleForEmail,
  signAdminSession,
  verifyAdminSession,
  verifyTotpCode,
} from "@/lib/auth";

const ADMIN_COOKIE_NAME = "oddly_admin_at";

export async function GET(req: NextRequest) {
  const token = req.cookies.get(ADMIN_COOKIE_NAME)?.value;
  const session = verifyAdminSession(token);
  if (!session) {
    return NextResponse.json({ ok: false, authenticated: false, session: null }, { status: 401 });
  }
  return NextResponse.json({ ok: true, authenticated: true, session });
}

export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as {
    email?: string;
    name?: string;
    totp_code?: string;
  };
  const email = (body.email || "").trim().toLowerCase();

  if (!isEmailAllowlisted(email)) {
    return NextResponse.json(
      { ok: false, error: "NOT_ALLOWLISTED", message: "Email is not in ADMIN_EMAIL_ALLOWLIST." },
      { status: 403 }
    );
  }

  const totpSecret = process.env.ADMIN_TOTP_SECRET;
  if (totpSecret) {
    if (!body.totp_code || !verifyTotpCode(totpSecret, body.totp_code)) {
      return NextResponse.json(
        { ok: false, error: "INVALID_TOTP", message: "Valid 6-digit TOTP 2FA code required." },
        { status: 401 }
      );
    }
  }

  const role = resolveRoleForEmail(email);
  const token = signAdminSession({
    email,
    name: body.name?.trim() || email.split("@")[0] || "Admin",
    role,
    totpVerified: true,
  });

  const res = NextResponse.json({ ok: true, role, email });
  res.cookies.set(ADMIN_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 8 * 60 * 60,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(ADMIN_COOKIE_NAME);
  return res;
}

