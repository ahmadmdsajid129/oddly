"use client";
import { OrbitWorkshopGames } from "@/components/games/WorkshopShelf";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { Discovery } from "@/components/play/Discovery";
import { OrbitStudio } from "@/components/orbit/OrbitStudio";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, MapPin, User, Flame, Calendar, Trash2, AlertCircle } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { ProceduralAvatar } from "@/components/orbit/ProceduralAvatar";

import { TelepathyGameCard } from "@/components/orbit/TelepathyGameCard";
import { SubjectSyncCard } from "@/components/orbit/SubjectSyncCard";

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
  const [tab, setTab] = useState<"chat" | "studio" | "story">("chat");
  useEffect(() => {
    const sync = () =>
      setTab(
        location.hash === "#studio" ? "studio" : location.hash === "#story" ? "story" : "chat"
      );
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);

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
  const current = isEnded ? "story" : tab;
  const nickname = orbit.partner.nickname || "Your Twin";
  return (
    <main className="text-ink min-w-0 max-w-[1140px] mx-auto px-3 sm:px-6 pt-3 sm:pt-5 pb-4">
      <header className="flex items-center gap-3 mb-3">
        <Link
          href="/orbit"
          aria-label="Back to orbits list"
          className={deskAction + " !px-3 !min-h-11"}
        >
          <ArrowLeft size={20} />
        </Link>
        <DeskSketch kind="orbit" className="size-9 -rotate-6 shrink-0" />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-xl sm:text-2xl font-extrabold leading-tight">
            Your Orbit
          </h1>
          <p className="text-xs text-muted">
            {isEnded ? "Connection ended" : `${orbit.co_streak_current} day shared streak`}
          </p>
        </div>
      </header>
      {!isEnded && (
        <nav aria-label="Orbit sections" className="grid grid-cols-3 gap-2 mb-3">
          {(
            [
              { id: "chat", label: "Chat", art: "account" },
              { id: "studio", label: "Play together", art: "match" },
              { id: "story", label: "Our story", art: "history" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={current === item.id ? "page" : undefined}
              className={
                deskAction +
                " justify-center min-w-0 !px-1 sm:!px-3 text-xs sm:text-sm whitespace-normal " +
                (current === item.id ? "!bg-sun" : "!bg-paper")
              }
              onClick={() => {
                setTab(item.id);
                history.replaceState(
                  null,
                  "",
                  item.id === "chat" ? "#conversation" : "#" + item.id
                );
              }}
            >
              <DeskSketch kind={item.art} className="hidden min-[390px]:block size-6 shrink-0" />
              {item.label}
            </button>
          ))}
        </nav>
      )}
      {current === "chat" && !isEnded && (
        <StickerChatCard key={orbitId} orbitId={orbitId} partner={orbit.partner} />
      )}
      {current === "studio" && !isEnded && (
        <div id="studio" className="space-y-4">
          <OrbitWorkshopGames orbitId={orbitId} />
          <a href={`/games/duo?orbit=${orbitId}`} className="flex items-center gap-3 border-[2.5px] border-ink rounded-l shadow-sticker bg-mint/30 p-4 sticker-press font-display font-extrabold text-lg"><DeskSketch kind="orbit" className="size-10"/><span className="flex-1">Daily Duo Challenge<span className="block font-normal text-sm">Seal your half whenever you like.</span></span>→</a>
          <a href="/games/party" className="mt-3 mb-4 flex min-h-11 items-center gap-3 border-[2.5px] border-ink rounded-l shadow-sticker bg-lavender p-4 sticker-press font-bold">
            <DeskSketch kind="orbit" className="size-10" /> Open a Twin Party
          </a>
          <div className="grid sm:grid-cols-2 gap-3 mb-4"><a href={`/games/ghost-twin?orbit=${orbitId}`} className="min-h-11 border-2 border-ink rounded-m shadow-sticker bg-lavender font-bold p-3 sticker-press">Race your Ghost Twin</a><a href={`/games/twin-perception?orbit=${orbitId}`} className="min-h-11 border-2 border-ink rounded-m shadow-sticker bg-sun/40 font-bold p-3 sticker-press">Compare your perception</a></div>
          <div className="grid sm:grid-cols-2 gap-3 mb-4">
            <a href={`/games/mind-sprint?orbit=${orbitId}`} className="min-h-11 border-2 border-ink rounded-m shadow-sticker bg-coral/20 font-bold p-3 sticker-press">Challenge your Twin in Mind Sprint</a>
            <a href={`/games/perception-daily?orbit=${orbitId}`} className="min-h-11 border-2 border-ink rounded-m shadow-sticker bg-sun/40 font-bold p-3 sticker-press">Compare today&apos;s Perception edition</a>
          </div>
          <OrbitStudio key={orbitId} orbitId={orbitId} />
          <div className="grid lg:grid-cols-2 gap-4 items-start">
            <Discovery key={orbitId} id={orbitId} orbit />
            <TelepathyGameCard orbitId={orbitId} onSyncUpdated={() => void loadOrbit()} />
            <ExpressionTray
              canExpressToday={orbit.can_express_today}
              onSend={handleSendExpression}
            />
          </div>
        </div>
      )}
      {current === "story" && (
        <div id="story" className="space-y-4">
          <section className="rounded-l border-2 border-ink bg-paper shadow-sticker p-4 space-y-4">
            <div className="flex items-center gap-4">
              <ProceduralAvatar seed={orbit.id} size={64} />
              <div className="min-w-0">
                <h2 className="font-display font-extrabold text-2xl truncate">{nickname}</h2>
                <p className="flex items-center gap-1 text-sm text-muted">
                  <MapPin size={15} /> {orbit.partner.region}
                </p>
                <p className="text-xs text-muted">Age band {orbit.partner.age_band}</p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="bg-lavender rounded-m border-2 border-ink p-3">
                <Flame className="mx-auto" size={23} />
                <p className="text-2xl font-display font-extrabold">{orbit.co_streak_current}</p>
                <p className="text-xs font-bold">Shared streak</p>
              </div>
              <div className="bg-sun/40 rounded-m border-2 border-ink p-3">
                <Calendar className="mx-auto" size={23} />
                <p className="text-2xl font-display font-extrabold">{orbit.co_streak_best}</p>
                <p className="text-xs font-bold">Best streak</p>
              </div>
            </div>
            <p className="border-t-2 border-dashed border-ink pt-3 text-sm">
              Together since {orbit.started_on}
            </p>
          </section>
          {!isEnded && <SubjectSyncCard orbitId={orbitId} />}
          {orbit.today_expressions.length > 0 && (
            <section className="rounded-l border-2 border-ink bg-paper shadow-sticker p-4 space-y-3">
              <h3 className="font-display font-extrabold">Today&apos;s waves</h3>
              {orbit.today_expressions.map((exp) => {
                const item = APPROVED_EXPRESSIONS.find((e) => e.key === exp.expression_key);
                return (
                  <div
                    key={exp.id}
                    className="rounded-m bg-cream border-2 border-ink p-3 flex gap-2 items-center"
                  >
                    <span className="text-xl">{item?.emoji || "👋"}</span>
                    <span className="text-sm font-bold">
                      {exp.is_from_me ? "You" : "Your Twin"} · {item?.label || "Wave"}
                    </span>
                    <time className="ml-auto text-xs text-muted">
                      {new Date(exp.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                  </div>
                );
              })}
            </section>
          )}
          {!isEnded && (
            <button
              type="button"
              className={deskAction + " !bg-paper"}
              onClick={() => setIsEndDialogOpen(true)}
            >
              End this Orbit
            </button>
          )}
        </div>
      )}
      {/* End Orbit Neutral Confirmation Dialog */}
      <ResponsiveDialog open={isEndDialogOpen} onOpenChange={setIsEndDialogOpen} title="End Orbit">
        <div className="p-4 space-y-4 text-center">
          <div className="w-12 h-12 rounded-pill bg-coral/20 border-[2px] border-ink mx-auto flex items-center justify-center">
            <AlertCircle className="w-6 h-6 text-coral stroke-[2.5]" />
          </div>

          <div className="space-y-1">
            <h3 className="font-display text-base font-extrabold text-ink">
              End this twin connection?
            </h3>
            <p className="font-body text-xs text-muted max-w-sm mx-auto leading-relaxed">
              Both of you will quietly return to the stranger matching pool. No alert or blame is
              shown to your twin.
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
            <Button variant="danger" size="md" isLoading={isEnding} onClick={handleConfirmEndOrbit}>
              End Orbit
            </Button>
          </div>
        </div>
      </ResponsiveDialog>
    </main>
  );
}
