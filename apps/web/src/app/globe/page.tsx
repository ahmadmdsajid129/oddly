"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { ArrowLeft, Sparkles, Heart } from "lucide-react";
import { World } from "@/components/globe/World";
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
  const [isLoading, setIsLoading] = useState(true);
  const presence = usePresence(selectedLane);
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
  const isLive = data?.mode === "live";

  return (
    <Page variant="bleed" lane={selectedLane}>
      <main className="text-ink px-3 py-3 sm:px-5 lg:px-6 max-w-[1440px] mx-auto space-y-4">
        <section className="flex flex-col gap-3 min-w-0 lg:h-[calc(100svh-2rem)] lg:max-h-[960px] lg:min-h-[490px]">
          <header className="grid grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
            <Link
              href="/"
              aria-label="Back to home"
              className="flex items-center justify-center size-11 bg-paper rounded-m border-[2.5px] border-ink shadow-sticker sticker-press"
            >
              <ArrowLeft size={19} />
            </Link>
            <h1 className="flex gap-2 items-center font-display text-base min-[375px]:text-xl sm:text-2xl font-extrabold leading-tight">
              <DeskSketch kind="globe" className="hidden min-[375px]:block size-7 sm:size-10" />
              Twin Globe
            </h1>
            <select
              aria-label="Globe lane"
              className="max-w-[28vw] min-h-[44px] min-w-[44px] bg-sun px-2 rounded-m border-[2.5px] border-ink shadow-sticker font-display font-bold text-xs sm:text-sm"
              value={selectedLane}
              onChange={(e) => setSelectedLane(e.target.value)}
            >
              {openLanes.map((l) => (
                <option key={l.slug} value={l.slug}>
                  {l.label}
                </option>
              ))}
            </select>
            <div className="col-span-3 flex flex-wrap justify-between items-center gap-x-2 text-xs text-muted font-bold px-1 pt-1">
              <span>
                {isLoading
                  ? "Opening globe..."
                  : !data
                    ? "Globe unavailable"
                    : isLive
                      ? "Live today"
                      : "Yesterday's replay"}
              </span>
              {data && (
                <LiveStatsBadge
                  playedToday={data.live_count}
                  hereNow={presence.lanes[selectedLane] ?? presence.total_here_now}
                />
              )}
            </div>
          </header>
          <World key={selectedLane} lane={selectedLane} data={data} />
        </section>
        <div className="space-y-4">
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
                  {pulse.active_regions} regions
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
          {data?.twins_formed_count != null && (
            <div className="px-4 py-2 rounded-m bg-lavender border-[2px] border-ink text-xs font-display font-extrabold text-ink flex items-center justify-between">
              <span>
                {data.twins_formed_count.toLocaleString()} twins formed{" "}
                {data.twins_formed_window === "today" ? "today" : "yesterday"}
              </span>
              <span className="text-[11px] font-body text-muted">Grouped for privacy</span>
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
              <span className="text-muted">Twin Matches</span>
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
