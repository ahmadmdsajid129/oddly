"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

interface HealthPayload {
  ok: boolean;
  service?: string;
  degradation_level?: number;
  timestamp?: string;
}

export default function StatusPage() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/v1/health")
      .then(async (res) => {
        if (res.ok) {
          return (await res.json()) as HealthPayload;
        }
        return { ok: false };
      })
      .then((data) => setHealth(data))
      .catch(() => setHealth({ ok: false }))
      .finally(() => setLoading(false));
  }, []);

  const isHealthy = health?.ok === true;

  return (
    <main className="min-h-screen bg-cream text-ink p-6 md:p-10 max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-muted">
            Oddly Service Status
          </p>
          <h1 className="text-2xl font-extrabold">System Status</h1>
        </div>
        <Link
          href="/"
          className="min-h-[44px] px-4 py-2 rounded-lg border-2 border-ink bg-lavender text-ink text-xs font-bold flex items-center"
        >
          Back to Oddly
        </Link>
      </div>

      <section className="rounded-[28px] border-[1.5px] border-ink/12 bg-paper shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <span className="font-bold">Core API &amp; Daily Drop</span>
          <span
            className={`px-3 py-1 rounded-full border-2 border-ink text-xs font-extrabold ${
              loading
                ? "bg-sun text-ink"
                : isHealthy
                  ? "bg-mint text-ink"
                  : "bg-coral text-cream"
            }`}
          >
            {loading ? "Checking..." : isHealthy ? "Operational" : "Degraded"}
          </span>
        </div>

        <div className="text-sm text-muted space-y-1">
          <p>
            Degradation Level:{" "}
            <strong className="text-ink">
              L{health?.degradation_level ?? 0}
            </strong>
          </p>
          <p>
            Last Checked:{" "}
            <strong className="text-ink">
              {loading ? "Checking..." : (health?.timestamp ?? "Unavailable")}
            </strong>
          </p>
        </div>
      </section>
    </main>
  );
}

