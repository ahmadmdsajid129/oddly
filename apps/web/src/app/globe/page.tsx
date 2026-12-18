"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Repeat, Sparkles, Heart } from "lucide-react";
import { TwinGlobeMap } from "@/components/globe/TwinGlobeMap";
import { DeskSketch } from "@/components/ui/DeskSketch";
import { Page } from "@/components/ui/AppShell";
import { LiveStatsBadge } from "@/components/ui/LiveStatsBadge";
import { usePresence } from "@/lib/use-presence";
import { api } from "@/lib/api";
import type { GlobeResponse } from "@oddly/api-client";

export default function TwinGlobePage() {
  const [weekend, setWeekend] = useState<{
    date: string;
    prompt: string;
    left: string;
    right: string;
    percent: number;
  } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/v1/discovery/weekend", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((r) => setWeekend(r?.event ?? null))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const [data, setData] = useState<GlobeResponse | null>(null);
  const [selectedLane, setSelectedLane] = useState<string>("everyday");
  const [openLanes, setOpenLanes] = useState<Array<{ slug: string; label: string }>>([
    { slug: "everyday", label: "Everyday" },
    { slug: "memes", label: "Memes" },
  ]);
  const [interactive, support] = useState(false);
  const [answerStatus, status] = useState("");
  const [question, prompt] = useState("");
  const [replayToken, setReplayToken] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [showAnswerMap, setShowAnswerMap] = useState(false);
  const presence = usePresence(selectedLane);
  const [answerMapRegions, setAnswerMapRegions] = useState<
    Array<{ region: string; top_label: string; top_pct: number; count: number }>
  >([]);
  const [pulse, setPulse] = useState<{
    twins_formed: number | null;
    active_regions: number;
    busiest_pair: { from_region: string; to_region: string; count: number } | null;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    api.lanes
      .list()
      .then((res) => {
        if (!mounted || !res?.lanes) return;
        const live = res.lanes
          .filter((l) => l.status === "open")
          .map((l) => ({
            slug: l.slug,
            label: l.slug.charAt(0).toUpperCase() + l.slug.slice(1),
          }));
        if (live.length > 0) {
          setOpenLanes(live);
          if (!live.some((l) => l.slug === selectedLane)) {
            setSelectedLane(live[0].slug);
          }
        }
      })
      .catch(() => {
        // Keep safe fallback open lanes on transient error
      });
    return () => {
      mounted = false;
    };
  }, [selectedLane]);

  useEffect(() => {
    let isMounted = true;
    setData(null);
    setPulse(null);
    setIsLoading(true);
    const fetchGlobe = async () => {
      try {
        const res = await api.globe.get(selectedLane);
        if (isMounted && res && res.ok) {
          setData(res);
        }
      } catch (err) {
        console.error("Failed to load globe data", err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    void fetchGlobe();
    // NX-17b: Fetch Yesterday's Pulse
    fetch(`/v1/globe/pulse?lane=${encodeURIComponent(selectedLane)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (isMounted && d?.ok) setPulse(d);
      })
      .catch(() => {});

    // Refresh every 60s
    const timer = setInterval(fetchGlobe, 60000);
    return () => {
      isMounted = false;
      clearInterval(timer);
    };
  }, [selectedLane]);
  useEffect(() => {
    if (!showAnswerMap) return;
    const controller = new AbortController();
    setAnswerMapRegions([]);
    prompt("");
    status("Loading regional answers...");
    fetch("/v1/globe/answer-map?lane=" + encodeURIComponent(selectedLane), {
      signal: controller.signal,
    })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const d = await r.json();
        if (controller.signal.aborted) return;
        setAnswerMapRegions(d.regions ?? []);
        prompt(d.prompt ?? "");
        status("");
      })
      .catch(() => {
        if (!controller.signal.aborted)
          status("Regional answers could not load. Close and reopen to retry.");
      });
    return () => controller.abort();
  }, [selectedLane, showAnswerMap]);

  const isLive = data?.mode === "live";

  return (
    <Page variant="bleed" lane={selectedLane}>
      <main className="text-ink px-3 py-3 sm:px-5 lg:px-6 max-w-[1440px] mx-auto space-y-4">
        <section
          className={
            "flex flex-col gap-3 " +
            (showAnswerMap
              ? ""
              : "h-[calc(100svh-var(--dock-h)-2rem)] md:h-[calc(100svh-2rem)] max-h-[min(960px,calc(105vw+10rem))] min-h-[450px]")
          }
        >
          <header className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Link
                href="/"
                className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-m bg-paper border-[2.5px] border-ink shadow-sticker sticker-press flex items-center justify-center text-ink"
                aria-label="Back to home"
              >
                <ArrowLeft className="w-4 h-4 stroke-[2.2]" />
              </Link>
              <div>
                <h1 className="font-display text-display-m font-extrabold text-ink leading-tight">
                  <span className="inline-flex gap-2 items-center">
                    <DeskSketch kind="globe" className="size-7" />
                    Twin Globe
                  </span>
                </h1>
                <p className="font-body text-xs text-muted">
                  {isLoading
                    ? "Opening globe..."
                    : !data
                      ? "Globe data unavailable"
                      : isLive
                        ? "Today \u00b7 Live"
                        : "Yesterday \u00b7 Replay"}
                </p>
                {data && (
                  <LiveStatsBadge
                    playedToday={data?.live_count ?? 0}
                    hereNow={presence.lanes[selectedLane] ?? presence.total_here_now}
                    className="mt-1"
                  />
                )}
              </div>
            </div>

            {/* Live vs Replay Interactive Button (GL-08 / U0.15) */}
            {interactive && !!data?.arcs.length && (
              <button
                type="button"
                onClick={() => setReplayToken((n) => n + 1)}
                aria-label={isLive ? "Replay live globe tour" : "Replay yesterday's twins tour"}
                className="min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 rounded-pill border-[2px] border-ink shadow-sticker text-xs font-display font-extrabold bg-paper cursor-pointer active:translate-x-[1px] active:translate-y-[1px]"
              >
                <Repeat size={16} />
                Tour
              </button>
            )}
          </header>

          {/* Lane Filter Chips (P10R.04 / U0.09) */}
          <div
            className="flex shrink-0 items-center gap-2 overflow-x-auto pb-1 pr-1 [&>button]:shrink-0"
            role="group"
            aria-label="Filter globe by lane"
          >
            {openLanes.map((lane) => {
              const active = selectedLane === lane.slug;
              return (
                <button
                  key={lane.slug}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setSelectedLane(lane.slug);
                    setShowAnswerMap(false);
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-pill border-[2px] border-ink font-display text-xs font-extrabold cursor-pointer transition-transform ${
                    active
                      ? "bg-violet text-paper shadow-sticker-flat"
                      : "bg-paper text-ink shadow-sticker"
                  }`}
                >
                  {lane.label}
                </button>
              );
            })}

            {/* NX-16b: World's Answer Map Toggle */}
            <button
              type="button"
              aria-pressed={showAnswerMap}
              onClick={() => setShowAnswerMap((v) => !v)}
              className={`min-h-[44px] px-4 py-2 rounded-pill border-[2px] border-ink font-display text-xs font-extrabold cursor-pointer transition-transform ml-auto ${
                showAnswerMap
                  ? "bg-sun text-ink shadow-sticker-flat"
                  : "bg-paper text-ink shadow-sticker"
              }`}
            >
              Answer Map
            </button>
          </div>

          {/* NX-16b: World's Answer Map (k >= 20 regions) */}
          {showAnswerMap && (
            <div className="answer-panel max-h-[32svh] overflow-auto p-3 rounded-l bg-paper border-[2px] border-ink shadow-sticker space-y-2">
              <div className="flex items-center justify-between text-xs font-display font-extrabold text-ink">
                <span>Yesterday &middot; Question 1</span>
                <span className="text-[11px] text-muted">20+ players per region</span>
              </div>
              {question && <p className="text-sm font-bold break-words">{question}</p>}
              {answerMapRegions.length === 0 ? (
                <p className="text-xs font-body text-muted">
                  {answerStatus || "No regional results available for this lane yet."}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {answerMapRegions.map((r) => (
                    <span
                      key={r.region}
                      className="max-w-full break-words px-3 py-1 rounded-m bg-sun/60 border-[1.5px] border-ink text-xs font-display font-bold text-ink"
                    >
                      {r.region}: {r.top_label} ({r.top_pct}%)
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div
            className={
              "relative min-h-[260px] " + (showAnswerMap ? "h-[min(60svh,100vw)]" : "flex-1")
            }
          >
            <TwinGlobeMap
              key={selectedLane}
              onSupport={support}
              className="absolute inset-0 h-full aspect-auto"
              arcs={data?.arcs || []}
              userOrbits={data?.user_orbits || []}
              lane={selectedLane}
              replayToken={replayToken}
              superTwinArcs={data?.super_twin_arcs || []}
              antiTwinArc={data?.anti_twin_arc ?? null}
              regionHeat={data?.region_heat || []}
              twinReveal={
                data?.twin_reveal
                  ? {
                      alias: data.twin_reveal.alias,
                      similarity: data.twin_reveal.similarity,
                      twinRegion: data.twin_reveal.twin_region,
                      twinCoords: data.twin_reveal.twin_coords,
                      meCoords: data.twin_reveal.me_coords,
                    }
                  : undefined
              }
            />
          </div>
        </section>
        <div className="space-y-4">
          {data && !data.arcs.length && (
            <p className="text-sm text-muted">
              No public routes yet. A line appears once at least 20 matches share a regional route.
            </p>
          )}
          {/* NX-17b: Yesterday's Pulse Strip */}
          {pulse && (pulse.twins_formed !== null || pulse.active_regions > 0) && (
            <div className="p-3 rounded-m bg-paper border-[2px] border-ink shadow-sticker-flat flex flex-wrap items-center justify-between gap-2 text-xs font-display font-bold">
              <span>Yesterday&apos;s Pulse:</span>
              <div className="flex flex-wrap gap-2">
                {pulse.twins_formed !== null && (
                  <span className="px-2.5 py-0.5 rounded-pill bg-mint/30 border border-ink">
                    {pulse.twins_formed} twins
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-pill bg-lavender border border-ink">
                  {pulse.active_regions} regions (k &ge; 20)
                </span>
                {pulse.busiest_pair && (
                  <span className="px-2.5 py-0.5 rounded-pill bg-sun border border-ink">
                    {pulse.busiest_pair.from_region} &harr; {pulse.busiest_pair.to_region}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* GL-11: Aggregated Twins Formed Counter (only shown when k >= 20) */}
          {data?.twins_formed_count != null && data.twins_formed_count >= 20 && (
            <div className="px-4 py-2 rounded-m bg-lavender border-[2px] border-ink text-xs font-display font-extrabold text-ink flex items-center justify-between">
              <span>
                {data.twins_formed_count.toLocaleString()} twins formed{" "}
                {data.twins_formed_window === "today" ? "today" : "yesterday"}
              </span>
              <span className="text-[11px] font-body text-muted">Aggregated (k &ge; 20)</span>
            </div>
          )}

          {/* Status Callout */}
          <div className="p-4 rounded-l bg-paper border-[2.5px] border-ink shadow-card flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <span className="text-[11px] font-display font-bold text-muted uppercase tracking-wider block">
                {data?.mode === "live" ? "Current Atmosphere" : "Globe status"}
              </span>
              <p className="font-display text-xs font-extrabold text-ink break-words">
                {data?.status_text ||
                  (isLoading ? "Connecting..." : "No data available. Retrying automatically.")}
              </p>
            </div>

            {data?.user_orbits && data.user_orbits.length > 0 ? (
              <Link
                href="/orbit"
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-pill bg-violet text-paper border-[1.5px] border-ink font-display text-xs font-bold shadow-sticker-flat flex-shrink-0"
              >
                <Heart className="w-3.5 h-3.5 fill-sun stroke-sun" />
                <span>{data.user_orbits.length} Active Orbit</span>
              </Link>
            ) : (
              <Link
                href="/orbit"
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-pill bg-cream border-[1.5px] border-ink font-display text-xs font-bold text-ink shadow-sticker-flat flex-shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-coral" />
                <span>View Orbits</span>
              </Link>
            )}
          </div>

          {weekend && (
            <section className="p-5 rounded-l bg-paper space-y-3">
              <p className="text-sm font-bold text-muted">
                Weekend forecast &middot; {weekend.date} &middot; All lanes
              </p>
              <h2 className="font-display text-xl font-bold">{weekend.prompt}</h2>
              <div className="rounded-pill bg-mint h-3 overflow-hidden" aria-hidden>
                <div className="h-full bg-violet" style={{ width: weekend.percent + "%" }} />
              </div>
              <div className="flex justify-between gap-4 font-bold">
                <span>
                  {weekend.left} {weekend.percent}%
                </span>
                <span>
                  {weekend.right} {100 - weekend.percent}%
                </span>
              </div>
            </section>
          )}
          {/* Legend */}
          <div className="p-4 rounded-l bg-cream border-[1.5px] border-ink grid grid-cols-2 gap-3 text-xs font-display font-bold">
            <div className="flex items-center gap-2">
              <div className="w-6 h-0 border-t-2 border-dashed border-ink" />
              <span className="text-muted">Twin Matches (k &ge; 20)</span>
            </div>

            <div className="flex items-center gap-2">
              <div className="w-6 h-1 rounded-pill bg-violet border border-ink" />
              <span className="text-ink">Your Active Orbits</span>
            </div>
          </div>
        </div>
      </main>
    </Page>
  );
}
