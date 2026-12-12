"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Clock,
  RotateCcw,
  Trash2,
  Flame,
} from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, Chip } from "@/components/ui/Card";
import { Checkbox } from "@/components/ui/FormControls";
import { DynamicIllustration } from "@/components/illustrations";
import { Atmosphere } from "@/components/ui/Atmosphere";
import { MemeCornerCard } from "@/components/memes/MemeCornerCard";
import { feedback } from "@/lib/feedback";
import { api } from "@/lib/api";

interface MemeTemplate {
  id: string;
  key: string;
  illustration_registry_key: string;
  aspect: string;
  alt_text_i18n: Record<string, unknown>;
  license_note: string;
}

interface MySubmissionItem {
  id: string;
  caption_text: string;
  status: string;
  created_at: string;
  template?: {
    key?: string;
    illustration_registry_key?: string;
  };
  stats?: {
    funny_count?: number;
    not_for_me_count?: number;
    wilson_lb?: number;
  } | null;
}

type LabTab = "create" | "rate" | "mine";

export default function MemeLabPage() {
  const [activeTab, setActiveTab] = useState<LabTab>("create");

  // Templates state (loaded from API; honest empty/error states per Rule 36)
  const [templates, setTemplates] = useState<MemeTemplate[]>([]);
  const [isLoadingTemplates, setIsLoadingTemplates] = useState(true);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Composer state
  const [caption, setCaption] = useState("");
  const [attestOriginality, setAttestOriginality] = useState(false);
  const [turnstileToken] = useState("mock-valid-turnstile");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedMeme, setSubmittedMeme] = useState<{
    id: string;
    caption_text: string;
    template: MemeTemplate;
    status: string;
  } | null>(null);

  // My Submissions state
  const [mySubmissions, setMySubmissions] = useState<MySubmissionItem[]>([]);
  const [isLoadingMine, setIsLoadingMine] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadTemplates = useCallback(async () => {
    setIsLoadingTemplates(true);
    setTemplateError(null);
    try {
      const res = await api.memes.getTemplates();
      if (res.ok && Array.isArray(res.templates)) {
        setTemplates(res.templates as MemeTemplate[]);
      } else {
        setTemplateError("Could not load meme templates.");
      }
    } catch {
      setTemplateError("Could not reach Meme Lab templates right now.");
    } finally {
      setIsLoadingTemplates(false);
    }
  }, []);

  const loadMySubmissions = useCallback(async () => {
    setIsLoadingMine(true);
    try {
      const res = await api.memes.getMySubmissions();
      if (res && res.ok && Array.isArray(res.submissions)) {
        setMySubmissions(res.submissions as MySubmissionItem[]);
      }
    } catch {
      // Guest / unauthenticated or transient error
    } finally {
      setIsLoadingMine(false);
    }
  }, []);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  useEffect(() => {
    if (activeTab === "mine") {
      void loadMySubmissions();
    }
  }, [activeTab, loadMySubmissions]);

  const activeTemplate = templates[selectedIndex] ?? null;
  const charCount = caption.length;
  const isOverLimit = charCount > 100;
  const canSubmit =
    Boolean(activeTemplate) &&
    caption.trim().length > 0 &&
    !isOverLimit &&
    attestOriginality &&
    !isSubmitting;

  const handlePrevTemplate = () => {
    if (templates.length === 0) return;
    feedback.triggerHaptic("select");
    setSelectedIndex((prev) => (prev - 1 + templates.length) % templates.length);
  };

  const handleNextTemplate = () => {
    if (templates.length === 0) return;
    feedback.triggerHaptic("select");
    setSelectedIndex((prev) => (prev + 1) % templates.length);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !activeTemplate) return;

    setIsSubmitting(true);
    setErrorMsg(null);
    feedback.triggerHaptic("select");

    try {
      const res = await api.memes.submit({
        template_id: activeTemplate.id,
        caption_text: caption.trim(),
        turnstile_token: turnstileToken,
        attest_originality: true,
      });

      if (res.ok && res.submission) {
        feedback.playSound("celebrate");
        setSubmittedMeme({
          id: res.submission.id,
          caption_text: res.submission.caption_text,
          template: activeTemplate,
          status: res.submission.status,
        });
        setCaption("");
        setAttestOriginality(false);
      }
    } catch (err: unknown) {
      const errObj = err as { message?: string; status?: number };
      if (errObj?.status === 401) {
        setErrorMsg("Please sign in to submit captions to Meme Lab.");
      } else {
        setErrorMsg(errObj?.message || "Could not submit your caption. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await api.memes.delete(id);
      setMySubmissions((prev) => prev.filter((s) => s.id !== id));
    } catch {
      // Ignore transient error
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="min-h-screen bg-cream text-ink p-4 sm:p-6 max-w-2xl mx-auto pb-20 relative select-none">
      <Atmosphere />

      {/* Header */}
      <header className="relative z-20 flex items-center justify-between py-2 mb-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="min-w-[44px] min-h-[44px] rounded-pill bg-paper border-[2px] border-ink shadow-sticker flex items-center justify-center text-ink sticker-press"
            aria-label="Back to home"
          >
            <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
          </Link>
          <div>
            <h1 className="font-display text-display-m font-extrabold text-ink leading-tight">
              Meme Lab
            </h1>
            <p className="font-body text-xs text-muted">
              Create captions, rate community memes, track Wilson scores
            </p>
          </div>
        </div>

        <Chip className="bg-sun text-ink border-ink">
          <Sparkles className="w-3.5 h-3.5 mr-1" />
          <span>Rule 18</span>
        </Chip>
      </header>

      {/* Lab Navigation Tabs */}
      <div className="relative z-20 flex items-center gap-2 mb-5">
        {(
          [
            { id: "create", label: "Create" },
            { id: "rate", label: "Rate Memes" },
            { id: "mine", label: "My Memes" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`min-h-[44px] px-4 py-2 rounded-pill border-[2px] border-ink font-display text-xs font-extrabold transition-all sticker-press cursor-pointer ${
              activeTab === tab.id
                ? "bg-violet text-paper shadow-sticker"
                : "bg-paper text-ink hover:bg-lavender"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: CREATE CAPTION */}
      {activeTab === "create" && (
        <div className="relative z-20 space-y-5">
          {submittedMeme ? (
            <Card className="p-6 text-center space-y-4">
              <CheckCircle2 className="w-10 h-10 text-mint mx-auto stroke-[2.5]" />
              <h2 className="font-display text-xl font-extrabold text-ink">
                Caption Queued for Review!
              </h2>
              <p className="text-xs font-body text-muted">
                Status: <strong className="text-ink">{submittedMeme.status}</strong>. Once approved, players can rate it in Meme Corner.
              </p>
              <div className="p-4 rounded-m bg-cream border-[2px] border-ink max-w-xs mx-auto space-y-3">
                <DynamicIllustration
                  assetKey={submittedMeme.template.illustration_registry_key}
                  className="w-28 h-28 mx-auto"
                />
                <p className="font-display text-sm font-extrabold text-ink">
                  &ldquo;{submittedMeme.caption_text}&rdquo;
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => setSubmittedMeme(null)}
                >
                  <RotateCcw className="w-4 h-4 stroke-[2.5]" />
                  <span>Write Another</span>
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => {
                    setSubmittedMeme(null);
                    setActiveTab("mine");
                  }}
                >
                  <span>View My Memes</span>
                </Button>
              </div>
            </Card>
          ) : isLoadingTemplates ? (
            <Card className="p-8 text-center space-y-3 animate-pulse">
              <p className="font-display text-sm font-bold text-muted">
                Loading Meme Lab templates...
              </p>
            </Card>
          ) : templateError || !activeTemplate ? (
            <Card className="p-6 text-center space-y-3">
              <AlertCircle className="w-8 h-8 text-coral mx-auto stroke-[2.5]" />
              <h2 className="font-display text-lg font-extrabold text-ink">
                {templateError ? "Templates Unavailable" : "No Templates Open Yet"}
              </h2>
              <p className="text-xs text-muted">
                {templateError || "Check back soon for fresh Meme Lab templates."}
              </p>
              <Button variant="secondary" size="sm" onClick={() => void loadTemplates()}>
                <RotateCcw className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Retry</span>
              </Button>
            </Card>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Template Carousel + Live Preview */}
              <Card className="p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-extrabold uppercase tracking-wider text-violet">
                    Template {selectedIndex + 1} of {templates.length}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePrevTemplate}
                      aria-label="Previous template"
                      className="min-w-[44px] min-h-[44px] rounded-pill bg-cream border-[2px] border-ink flex items-center justify-center sticker-press cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4 stroke-[2.5]" />
                    </button>
                    <button
                      type="button"
                      onClick={handleNextTemplate}
                      aria-label="Next template"
                      className="min-w-[44px] min-h-[44px] rounded-pill bg-cream border-[2px] border-ink flex items-center justify-center sticker-press cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4 stroke-[2.5]" />
                    </button>
                  </div>
                </div>

                <div className="p-5 rounded-m bg-cream border-[2px] border-ink flex flex-col items-center text-center space-y-3">
                  <DynamicIllustration
                    assetKey={activeTemplate.illustration_registry_key}
                    className="w-36 h-36"
                  />
                  <p className="font-display text-base font-extrabold text-ink min-h-[2.5rem] flex items-center">
                    {caption.trim() ? caption : "Your caption preview appears here..."}
                  </p>
                  <span className="text-[11px] font-body text-muted">
                    {(activeTemplate.alt_text_i18n?.en as string) || activeTemplate.key}
                  </span>
                </div>
              </Card>

              {/* Caption Input + Character Counter */}
              <Card className="p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="meme-caption-input"
                    className="font-display text-xs font-extrabold uppercase tracking-wider text-ink"
                  >
                    Your Caption
                  </label>
                  <span
                    className={`font-display text-xs font-extrabold ${
                      isOverLimit ? "text-error" : "text-muted"
                    }`}
                  >
                    {charCount}/100
                  </span>
                </div>

                <textarea
                  id="meme-caption-input"
                  rows={2}
                  maxLength={120}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Write a sharp, relatable caption (max 100 chars)..."
                  className="w-full p-3 rounded-m bg-cream border-[2px] border-ink font-body text-sm text-ink focus:outline-none focus:ring-2 focus:ring-violet"
                />

                <Checkbox
                  checked={attestOriginality}
                  onChange={setAttestOriginality}
                  label={
                    <span className="text-xs font-body text-muted leading-snug">
                      I confirm this caption is my original joke and contains no personal info, brands, or sensitive topics.
                    </span>
                  }
                />

                {errorMsg && (
                  <div className="p-3 rounded-m bg-coral/15 border-[1.5px] border-ink text-xs font-display font-bold text-ink flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-coral shrink-0 stroke-[2.5]" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  className="w-full"
                  disabled={!canSubmit}
                >
                  <Sparkles className="w-4 h-4 stroke-[2.5]" />
                  <span>{isSubmitting ? "Submitting..." : "Submit Caption"}</span>
                </Button>
              </Card>
            </form>
          )}
        </div>
      )}

      {/* TAB 2: RATE MEMES */}
      {activeTab === "rate" && (
        <div className="relative z-20 space-y-4">
          <MemeCornerCard />
        </div>
      )}

      {/* TAB 3: MY SUBMISSIONS */}
      {activeTab === "mine" && (
        <div className="relative z-20 space-y-3">
          {isLoadingMine ? (
            <Card className="p-6 text-center animate-pulse">
              <p className="font-display text-sm font-bold text-muted">
                Loading your Meme Lab submissions...
              </p>
            </Card>
          ) : mySubmissions.length === 0 ? (
            <Card className="p-6 text-center space-y-3">
              <Clock className="w-8 h-8 text-muted mx-auto stroke-[2.5]" />
              <h2 className="font-display text-lg font-extrabold text-ink">
                No Captions Yet
              </h2>
              <p className="text-xs text-muted">
                Create your first caption in the Create tab (up to 2 per day).
              </p>
            </Card>
          ) : (
            mySubmissions.map((item) => (
              <Card key={item.id} className="p-4 flex items-center justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="font-display text-sm font-extrabold text-ink truncate">
                    &ldquo;{item.caption_text}&rdquo;
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-display font-bold text-muted">
                    <span className="px-2 py-0.5 rounded-pill bg-lavender border border-ink text-ink uppercase">
                      {item.status}
                    </span>
                    {item.stats && (
                      <span className="inline-flex items-center gap-1">
                        <Flame className="w-3 h-3 text-coral" />
                        <span>
                          {item.stats.funny_count ?? 0} funny • Wilson{" "}
                          {((item.stats.wilson_lb ?? 0) * 100).toFixed(0)}%
                        </span>
                      </span>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={deletingId === item.id}
                  onClick={() => void handleDelete(item.id)}
                  aria-label="Delete submission"
                  className="min-w-[44px] min-h-[44px] rounded-m bg-paper border-[2px] border-ink flex items-center justify-center text-coral sticker-press cursor-pointer shrink-0"
                >
                  <Trash2 className="w-4 h-4 stroke-[2.5]" />
                </button>
              </Card>
            ))
          )}
        </div>
      )}
    </main>
  );
}
