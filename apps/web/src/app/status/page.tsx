"use client";

import { useEffect, useState } from "react";
import { InfoHeader } from "@/components/ui/InfoHeader";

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
    fetch("/v1/game-health", { cache: "no-store" })
      .then(async (res) => {
        if (res.ok || res.status === 503) {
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
      <InfoHeader title="System Status" kind="settings" />

      <section className="rounded-l bg-paper border-[2.5px] border-ink shadow-sticker p-6 space-y-4">
        <div className="flex items-center justify-between">
          <span className="font-bold">Core API &amp; Daily Drop</span>
          <span
            className={`px-3 py-1 rounded-full border-2 border-ink text-xs font-extrabold ${
              loading ? "bg-sun text-ink" : isHealthy ? "bg-mint text-ink" : "bg-coral text-ink"
            }`}
          >
            {loading ? "Checking..." : isHealthy ? "Operational" : "Degraded"}
          </span>
        </div>

        <div className="text-sm text-muted space-y-1">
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
