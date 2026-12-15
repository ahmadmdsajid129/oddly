"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import type { CollectorBadgeDto, SuperTwinResponse } from "@oddly/api-client";
import { ArrowLeft, Award, Lock, Share2, Sparkles, Check } from "lucide-react";

export default function MeBadgesPage() {
  const router = useRouter();
  const { toast } = useToast();

  const [badges, setBadges] = useState<CollectorBadgeDto[]>([]);
  const [superTwin, setSuperTwin] = useState<SuperTwinResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [sharingId, setSharingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      api.me.collectorBadges().catch(() => null),
      api.me.superTwin().catch(() => null),
    ])
      .then(([badgeRes, superRes]) => {
        if (!active) return;
        if (badgeRes?.ok) setBadges(badgeRes.badges);
        if (superRes?.ok) setSuperTwin(superRes);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleShareBadge = async (id: string) => {
    setSharingId(id);
    try {
      const res = await api.me.shareCollectorBadge(id);
      if (res.ok) {
        setBadges((prev) =>
          prev.map((b) => (b.id === id ? { ...b, is_shared: true } : b))
        );
        toast("Badge share link enabled!", "success");
      }
    } catch {
      toast("Sign in to share your collector badges.", "error");
    } finally {
      setSharingId(null);
    }
  };

  return (
    <main className="min-h-screen bg-transparent text-ink flex flex-col p-4 sm:p-6 max-w-3xl mx-auto pb-16">
      <header className="flex items-center justify-between py-2 mb-6">
        <Button variant="secondary" size="sm" onClick={() => router.push("/me")}>
          <ArrowLeft className="w-4 h-4 stroke-[2]" />
          <span>Me</span>
        </Button>

        <h1 className="font-display text-display-m font-extrabold text-ink">
          Badges &amp; Super Twin
        </h1>

        <div className="w-12" />
      </header>

      <div className="space-y-6">
        {/* Super Twin Cross-Lane Card */}
        <section className="p-5 rounded-[28px] bg-paper/90 backdrop-blur-sm border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] space-y-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-violet stroke-[2]" />
            <h2 className="font-display text-base font-extrabold text-ink">
              Super Twin (Cross-Lane)
            </h2>
          </div>
          {loading ? (
            <p className="font-body text-caption text-muted">Checking today&apos;s lanes...</p>
          ) : superTwin?.is_super_twin ? (
            <div className="p-3 rounded-[20px] bg-mint/25 border-[1.5px] border-ink/12 space-y-1">
              <div className="font-display text-sm font-extrabold text-ink">
                {superTwin.partner_alias} — {Math.round(superTwin.mean_similarity * 100)}% across{" "}
                {superTwin.shared_lanes.join(" + ")}
              </div>
              <p className="font-body text-caption text-muted">
                Matched with the same stranger across multiple lanes today.
              </p>
            </div>
          ) : (
            <p className="font-body text-caption text-muted">
              Play two or more lanes today. If you align strongly with the same stranger across lanes, your Super Twin appears here.
            </p>
          )}
        </section>

        {/* Collector Badges */}
        <section className="space-y-3">
          <div className="px-1">
            <h2 className="font-display text-caption font-bold uppercase tracking-wider text-muted">
              Collector Badges (Private by Default)
            </h2>
          </div>

          {loading ? (
            <div className="p-5 rounded-[28px] bg-paper/90 border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] text-caption text-muted">
              Loading badges...
            </div>
          ) : badges.length === 0 ? (
            <div className="p-5 rounded-[28px] bg-paper/90 border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] text-caption text-muted">
              Sign in and play across lanes to unlock private collector badges.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {badges.map((badge) => (
                <div
                  key={badge.id}
                  className="p-4 rounded-[20px] bg-paper/90 border-[1.5px] border-ink/12 shadow-[0_12px_28px_-16px_rgba(20,18,58,0.22)] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-10 h-10 rounded-pill border-[1.5px] border-ink/12 flex items-center justify-center shrink-0 ${
                        badge.earned ? "bg-sun/60 text-ink" : "bg-cream text-muted"
                      }`}
                    >
                      {badge.earned ? (
                        <Award className="w-5 h-5 stroke-[2.5]" />
                      ) : (
                        <Lock className="w-4 h-4 stroke-[2.5]" />
                      )}
                    </div>
                    <div>
                      <div className="font-display text-sm font-extrabold text-ink">
                        {badge.name}
                      </div>
                      <p className="font-body text-caption text-muted">
                        {badge.description}
                      </p>
                    </div>
                  </div>

                  {badge.earned && (
                    <Button
                      variant={badge.is_shared ? "secondary" : "primary"}
                      size="sm"
                      disabled={sharingId === badge.id || badge.is_shared}
                      onClick={() => handleShareBadge(badge.id)}
                      className="shrink-0 text-xs"
                    >
                      {badge.is_shared ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Shared</span>
                        </>
                      ) : (
                        <>
                          <Share2 className="w-3.5 h-3.5" />
                          <span>Share</span>
                        </>
                      )}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

