"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft, Sparkles, ExternalLink } from "lucide-react";
import { TopBar, Page } from "@/components/ui/AppShell";

const CHANGELOG_ENTRIES = [
  {
    date: "2026-12-15",
    title: "Overlap Design Language & Live Counts",
    items: [
      "Whole-app Overlap visual redesign with floating mobile dock, desktop rail, and OverlapMeter.",
      "Honest D10 live counts (`played today` and `here now`), server-synced countdowns, and public `/numbers`.",
      "Match integrity Merkle receipts, privacy receipts in `/me`, and desktop keyboard shortcuts.",
    ],
  },
  {
    date: "2026-12-14",
    title: "3D Twin Globe & Replay Tour",
    items: [
      "Interactive 3D WebGL Twin Globe with day/night shading, star-field, and Replay tour.",
      "World's answer map and Yesterday's pulse strip (k >= 20 aggregates only).",
    ],
  },
];

export default function ChangelogPage() {
  return (
    <main className="min-h-screen flex flex-col">
      <TopBar />
      <Page variant="fluid" className="flex-1 max-w-3xl mx-auto space-y-6">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/me"
              className="min-w-[44px] min-h-[44px] rounded-pill bg-paper border border-ink/12 flex items-center justify-center text-ink"
              aria-label="Back to Me"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <h1 className="font-display text-display-m font-extrabold text-ink">
                What&apos;s New
              </h1>
              <p className="font-body text-xs text-muted">
                Recent shipped updates &amp; public roadmap
              </p>
            </div>
          </div>

          <Link
            href="/numbers"
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-pill bg-lavender/70 border border-ink/12 text-xs font-display font-bold text-ink"
          >
            <span>Public Numbers</span>
            <ExternalLink className="w-3.5 h-3.5 text-violet" />
          </Link>
        </header>

        <div className="space-y-4">
          {CHANGELOG_ENTRIES.map((entry) => (
            <article
              key={entry.date}
              className="p-5 sm:p-6 rounded-[28px] bg-paper/90 border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-lg font-extrabold text-ink flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet" />
                  <span>{entry.title}</span>
                </h2>
                <span className="font-mono text-xs text-muted">{entry.date}</span>
              </div>
              <ul className="list-disc pl-5 space-y-1.5 text-sm font-body text-muted">
                {entry.items.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </Page>
    </main>
  );
}

