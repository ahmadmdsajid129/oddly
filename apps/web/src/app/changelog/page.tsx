"use client";

import React from "react";
import Link from "next/link";
import { InfoHeader } from "@/components/ui/InfoHeader";
import { ArrowLeft, Sparkles, ExternalLink } from "lucide-react";
import { Page } from "@/components/ui/AppShell";

const CHANGELOG_ENTRIES = [
  {
    date: "2026-12-19",
    title: "Your personal workshop",
    items: [
      "Create your own sticker avatar and unlock accessories through secret achievements.",
      "Guess one of your earlier answers each week and seal private 30-day time capsules.",
      "Illustrated mobile navigation and refreshed information pages.",
    ],
  },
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
      <Page variant="fluid" className="flex-1 max-w-3xl mx-auto space-y-6">
        <InfoHeader title="What's New" kind="history" />
        <Link
          href="/numbers"
          className="inline-flex items-center gap-2 min-h-11 rounded-m border-2 border-ink bg-sun shadow-sticker sticker-press px-3 font-display font-bold"
        >
          Public numbers <ExternalLink size={16} />
        </Link>

        <div className="space-y-4">
          {CHANGELOG_ENTRIES.map((entry) => (
            <article
              key={entry.date}
              className="p-5 sm:p-6 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker space-y-3"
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
