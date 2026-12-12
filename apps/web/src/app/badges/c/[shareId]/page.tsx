"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Award, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface PublicBadgeData {
  id: string;
  name: string;
  description: string;
  icon_key: string;
  awarded_at: string;
  rarity_label: string;
  rarity_pct: number | null;
}

export default function PublicSharedBadgePage() {
  const params = useParams();
  const router = useRouter();
  const shareId = (params?.shareId as string) || "";
  const [badge, setBadge] = useState<PublicBadgeData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!shareId) return;
    let active = true;
    const base = process.env.NEXT_PUBLIC_API_URL || "http://localhost:3001";
    fetch(`${base}/v1/badges/c/${encodeURIComponent(shareId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.ok && data.badge) {
          setBadge(data.badge);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shareId]);

  return (
    <main className="min-h-screen bg-cream text-ink flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md p-6 rounded-l bg-paper border-[2.5px] border-ink shadow-card space-y-4 text-center">
        {loading ? (
          <p className="font-display text-sm font-bold text-muted">Loading badge...</p>
        ) : !badge ? (
          <>
            <h1 className="font-display text-display-m font-extrabold text-ink">
              Badge not found
            </h1>
            <p className="font-body text-body-s text-muted">
              This badge link is private or no longer shared.
            </p>
            <Button variant="primary" size="md" onClick={() => router.push("/")}>
              Play Oddly Today
            </Button>
          </>
        ) : (
          <>
            <div className="w-16 h-16 mx-auto rounded-pill bg-sun border-[2.5px] border-ink shadow-sticker flex items-center justify-center">
              <Award className="w-8 h-8 text-ink stroke-[2.5]" />
            </div>
            <span className="inline-block px-3 py-1 rounded-pill bg-lavender border-[1.5px] border-ink font-display text-xs font-extrabold text-ink">
              {badge.rarity_label}
            </span>
            <h1 className="font-display text-display-l font-extrabold text-ink">
              {badge.name}
            </h1>
            <p className="font-body text-body-m text-muted">{badge.description}</p>
            <div className="pt-2">
              <Button
                variant="primary"
                size="md"
                onClick={() => router.push("/")}
                className="w-full flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
                <span>Find Your Twin Today</span>
              </Button>
            </div>
          </>
        )}
      </div>
    </main>
  );
}

