"use client";

import React, { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { BrandMark, fireConfetti } from "@/components/icons";
import { Atmosphere } from "@/components/ui/Atmosphere";
import { Button } from "@/components/ui/Button";
import { FlipCard, type LaneInfo } from "@/components/share/FlipCard";
import { OverlapMeter } from "@/components/ui/OverlapMeter";
import { LaneChip } from "@/components/lanes/LaneChip";
import { feedback } from "@/lib/feedback";
import { formatTieGroupBadge } from "@/lib/tie-group";
import { Share2, ArrowRight, ChevronDown, ChevronUp, Users, CheckCircle } from "lucide-react";

export interface TwinMatchData {
  matched_picks: number;
  total_picks?: number;
  dice_coefficient: number;
  twin_location?: string;
  twin_age_band?: string;
  tier?: string;
  rarity_text?: string;
  is_provisional: boolean;
  total_players_today?: number;
  tie_group_size?: number;
  is_mutual?: boolean;
  tie_break_reason?: string;
  history_days?: number;
  why_you_two?: Array<{
    question_id: string;
    value: unknown;
    rarity_percent: number;
  }>;
  pick_matches?: Array<{
    question_number: number;
    label: string;
    matched: boolean;
  }>;
}

interface TwinRevealScreenProps {
  activities?: React.ReactNode;
  match: TwinMatchData;
  oddnessTier?: string;
  lane?: LaneInfo;
  onSeeOddness: () => void;
  onShare?: () => void;
  onClose?: () => void;
}

export function TwinRevealScreen({
  activities,
  match,
  oddnessTier,
  lane,
  onSeeOddness,
  onShare,
  onClose,
}: TwinRevealScreenProps) {
  const shouldReduceMotion = useReducedMotion();
  const [isWhyOpen, setIsWhyOpen] = useState(false);
  const closest = match.is_provisional || !match.is_mutual;
  const nextPanel = React.useRef<HTMLElement>(null);
  const matchedPicks = match.matched_picks ?? 0;
  const totalPicks = match.total_picks ?? 5;
  const targetSimilarityPct = Math.round((match.dice_coefficient ?? 0) * 100);
  const [animatedSimPct, setAnimatedSimPct] = useState(
    shouldReduceMotion ? targetSimilarityPct : 0
  );

  useEffect(() => {
    if (shouldReduceMotion) {
      setAnimatedSimPct(targetSimilarityPct);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const duration = 700;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedSimPct(Math.round(eased * targetSimilarityPct));
      if (progress < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [targetSimilarityPct, shouldReduceMotion]);

  // Never derive Oddness tier from matchedPicks (Rule 36 / P5.05)
  const tier = match.tier || oddnessTier;

  // Confetti trigger - Section 10: Mythic (24 particles), Rare (8 particles)
  useEffect(() => {
    if (shouldReduceMotion) return;

    const timer = setTimeout(() => {
      if (tier === "Mythic" || matchedPicks >= 4) {
        fireConfetti();
      }
    }, 700);

    return () => clearTimeout(timer);
  }, [tier, matchedPicks, shouldReduceMotion]);

  const rarityText =
    match.rarity_text ||
    (matchedPicks === 5
      ? "You matched all five picks."
      : "A unique connection found in today's drop.");

  return (
    <div
      data-testid="twin-reveal-card"
      className="min-h-screen p-4 sm:p-6 relative select-none bg-cream"
    >
      <Atmosphere />

      {/* Screen Reader Announcement */}
      <div aria-live="polite" className="sr-only">
        {closest ? "Closest so far." : "Twin found."} You matched {matchedPicks} of {totalPicks}{" "}
        picks{match.twin_location ? ` with someone in ${match.twin_location}` : ""}.
      </div>

      {/* Header Bar */}
      <header className="relative z-20 flex items-center justify-between w-full max-w-5xl mx-auto pb-2">
        <div className="flex items-center gap-2">
          <BrandMark size={32} />
          <span className="font-display text-xl font-extrabold text-ink">oddly</span>
          {lane && (
            <LaneChip
              name={lane.name}
              slug={lane.slug}
              accent={lane.accent || "lavender"}
              iconKey={lane.iconKey}
              size="sm"
            />
          )}
        </div>

        {onClose && <Button variant="close" onClick={onClose} aria-label="Close" />}
      </header>

      {/* Centerpiece: Hero Flip Share Card */}
      <div className="relative z-20 max-w-5xl mx-auto grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] items-start">
        <main className="w-full min-w-0 flex flex-col items-center text-center gap-2 py-2">
          <div className="flex items-center justify-center gap-4">
            <div className="text-left space-y-1">
              <span className="font-display text-xs font-bold uppercase tracking-wider text-violet px-3 py-1 bg-lavender rounded-pill border-[1.5px] border-ink">
                {match.is_provisional ? "Daily Drop" : "Pairing complete"}
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-ink pt-1">
                {closest ? "Closest so far" : "Your mutual Twin"}
              </h1>
            </div>
            {/* Stage DS1: Signature OverlapMeter + Animated Similarity */}
            <div className="flex flex-col items-center gap-1.5 pt-1">
              <OverlapMeter
                similarity={match.dice_coefficient ?? 0}
                size="sm"
                animate
                showLabel={false}
              />
              <p className="font-display text-lg font-extrabold text-violet tabular-nums">
                {animatedSimPct}% Match
              </p>
            </div>
          </div>

          {activities && (
            <Button
              className="lg:hidden w-full"
              onClick={() => {
                nextPanel.current?.focus({ preventScroll: true });
                nextPanel.current?.scrollIntoView({
                  behavior: shouldReduceMotion ? "instant" : "smooth",
                  block: "start",
                });
              }}
            >
              {closest ? "Play the sixth question & more" : "Keep your Twin & play"} ↓
            </Button>
          )}
          {/* NX-06: Side-by-side Shared Answers Preview */}
          {match.pick_matches && match.pick_matches.length > 0 && (
            <div className="w-full grid grid-cols-5 gap-1.5 px-1" aria-label="Shared answers">
              {match.pick_matches.slice(0, 5).map((pm) => (
                <div
                  key={pm.question_number}
                  className={`px-1.5 py-1 rounded-m border-[1.5px] border-ink text-[10px] font-display font-bold truncate ${
                    pm.matched ? "bg-mint text-ink" : "bg-paper text-muted"
                  }`}
                  title={pm.label}
                >
                  Q{pm.question_number} {pm.matched ? "✓" : "·"}
                </div>
              ))}
            </div>
          )}

          {/* The Hero Flippable Sticker Card */}
          <FlipCard
            matchedPicks={matchedPicks}
            totalPicks={totalPicks}
            tier={tier}
            lane={lane}
            location={match.twin_location ? `Stranger in ${match.twin_location}` : "Region hidden"}
            rarityText={rarityText}
            pickMatches={match.pick_matches}
            autoFlip={!shouldReduceMotion}
          />

          {/* Stage L3 (Phase 10N): Honest Group Size, Age Band & Mutual Pairing Badges */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {match.twin_age_band && (
              <span
                data-testid="badge-twin-age-band"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-pill bg-paper text-ink font-display text-xs font-bold border-[1.5px] border-ink shadow-sticker-flat"
              >
                <span>Age {match.twin_age_band}</span>
              </span>
            )}

            {match.is_mutual && !closest && (
              <span
                data-testid="badge-mutual-twin"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-pill bg-mint text-ink font-display text-xs font-bold border-[1.5px] border-ink shadow-sticker-flat"
              >
                <CheckCircle className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Mutual Twin</span>
              </span>
            )}

            {(() => {
              const tieBadge = formatTieGroupBadge(match.tie_group_size, match.total_players_today);
              if (!closest && tieBadge?.kind === "closest") return null;
              if (!tieBadge) return null;
              const bgClass = tieBadge.kind === "closest" ? "bg-sun" : "bg-lavender";
              return (
                <span
                  data-testid={tieBadge.testId}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-pill ${bgClass} text-ink font-display text-xs font-bold border-[1.5px] border-ink shadow-sticker-flat`}
                >
                  <Users className="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>{tieBadge.label}</span>
                </span>
              );
            })()}
          </div>

          {/* Stage L3: "Why you two?" Accordion */}
          {match.why_you_two && match.why_you_two.length > 0 && (
            <div
              data-testid="accordion-why-you-two"
              className="w-full max-w-sm text-left bg-paper rounded-m border-[2px] border-ink shadow-card p-3 space-y-2 mt-2"
            >
              <button
                type="button"
                onClick={() => {
                  feedback.triggerHaptic("select");
                  setIsWhyOpen((prev) => !prev);
                }}
                className="w-full flex items-center justify-between text-left font-display text-xs font-extrabold text-ink select-none cursor-pointer"
                aria-expanded={isWhyOpen}
              >
                <span className="flex items-center gap-1.5">
                  <span>Why you two?</span>
                  <span className="text-[10px] text-muted font-normal">
                    (rarest shared answers)
                  </span>
                </span>
                {isWhyOpen ? (
                  <ChevronUp className="w-4 h-4 stroke-[2.5]" />
                ) : (
                  <ChevronDown className="w-4 h-4 stroke-[2.5]" />
                )}
              </button>

              {isWhyOpen && (
                <div className="space-y-2 pt-2 border-t-[1.5px] border-ink/20">
                  {match.why_you_two.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-2 p-2 rounded-s bg-cream border-[1.5px] border-ink text-xs"
                    >
                      <span className="font-body text-ink truncate max-w-[190px]">
                        {Array.isArray(item.value) ? item.value.join(", ") : String(item.value)}
                      </span>
                      <span className="px-2 py-0.5 rounded-pill bg-lavender border-[1px] border-ink text-[10px] font-display font-bold text-violet shrink-0">
                        Picked by {item.rarity_percent}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>

        <motion.section
          ref={nextPanel}
          tabIndex={-1}
          aria-label="Next moves"
          initial={shouldReduceMotion ? false : { y: 18, rotate: 1.5 }}
          animate={{ y: 0, rotate: 0 }}
          transition={{ duration: shouldReduceMotion ? 0 : 0.38, delay: shouldReduceMotion ? 0 : 0.35 }}
          className="w-full min-w-0 mx-auto scroll-mt-4 bg-paper border-[2.5px] border-ink rounded-l shadow-sticker p-4 sm:p-6 space-y-4"
        >
          <div className="flex items-center gap-2 font-display font-bold text-sm">
            <span className="bg-mint text-ink rounded-pill px-3 py-1">
              {matchedPicks} / {totalPicks} shared
            </span>
            <span>
              {match.is_provisional
                ? "Keep opens after mutual pairing"
                : match.is_mutual
                  ? "Pair locked"
                  : "Closest match only"}
            </span>
          </div>
          {activities}
          {/* Bottom CTAs: See Oddness (Primary) & Share (Secondary) */}
          <footer className="grid sm:grid-cols-2 gap-3 border-t border-dashed border-ink pt-4">
            <Button variant="primary" size="lg" className="w-full" onClick={onSeeOddness}>
              <span>See how odd you are</span>
              <ArrowRight className="w-5 h-5 stroke-[2.5]" />
            </Button>

            {onShare && (
              <Button variant="secondary" size="md" className="w-full" onClick={onShare}>
                <Share2 className="w-4 h-4 stroke-[2.5]" />
                <span>Share your card</span>
              </Button>
            )}
          </footer>
        </motion.section>
      </div>
    </div>
  );
}
