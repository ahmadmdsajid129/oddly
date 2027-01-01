"use client";

import React, { useState, useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { TierBadge } from "@/components/ui/Card";
import { OverlapMeter } from "@/components/ui/OverlapMeter";
import { LaneChip } from "@/components/lanes/LaneChip";
import { ShareSheet } from "@/components/share/ShareSheet";
import { DropOutcome } from "@/components/play/DropOutcome";
import type { ResultResponse } from "@oddly/api-client";
import { formatTieGroupBadge } from "@/lib/tie-group";
import { api } from "@/lib/api";
import type { BonusQuestionDto, BonusResultResponse } from "@oddly/api-client";
import {
  ArrowLeft,
  Share2,
  Users,
  CheckCircle,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Compass,
  History,
} from "lucide-react";

function cn(...inputs: (string | undefined | null | false)[]) {
  return inputs.filter(Boolean).join(" ");
}

interface WhyItem {
  question_id: string;
  value: unknown;
  rarity_percent: number;
}

export default function ResultLaneDatePage() {
  const router = useRouter();
  const params = useParams();
  const lane = (params?.lane as string) || "everyday";
  const date = (params?.date as string) || new Date().toISOString().slice(0, 10);

  const [isWhyOpen, setIsWhyOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [bonusRoundId, setBonusRoundId] = useState<string | null>(null);
  const [bonusQuestions, setBonusQuestions] = useState<BonusQuestionDto[]>([]);
  const [bonusAnswers, setBonusAnswers] = useState<Record<string, string>>({});
  const [bonusSubmitted, setBonusSubmitted] = useState(false);
  const [bonusResult, setBonusResult] = useState<BonusResultResponse | null>(null);

  const [stored, setStored] = useState<ResultResponse | null>(null);
  const [isLoadingFallback, setIsLoadingFallback] = useState(true);
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setStored(null);
    setIsLoadingFallback(true);

    async function load() {
      try {
        const history = await api.history.get({ lane, date, limit: 10 });
        const entry = history.items.find((item) => item.dropDate === date && item.laneSlug === lane);
        if (!active || !entry) return;
        const result = await api.results.get(entry.dropId);
        if (!active) return;
        setStored(result);
        if (result.match_status === "waiting") timer = setTimeout(load, 60000);
      } catch {
        // A previous matching state must never be used to fill a failed request.
      } finally {
        if (active) setIsLoadingFallback(false);
      }
    }
    void load();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [lane, date]);

  const isMemes = lane.toLowerCase() === "memes";
  const laneDisplayName = isMemes ? "Memes" : "Everyday";

  useEffect(() => {
    const dropId = stored?.drop_id;
    if (!dropId || stored?.match_status !== "locked") return;
    let active = true;
    api.bonus
      .get(dropId)
      .then((res) => {
        if (!active || !res.ok || !res.available || !res.round_id) return;
        setBonusRoundId(res.round_id);
        setBonusQuestions(res.questions ?? []);
        setBonusSubmitted(Boolean(res.has_submitted));
        if (res.has_submitted) {
          api.bonus
            .getResult(res.round_id)
            .then((r) => {
              if (active && r.ok) setBonusResult(r);
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [stored?.drop_id, stored?.match_status]);

  const handleSubmitBonus = async () => {
    if (!bonusRoundId) return;
    try {
      const res = await api.bonus.submitAnswers(bonusRoundId, bonusAnswers);
      if (res.ok) {
        setBonusSubmitted(true);
        const r = await api.bonus.getResult(bonusRoundId).catch(() => null);
        if (r?.ok) setBonusResult(r);
      }
    } catch {
      // ignore
    }
  };

  if (!stored) {
    if (isLoadingFallback) {
      return (
        <main className="min-h-screen bg-cream text-ink flex flex-col p-4 sm:p-6 max-w-xl mx-auto pb-16">
          <div className="p-6 rounded-l bg-paper border-[2.5px] border-ink shadow-card text-center">
            <p className="font-display text-sm font-bold text-muted">
              Loading your {laneDisplayName} result...
            </p>
          </div>
        </main>
      );
    }
    return (
      <main className="min-h-screen bg-transparent text-ink flex flex-col p-4 sm:p-6 max-w-2xl mx-auto pb-16">
        <header className="flex items-center justify-between py-2 mb-6">
          <Button variant="secondary" size="sm" onClick={() => router.push("/")}>
            <ArrowLeft className="w-4 h-4 stroke-[2]" />
            <span>Lanes</span>
          </Button>
          <LaneChip name={laneDisplayName} slug={lane} accent={isMemes ? "sun" : "violet"} />
          <div className="w-12" />
        </header>
        <div className="p-6 rounded-[28px] bg-paper/90 backdrop-blur-sm border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] text-center space-y-3">
          <h2 className="font-display text-display-m font-extrabold text-ink">
            No {laneDisplayName} result yet
          </h2>
          <p className="font-body text-body-s text-muted">
            Play today&apos;s five questions in {laneDisplayName} to see your real twin and oddness score.
          </p>
          <Button variant="primary" size="md" onClick={() => router.push("/")}>
            Go to Lanes
          </Button>
        </div>
      </main>
    );
  }

  if (stored.match_status !== "locked" || !stored.match) {
    return (
      <main className="mx-auto max-w-2xl p-5">
        <DropOutcome status={stored.match_status === "unmatched" ? "unmatched" : "waiting"} />
      </main>
    );
  }

  const oddness = stored.oddness ?? null;
  const match = stored.match;
  const matchedPicks = match?.matched_picks ?? (match?.similarity_score != null ? Math.round(match.similarity_score * 5) : null);
  const likenessPct = match?.similarity_score != null ? Math.round(match.similarity_score * 100) : null;

  return (
    <main className="min-h-screen bg-transparent text-ink flex flex-col p-4 sm:p-6 max-w-2xl mx-auto pb-16">
      {/* Header */}
      <header className="flex items-center justify-between py-2 mb-4">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => router.push("/")}
        >
          <ArrowLeft className="w-4 h-4 stroke-[2]" />
          <span>Lanes</span>
        </Button>

        <div className="flex items-center gap-2">
          <LaneChip
            name={laneDisplayName}
            slug={lane}
            accent={isMemes ? "sun" : "violet"}
          />
          <span className="font-mono text-xs font-bold text-muted">{date}</span>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => setIsShareOpen(true)}
          className="p-2"
          title="Share"
          aria-label="Share result"
        >
          <Share2 className="w-4 h-4 stroke-[2]" />
        </Button>
      </header>

      <div className="space-y-4">
        {/* Oddness Summary Banner */}
        <div className="p-4 rounded-[20px] bg-paper/90 backdrop-blur-sm border-[1.5px] border-ink/12 shadow-[0_12px_28px_-16px_rgba(20,18,58,0.22)] flex items-center justify-between">
          <div className="space-y-0.5">
            <span className="text-[11px] font-display font-extrabold text-muted uppercase tracking-wider">
              Today&apos;s Oddness
            </span>
            <div className="font-display text-display-m font-extrabold text-ink flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-violet stroke-[2]" />
              <span>
                {oddness?.percentile != null ? `${oddness.percentile}% Odd` : "Early pool"}
              </span>
            </div>
          </div>
          {oddness?.tier && <TierBadge tier={oddness.tier} />}
        </div>

        {/* Twin Reveal Card */}
        <div className="p-6 rounded-[28px] bg-paper/90 backdrop-blur-sm border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] text-center space-y-4">
          {match?.similarity_score != null && (
            <div className="flex justify-center pt-1">
              <OverlapMeter similarity={match.similarity_score} size="lg" animate />
            </div>
          )}
          <div className="space-y-1">
            <span className="text-[11px] font-display font-extrabold text-muted uppercase tracking-wider">
              {laneDisplayName} Twin Match
            </span>
            <h2 className="font-display text-display-l font-extrabold text-ink">
              {likenessPct != null ? `${likenessPct}% Aligned` : "Waiting for pool"}
            </h2>
            {matchedPicks != null && (
              <p className="font-body text-body-s text-muted">
                {matchedPicks} of 5 instincts mirrored exactly today
              </p>
            )}
          </div>

          {/* Badges Strip */}
          {match && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {match.is_mutual && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-pill bg-mint/30 text-ink font-display text-xs font-bold border-[1.5px] border-mint/45">
                  <CheckCircle className="w-3.5 h-3.5 stroke-[2]" />
                  <span>Mutual Twin</span>
                </span>
              )}

              {(() => {
                const tieBadge = formatTieGroupBadge(match.tie_group_size, match.total_players_today);
                if (!tieBadge) return null;
                const bgClass = tieBadge.kind === "closest" ? "bg-sun/50" : "bg-lavender";
                return (
                  <span
                    data-testid={tieBadge.testId}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-pill ${bgClass} text-ink font-display text-xs font-bold border-[1.5px] border-ink/12`}
                  >
                    <Users className="w-3.5 h-3.5 stroke-[2]" />
                    <span>{tieBadge.label}</span>
                  </span>
                );
              })()}
            </div>
          )}

          {/* Why you two? Accordion */}
          {match?.why_you_two && match.why_you_two.length > 0 && (
            <div className="w-full text-left bg-cream/80 rounded-[20px] border-[1.5px] border-ink/12 p-3 space-y-2 mt-2">
              <button
                type="button"
                onClick={() => setIsWhyOpen((prev) => !prev)}
                className="min-h-[44px] w-full flex items-center justify-between text-left font-display text-xs font-extrabold text-ink cursor-pointer"
              >
                <span>Why you two? (Rarest shared answers)</span>
                {isWhyOpen ? (
                  <ChevronUp className="w-4 h-4 stroke-[2]" />
                ) : (
                  <ChevronDown className="w-4 h-4 stroke-[2]" />
                )}
              </button>

              {isWhyOpen && (
                <div className="space-y-1.5 pt-2 border-t border-ink/12">
                  {match.why_you_two.map((item: WhyItem, idx: number) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2 rounded-[14px] bg-paper border-[1px] border-ink/12 text-xs"
                    >
                      <span className="font-body text-ink truncate max-w-[240px]">
                        {Array.isArray(item.value) ? item.value.join(", ") : String(item.value)}
                      </span>
                      <span className="px-2 py-0.5 rounded-pill bg-lavender border-[1px] border-ink/12 text-[10px] font-display font-bold text-violet shrink-0">
                        Picked by {item.rarity_percent}%
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Additive Bonus Round (only shown when tied group qualifies & feature flag enabled) */}
        {bonusRoundId && (
          <div className="p-4 rounded-[20px] bg-lavender/40 border-[1.5px] border-ink/12 shadow-[0_12px_28px_-16px_rgba(20,18,58,0.22)] space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-extrabold text-ink">
                Bonus Tie-Group Round (Additive)
              </h3>
              <span className="text-[11px] font-mono text-muted">Does not change locked twin</span>
            </div>

            {bonusSubmitted ? (
              bonusResult?.has_result ? (
                <p className="font-body text-caption text-ink">
                  Closest in your group: <strong>{bonusResult.bonus_matches ?? 0} of 3</strong> bonus instincts matched.
                </p>
              ) : (
                <p className="font-body text-caption text-muted">
                  Bonus answers saved! Waiting for enough participants in your tie group.
                </p>
              )
            ) : (
              <div className="space-y-3">
                {bonusQuestions.map((q) => (
                  <div key={q.id} className="space-y-1.5">
                    <p className="font-body text-xs font-bold text-ink">{q.prompt}</p>
                    <div className="grid grid-cols-2 gap-2">
                      {(["option_a", "option_b"] as const).map((optKey) => {
                        const label = q[optKey];
                        const val = optKey === "option_a" ? "A" : "B";
                        const selected = bonusAnswers[q.id] === val;
                        return (
                          <button
                            key={optKey}
                            type="button"
                            onClick={() => setBonusAnswers((prev) => ({ ...prev, [q.id]: val }))}
                            className={cn(
                              "p-2 rounded-s border-[2px] border-ink text-xs text-left transition-all cursor-pointer",
                              selected ? "bg-mint font-bold" : "bg-paper hover:bg-cream"
                            )}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <Button
                  variant="primary"
                  size="sm"
                  disabled={Object.keys(bonusAnswers).length < bonusQuestions.length}
                  onClick={handleSubmitBonus}
                  className="w-full"
                >
                  Submit Bonus Round
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Primary Action: Play another lane (Decision D5) */}
        <div className="p-5 rounded-[20px] bg-sun/25 border-[1.5px] border-ink/12 shadow-[0_12px_28px_-16px_rgba(20,18,58,0.22)] space-y-2">
          <div className="flex items-center gap-2">
            <Compass className="w-5 h-5 stroke-[2] text-ink" />
            <h3 className="font-display text-sm font-extrabold text-ink">
              Ready for another perspective?
            </h3>
          </div>
          <p className="font-body text-caption text-muted">
            You can play multiple lanes every day. Each lane has its own questions, its own twin, and its own streak.
          </p>
          <Button
            variant="primary"
            size="md"
            onClick={() => router.push("/")}
            className="w-full mt-1"
          >
            Play Another Lane
          </Button>
        </div>

        {/* Secondary Actions */}
        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="secondary"
            size="md"
            onClick={() => setIsShareOpen(true)}
            className="w-full flex items-center justify-center gap-1.5"
          >
            <Share2 className="w-4 h-4 stroke-[2.5]" />
            <span>Share Card</span>
          </Button>

          <Button
            variant="secondary"
            size="md"
            onClick={() => router.push("/history")}
            className="w-full flex items-center justify-center gap-1.5"
          >
            <History className="w-4 h-4 stroke-[2.5]" />
            <span>Twin Archive</span>
          </Button>
        </div>
      </div>

      <ShareSheet
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        dropId={date}
        laneSlug={lane}
        laneName={laneDisplayName}
        laneAccent={isMemes ? "yellow" : "violet"}
        defaultFormat="story"
      />
    </main>
  );
}
