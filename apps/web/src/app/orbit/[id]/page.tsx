"use client";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { Discovery } from "@/components/play/Discovery";
import { OrbitStudio } from "@/components/orbit/OrbitStudio";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, MapPin, User, Flame, Calendar, Trash2, AlertCircle } from "lucide-react";
import { BrandMark } from "@/components/icons";
import { Button } from "@/components/ui/Button";
import { ProceduralAvatar } from "@/components/orbit/ProceduralAvatar";
import { StagedUnlocks } from "@/components/orbit/StagedUnlocks";
import { TelepathyGameCard } from "@/components/orbit/TelepathyGameCard";
import { SubjectSyncCard } from "@/components/orbit/SubjectSyncCard";
import { ChatUnlockDoorsCard } from "@/components/orbit/ChatUnlockDoorsCard";
import { StickerChatCard } from "@/components/orbit/StickerChatCard";
import { ExpressionTray, APPROVED_EXPRESSIONS } from "@/components/orbit/ExpressionTray";
import { ResponsiveDialog } from "@/components/ui/Dialogs";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import { feedback } from "@/lib/feedback";
import type { OrbitDetail } from "@oddly/api-client";

export default function OrbitDetailPage() {
  const params = useParams();
  const router = useRouter();
  const orbitId = params?.id as string;
  const { success, error, info } = useToast();

  const [orbit, setOrbit] = useState<OrbitDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isEndDialogOpen, setIsEndDialogOpen] = useState(false);
  const [isEnding, setIsEnding] = useState(false);

  const loadOrbit = useCallback(
    async (showLoading = false) => {
      if (!orbitId) return;
      if (showLoading) setIsLoading(true);
      try {
        const res = await api.orbits.get(orbitId);
        if (res && res.ok && res.orbit) {
          setOrbit(res.orbit);
        } else {
          setOrbit(null);
          error("Could not load Orbit.");
        }
      } catch (err: unknown) {
        setOrbit(null);
        error("Could not open this Orbit.");
      } finally {
        setIsLoading(false);
      }
    },
    [orbitId, error]
  );

  useEffect(() => {
    void loadOrbit(true);
    const timer = setInterval(() => {
      if (!document.hidden) void loadOrbit();
    }, 60000);
    return () => clearInterval(timer);
  }, [loadOrbit]);

  const handleSendExpression = async (key: string) => {
    if (!orbitId) return;
    try {
      const res = await api.orbits.express(orbitId, key);
      if (res && res.ok) {
        success("Expression sent! 👋");
        void loadOrbit();
      } else {
        error(res.message || "Failed to send expression.");
      }
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      error(errObj?.message || "Already expressed today.");
    }
  };

  const handleConfirmEndOrbit = async () => {
    if (!orbitId || isEnding) return;
    setIsEnding(true);
    try {
      const res = await api.orbits.end(orbitId);
      if (res && res.ok) {
        feedback.triggerHaptic("select");
        feedback.playSound("tick");
        info("Orbit ended. You will quietly return to the pool.");
        setIsEndDialogOpen(false);
        router.push("/orbit");
      } else {
        error(res.message || "Failed to end orbit.");
      }
    } catch (err: unknown) {
      const errObj = err as { message?: string };
      error(errObj?.message || "Failed to end orbit.");
    } finally {
      setIsEnding(false);
    }
  };

  if (isLoading) {
    return (
      <main className="min-h-screen bg-cream text-ink p-6 max-w-xl mx-auto flex items-center justify-center">
        <div className="font-display font-extrabold text-muted animate-pulse">Loading Orbit...</div>
      </main>
    );
  }

  if (!orbit) {
    return (
      <main className="min-h-screen bg-cream text-ink p-6 max-w-xl mx-auto flex flex-col items-center justify-center text-center space-y-4">
        <h2 className="font-display text-xl font-extrabold text-ink">Orbit Not Found</h2>
        <p className="font-body text-xs text-muted">
          This Orbit may be unavailable or you may need to reconnect.
        </p>
        <button className={deskAction} onClick={() => void loadOrbit(true)}>
          Try again
        </button>
        <Link href="/orbit" className={deskAction}>
          Return to Orbits
        </Link>
      </main>
    );
  }

  const isEnded = orbit.status === "ended";

  return (
    <main className="min-h-screen text-ink p-3 sm:p-6 max-w-[1200px] mx-auto pb-8">
      {/* Top Navigation */}
      <header className="flex flex-wrap items-center gap-2 py-2 mb-6">
        <Link
          href="/orbit"
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-pill bg-paper border-[2px] border-ink shadow-sticker flex items-center justify-center text-ink active:translate-x-[2px] active:translate-y-[2px] active:shadow-sticker-flat"
          aria-label="Back to orbits list"
        >
          <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
        </Link>

        <span className="flex flex-1 min-w-0 items-center gap-2 font-display font-extrabold text-ink">
          <DeskSketch kind="orbit" className="size-8" />
          Your Orbit
        </span>
        {!isEnded && (
          <a href="#studio" className={deskAction + " !bg-mint !min-h-11 text-xs"}>
            <DeskSketch kind="match" className="size-7" /> Play studio
          </a>
        )}
      </header>

      <div className="max-w-5xl mx-auto space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Hero, Staged Unlocks, Chat Doors */}
          <div className="min-w-0 lg:col-span-5 space-y-4">
            {/* Partner Hero Card */}
            <div className="p-6 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker space-y-4">
              <div className="flex items-center gap-4">
                <ProceduralAvatar seed={orbit.id} size={56} />

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="font-display text-xl font-extrabold text-ink truncate">
                      Twin Connection
                    </h1>
                    {isEnded ? (
                      <span className="text-xs font-display font-bold text-muted bg-cream px-2.5 py-0.5 rounded-pill border border-ink/12">
                        Ended
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-display font-extrabold text-ink bg-coral/20 px-2.5 py-0.5 rounded-pill border border-coral/35">
                        <Flame className="w-3.5 h-3.5 text-coral fill-coral" />
                        <span>{orbit.co_streak_current} Day Streak</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs font-display font-bold text-muted">
                    <span className="flex items-center gap-1 truncate">
                      <MapPin className="w-3.5 h-3.5 text-violet stroke-[2]" />
                      <span>{orbit.partner.region}</span>
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <User className="w-3.5 h-3.5" />
                      <span>Age {orbit.partner.age_band}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t-2 border-dashed border-ink flex flex-wrap gap-2 items-center justify-between text-xs font-display font-bold text-muted">
                <span className="flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Orbit started {orbit.started_on}</span>
                </span>
                <span>Best streak: {orbit.co_streak_best}d</span>
              </div>
            </div>

            {/* Staged Unlocks Progression Track */}
            <StagedUnlocks
              currentStreak={orbit.co_streak_current}
              bestStreak={orbit.co_streak_best}
            />

            {/* Three Doors Chat Unlock Engine (Stage B0 Slice A12 / P10V.15) */}
            <div id="chat" className="scroll-mt-20" />
            {!isEnded && <StickerChatCard key={orbitId} orbitId={orbitId} />}
            {!isEnded && (
              <ChatUnlockDoorsCard
                key={orbitId}
                orbitId={orbitId}
                coStreak={orbit.co_streak_current}
              />
            )}
          </div>

          {/* Right Column: Telepathy, Subject Sync, Expression Tray */}
          <div className="min-w-0 lg:col-span-7 space-y-4">
            {!isEnded && <OrbitStudio key={orbitId} orbitId={orbitId} />}
            {!isEnded && <Discovery key={orbitId} id={orbitId} orbit />}
            {/* Daily Telepathy (Instinct Sync) */}
            {!isEnded && (
              <TelepathyGameCard orbitId={orbitId} onSyncUpdated={() => void loadOrbit()} />
            )}

            {/* Mutual Subject Sync (Rule 19) */}
            {!isEnded && <SubjectSyncCard orbitId={orbitId} />}

            {/* Daily Expression Tray (The Wave) */}
            {!isEnded && (
              <ExpressionTray
                canExpressToday={orbit.can_express_today}
                onSend={handleSendExpression}
              />
            )}

            {/* Today's Exchanged Expressions */}
            {orbit.today_expressions.length > 0 && (
              <div className="p-5 rounded-l bg-paper border-[2.5px] border-ink shadow-card space-y-3">
                <h3 className="font-display text-xs font-extrabold text-ink uppercase tracking-wider">
                  Today&apos;s Waves
                </h3>
                <div className="space-y-2">
                  {orbit.today_expressions.map((exp) => {
                    const item = APPROVED_EXPRESSIONS.find((e) => e.key === exp.expression_key);
                    return (
                      <div
                        key={exp.id}
                        className="p-3 rounded-m bg-cream border-[1.5px] border-ink flex items-center justify-between"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xl">{item?.emoji || "👋"}</span>
                          <span className="font-display text-xs font-bold text-ink">
                            {exp.is_from_me ? "You expressed" : "Twin expressed"}{" "}
                            {item?.label || "Wave"}
                          </span>
                        </div>
                        <span className="text-[11px] font-display font-bold text-muted">
                          {new Date(exp.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* End Orbit Action (Instant unprovoked dissolution) */}
            {!isEnded && (
              <div className="pt-4 text-center">
                <button
                  type="button"
                  onClick={() => setIsEndDialogOpen(true)}
                  className={deskAction + " mx-auto"}
                >
                  End this Orbit
                </button>
              </div>
            )}
          </div>

          {/* End Orbit Neutral Confirmation Dialog */}
          <ResponsiveDialog
            open={isEndDialogOpen}
            onOpenChange={setIsEndDialogOpen}
            title="End Orbit"
          >
            <div className="p-4 space-y-4 text-center">
              <div className="w-12 h-12 rounded-pill bg-coral/20 border-[2px] border-ink mx-auto flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-coral stroke-[2.5]" />
              </div>

              <div className="space-y-1">
                <h3 className="font-display text-base font-extrabold text-ink">
                  End this twin connection?
                </h3>
                <p className="font-body text-xs text-muted max-w-sm mx-auto leading-relaxed">
                  Both of you will quietly return to the stranger matching pool. No alert or blame
                  is shown to your twin.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <Button
                  variant="secondary"
                  size="md"
                  disabled={isEnding}
                  onClick={() => setIsEndDialogOpen(false)}
                >
                  Keep Orbit
                </Button>
                <Button
                  variant="danger"
                  size="md"
                  isLoading={isEnding}
                  onClick={handleConfirmEndOrbit}
                >
                  End Orbit
                </Button>
              </div>
            </div>
          </ResponsiveDialog>
        </div>
      </div>
    </main>
  );
}
