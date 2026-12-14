"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldCheck, Lock, LogOut, Activity } from "lucide-react";

interface AdminSessionView {
  email: string;
  name: string;
  role: string;
  exp: number;
}

export default function MissionControlHome() {
  const [session, setSession] = useState<AdminSessionView | null>(null);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("founder@oddly.app");
  const [error, setError] = useState<string | null>(null);

  const fetchSession = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/auth/session");
      if (res.ok) {
        const json = await res.json();
        setSession(json.session);
      } else {
        setSession(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSession();
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.message || "Access denied");
      return;
    }
    await fetchSession();
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/session", { method: "DELETE" });
    setSession(null);
  };

  return (
    <div className="min-h-screen bg-ink text-cream p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-cream/20 pb-4">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-mint" />
            <div>
              <h1 className="text-xl font-extrabold tracking-tight">Oddly Mission Control</h1>
              <p className="text-xs text-cream/70">Independent Admin Host • Allowlist + Role Guards</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-1 rounded-full bg-violet text-xs font-bold">
              {process.env.NODE_ENV === "production" ? "PROD" : "DEV / STAGING"}
            </span>
            {session && (
              <button
                type="button"
                onClick={handleSignOut}
                className="min-h-[44px] px-3 py-1.5 rounded-lg border border-cream/30 text-xs font-bold flex items-center gap-1.5 hover:bg-cream/10"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign out ({session.role})</span>
              </button>
            )}
          </div>
        </header>

        {loading ? (
          <div className="p-8 text-center text-sm text-cream/70">Verifying admin session...</div>
        ) : !session ? (
          <form
            onSubmit={handleSignIn}
            className="max-w-md mx-auto bg-cream/5 border border-cream/20 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2 font-bold text-sm">
              <Lock className="w-4 h-4 text-sun" />
              <span>Google SSO / Allowlist Sign-In</span>
            </div>
            <p className="text-xs text-cream/70">
              Only addresses in <code className="text-mint">ADMIN_EMAIL_ALLOWLIST</code> may access Mission Control.
            </p>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="founder@oddly.app"
              className="w-full min-h-[44px] px-3 rounded-lg bg-ink border border-cream/30 text-sm text-cream"
            />
            {error && <div className="text-xs font-bold text-coral">{error}</div>}
            <button
              type="submit"
              className="w-full min-h-[44px] bg-violet text-cream font-bold text-sm rounded-lg"
            >
              Sign in to Mission Control
            </button>
          </form>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-cream/5 border border-cream/20 rounded-xl p-4 space-y-1">
              <div className="text-xs text-cream/70 flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-mint" />
                <span>Authenticated Operator</span>
              </div>
              <div className="font-bold text-sm">{session.email}</div>
              <div className="text-xs text-mint uppercase font-bold">Role: {session.role}</div>
            </div>
            <div className="bg-cream/5 border border-cream/20 rounded-xl p-4 space-y-1">
              <div className="text-xs text-cream/70">Session Policy</div>
              <div className="font-bold text-sm">8h Absolute / HMAC-SHA256</div>
              <div className="text-xs text-cream/70">Separate host port 3001</div>
            </div>
            <div className="bg-cream/5 border border-cream/20 rounded-xl p-4 space-y-1">
              <div className="text-xs text-cream/70">App State</div>
              <div className="font-bold text-sm text-mint">Healthy</div>
              <div className="text-xs text-cream/70">Connected to API proxy /v1/*</div>
            </div>
            <div className="md:col-span-3 flex flex-wrap gap-3 pt-2">
              <Link
                href="/questions"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-violet text-cream text-xs font-bold flex items-center"
              >
                Question Library &amp; Phone Preview →
              </Link>
              <Link
                href="/import"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-sun text-ink text-xs font-bold flex items-center"
              >
                Bulk JSON Batch Importer →
              </Link>
              <Link
                href="/schedule"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-mint text-ink text-xs font-bold flex items-center"
              >
                Schedule, Runway &amp; Audit Log →
              </Link>
              <Link
                href="/config"
                className="min-h-[44px] px-4 py-2 rounded-lg border border-cream/40 text-cream text-xs font-bold flex items-center"
              >
                Config, Copy &amp; Pages →
              </Link>
              <Link
                href="/resilience"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-coral text-cream text-xs font-bold flex items-center"
              >
                Degradation &amp; Incident Mode →
              </Link>
              <Link
                href="/users"
                className="min-h-[44px] px-4 py-2 rounded-lg border border-cream/40 text-cream text-xs font-bold flex items-center"
              >
                Users &amp; Logged Reveal →
              </Link>
              <Link
                href="/safety"
                className="min-h-[44px] px-4 py-2 rounded-lg border border-cream/40 text-cream text-xs font-bold flex items-center"
              >
                Reports SLA &amp; DPDP →
              </Link>
              <Link
                href="/ops"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-mint text-ink text-xs font-bold flex items-center"
              >
                Command Center &amp; Matching Ops →
              </Link>
              <Link
                href="/lanes"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-violet text-cream text-xs font-bold flex items-center"
              >
                Lanes, Taxonomy &amp; Signals →
              </Link>
              <Link
                href="/bonus-badges"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-sun text-ink text-xs font-bold flex items-center"
              >
                Bonus Pool &amp; Badges →
              </Link>
              <Link
                href="/panel-test"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-lavender text-ink text-xs font-bold flex items-center"
              >
                Panel-Test Entropy →
              </Link>
              <Link
                href="/text-safety"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-coral text-cream text-xs font-bold flex items-center"
              >
                Super Twin, Text Safety &amp; Push →
              </Link>
              <Link
                href="/p2-surfaces"
                className="min-h-[44px] px-4 py-2 rounded-lg border border-cream/40 text-cream text-xs font-bold flex items-center"
              >
                P2/P3 Admin Surfaces →
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

