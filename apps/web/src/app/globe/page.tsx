"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Radio, Repeat, Sparkles, Heart } from "lucide-react";
import { TwinGlobeMap } from "@/components/globe/TwinGlobeMap";
import { Button } from "@/components/ui/Button";
import { Page } from "@/components/ui/AppShell";
import { LiveStatsBadge } from "@/components/ui/LiveStatsBadge";
import { usePresence } from "@/lib/use-presence";
import { api } from "@/lib/api";
import type { GlobeResponse } from "@oddly/api-client";

export default function TwinGlobePage() {
  const [weekend,setWeekend]=useState<{date:string;prompt:string;left:string;right:string;percent:number}|null>(null);
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/v1/discovery/weekend",{signal:controller.signal}).then(r=>r.ok?r.json():null).then(r=>setWeekend(r?.event??null)).catch(()=>{});
    return ()=>controller.abort();
  },[]);
  const [data, setData] = useState<GlobeResponse | null>(null);
  const [selectedLane, setSelectedLane] = useState<string>("everyday");
  const [openLanes, setOpenLanes] = useState<Array<{ slug: string; label: string }>>([
    { slug: "everyday", label: "Everyday" },
    { slug: "memes", label: "Memes" },
  ]);
  const [activeMode, setActiveMode] = useState<"live" | "replay">("live");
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
    const fetchGlobe = async () => {
      try {
        const res = await api.globe.get(selectedLane);
        if (isMounted && res && res.ok) {
          setData(res);
          setActiveMode(res.mode);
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

    // NX-16b: Fetch World's Answer Map when toggled
    if (showAnswerMap) {
      fetch(`/v1/globe/answer-map?lane=${encodeURIComponent(selectedLane)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (isMounted && d?.ok) setAnswerMapRegions(d.regions || []);
        })
        .catch(() => {});
    }

    // Refresh every 60s
    const timer = setInterval(fetchGlobe, 60000);
    return () => {
      isMounted = false;
      clearInterval(timer);
    };
  }, [selectedLane, showAnswerMap]);

  const isLive = data?.mode === "live";

  return (
    <Page variant="bleed" lane={selectedLane}>
      <main className="min-h-screen text-ink p-4 sm:p-6 max-w-[1440px] mx-auto pb-8 select-none">
        {/* Header */}
        <header className="flex items-center justify-between py-2 mb-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-pill bg-paper border border-ink/15 shadow-[0_10px_24px_-14px_rgba(20,18,58,0.24)] flex items-center justify-center text-ink"
              aria-label="Back to home"
            >
              <ArrowLeft className="w-4 h-4 stroke-[2.2]" />
            </Link>
          <div>
            <h1 className="font-display text-display-m font-extrabold text-ink leading-tight">
              Twin Globe
            </h1>
            <p className="font-body text-xs text-muted">
              Live arcs between stranger twins forming across the world
            </p>
            <LiveStatsBadge
              playedToday={data?.twins_formed_count ? data.twins_formed_count * 2 : 0}
              hereNow={presence.lanes[selectedLane] ?? presence.total_here_now}
              className="mt-1"
            />
          </div>
        </div>

        {/* Live vs Replay Interactive Button (GL-08 / U0.15) */}
        <button
          type="button"
          onClick={() => setReplayToken((n) => n + 1)}
          aria-label={isLive ? "Replay live globe tour" : "Replay yesterday's twins tour"}
          className="min-h-[44px] flex items-center gap-1.5 px-3 py-1.5 rounded-pill border-[2px] border-ink shadow-sticker text-xs font-display font-extrabold bg-paper cursor-pointer active:translate-x-[1px] active:translate-y-[1px]"
        >
          {isLive ? (
            <span className="flex items-center gap-1.5 text-ink">
              <span className="w-2.5 h-2.5 rounded-pill bg-mint border border-ink animate-pulse" />
              <span>Live</span>
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-ink">
              <Repeat className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Replay</span>
            </span>
          )}
        </button>
      </header>

      {/* Lane Filter Chips (P10R.04 / U0.09) */}
      <div className="flex flex-wrap items-center gap-2 mb-4" role="tablist" aria-label="Filter globe by lane">
        {openLanes.map((lane) => {
          const active = selectedLane === lane.slug;
          return (
            <button
              key={lane.slug}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedLane(lane.slug)}
              className={`min-h-[44px] px-4 py-2 rounded-pill border-[2px] border-ink font-display text-xs font-extrabold cursor-pointer transition-transform ${
                active ? "bg-violet text-paper shadow-sticker-flat" : "bg-paper text-ink shadow-sticker"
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
            showAnswerMap ? "bg-sun text-ink shadow-sticker-flat" : "bg-paper text-ink shadow-sticker"
          }`}
        >
          Answer Map
        </button>
      </div>

      {/* Main Map View */}
      <div className="space-y-4">
        <TwinGlobeMap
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

        {/* NX-16b: World's Answer Map (k >= 20 regions) */}
        {showAnswerMap && (
          <div className="p-4 rounded-l bg-paper border-[2px] border-ink shadow-sticker space-y-2">
            <div className="flex items-center justify-between text-xs font-display font-extrabold text-ink">
              <span>World&apos;s Answer Map (Yesterday)</span>
              <span className="text-[11px] text-muted">k &ge; 20 regions only</span>
            </div>
            {answerMapRegions.length === 0 ? (
              <p className="text-xs font-body text-muted">
                No regions reached the k &ge; 20 threshold yesterday in this lane.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {answerMapRegions.map((r) => (
                  <span
                    key={r.region}
                    className="px-3 py-1 rounded-pill bg-sun/60 border-[1.5px] border-ink text-xs font-display font-bold text-ink"
                  >
                    {r.region}: {r.top_label} ({r.top_pct}%)
                  </span>
                ))}
              </div>
            )}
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
        <div className="p-4 rounded-l bg-paper border-[2.5px] border-ink shadow-card flex items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <span className="text-[11px] font-display font-bold text-muted uppercase tracking-wider block">
              {data?.mode === "live" ? "Current Atmosphere" : "Honest Mode Notice"}
            </span>
            <p className="font-display text-xs font-extrabold text-ink truncate">
              {data?.status_text || "Connecting to global network..."}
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

        {weekend&&<section className="p-5 rounded-l bg-paper space-y-3">
          <p className="text-sm font-bold text-muted">Weekend forecast &middot; {weekend.date} &middot; All lanes</p>
          <h2 className="font-display text-xl font-bold">{weekend.prompt}</h2>
          <div className="rounded-pill bg-mint h-3 overflow-hidden" aria-hidden><div className="h-full bg-violet" style={{width:weekend.percent+"%"}}/></div>
          <div className="flex justify-between gap-4 font-bold"><span>{weekend.left} {weekend.percent}%</span><span>{weekend.right} {100-weekend.percent}%</span></div>
        </section>}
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

