"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/ui/Toast";
import { ReportModal } from "@/components/ui/ReportModal";
import { ProceduralAvatar } from "@/components/orbit/ProceduralAvatar";
import { MeNxSection } from "@/components/me/MeNxSection";
import { TopBar, Page } from "@/components/ui/AppShell";
import { StatusDotLink } from "@/components/ui/StatusDotLink";
import { PrivacyReceiptCard } from "@/components/ui/PrivacyReceiptCard";
import { api } from "@/lib/api";
import { isAnalyticsConsented, setAnalyticsConsentLocal } from "@/lib/signals";
import {
  ArrowLeft,
  Bell,
  Moon,
  Shield,
  Download,
  Trash2,
  Flag,
  FileText,
  Info,
  LogOut,
  User,
  CheckCircle2,
  Activity,
  Sparkles,
  Flame,
} from "lucide-react";

export default function MePage() {
  const router = useRouter();
  const auth = useAuth();
  const { toast } = useToast();

  const [notifications, setNotifications] = useState(true);
  const [quietHours, setQuietHours] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [analyticsConsent, setAnalyticsConsent] = useState(false);
  const [personalisationConsent, setPersonalisationConsent] = useState(false);

  useEffect(() => {
    setAnalyticsConsent(isAnalyticsConsented());
    api.consents
      .get()
      .then((res) => {
        if (res.ok) {
          setAnalyticsConsent(res.analytics);
          setPersonalisationConsent(res.personalisation);
          setAnalyticsConsentLocal(res.analytics);
        }
      })
      .catch(() => {});
  }, []);

  const handleToggleConsent = async (
    purpose: "analytics" | "personalisation",
    granted: boolean
  ) => {
    if (purpose === "analytics") {
      setAnalyticsConsent(granted);
      setAnalyticsConsentLocal(granted);
    } else {
      setPersonalisationConsent(granted);
    }

    try {
      await api.consents.update(purpose, granted);
      toast(
        granted
          ? `${purpose === "analytics" ? "Quality Telemetry" : "Personalisation"} consent granted`
          : `${purpose === "analytics" ? "Quality Telemetry" : "Personalisation"} consent withdrawn`,
        "info"
      );
    } catch {
      toast("Failed to update consent preferences", "error");
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const data = await api.me.exportData();
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `oddly-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      toast("Your data archive has been downloaded", "success");
    } catch {
      toast("Failed to export data. Please try again.", "error");
    } finally {
      setIsExporting(false);
    }
  };

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    try {
      await api.me.deleteAccount();
      await auth.logout();
      setShowDeleteConfirm(false);
      toast("Your account and data have been erased", "info");
      router.push("/");
    } catch {
      toast("Failed to erase account. Please contact privacy@oddly.app", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <main className="min-h-screen text-ink flex flex-col">
      <TopBar />
      <Page variant="fluid" className="flex-1">
      {/* Header */}
      <header className="flex items-center justify-between py-2 mb-6">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => router.push("/")}
        >
          <ArrowLeft className="w-4 h-4 stroke-[2.2]" />
          <span>Home</span>
        </Button>

        <h1 className="font-display text-display-m font-extrabold text-ink">
          Me &amp; Settings
        </h1>

        <div className="w-12" />
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Account Profile Card */}
        <div className="p-6 rounded-[28px] bg-paper border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              {/* NX-12: Deterministic Sticker Avatar from Alias (No Photo) */}
              <ProceduralAvatar
                seed={
                  auth.isAuthenticated && auth.account?.displayName
                    ? auth.account.displayName
                    : "oddly-guest"
                }
                size={48}
              />
              <div>
                <h3 className="font-display text-base font-extrabold text-ink">
                  {auth.isAuthenticated
                    ? auth.account?.displayName
                    : "Guest Player"}
                </h3>
                <p className="font-body text-caption text-muted">
                  {auth.isAuthenticated
                    ? "Signed in with Google"
                    : "Picks stored on this device"}
                </p>
              </div>
            </div>

            {auth.isAuthenticated ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => auth.logout()}
                className="text-xs text-error"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign out</span>
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                onClick={() => auth.openLoginModal()}
                className="text-xs"
              >
                <User className="w-3.5 h-3.5" />
                <span>Sign in</span>
              </Button>
            )}
          </div>

          {auth.isAuthenticated && (
            <div className="pt-3 border-t-[1.5px] border-ink/20 flex items-center justify-between text-caption font-display font-bold text-muted">
              <span>DPDP Identity Protection</span>
              <span className="text-[11px] text-ink bg-mint px-2 py-0.5 rounded-pill border border-ink flex items-center gap-1 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Zero Plaintext Email</span>
              </span>
            </div>
          )}
        </div>

        {/* NX-10, NX-11, NX-12: Badges Preview, Twin Passport & Personal Quests */}
        <MeNxSection />

        {/* Streaks & Milestones Link Card */}
        <div
          onClick={() => router.push("/me/streaks")}
          className="p-4 rounded-m bg-paper border-[2.5px] border-ink shadow-sticker hover:-translate-x-0.5 hover:-translate-y-0.5 transition-all cursor-pointer flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-pill bg-coral/20 border-[1.5px] border-ink flex items-center justify-center text-coral">
              <Flame className="w-5 h-5 stroke-[2.5] text-coral fill-coral/30" />
            </div>
            <div>
              <h3 className="font-display text-sm font-extrabold text-ink">
                Streaks &amp; Milestones
              </h3>
              <p className="font-body text-caption text-muted">
                View per-lane momentum, best records, and badge targets
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" className="text-xs">
            View
          </Button>
        </div>

        {/* Collector Badges & Super Twin Link Card */}
        <div
          onClick={() => router.push("/me/badges")}
          className="p-4 rounded-m bg-paper border-[2.5px] border-ink shadow-sticker hover:-translate-x-0.5 hover:-translate-y-0.5 transition-all cursor-pointer flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-pill bg-lavender border-[1.5px] border-ink flex items-center justify-center text-violet">
              <Sparkles className="w-5 h-5 stroke-[2.5]" />
            </div>
            <div>
              <h3 className="font-display text-sm font-extrabold text-ink">
                Collector Badges &amp; Super Twin
              </h3>
              <p className="font-body text-caption text-muted">
                Private milestones with opt-in sharing and cross-lane alignment
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" className="text-xs">
            View
          </Button>
        </div>

        {/* Rituals & Notification Preferences */}
        <div className="space-y-2">
          <h2 className="font-display text-caption font-bold uppercase tracking-wider text-muted px-1">
            Rituals &amp; Reminders
          </h2>

          <div className="p-4 rounded-m bg-paper border-[2.5px] border-ink shadow-sticker space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="font-display text-sm font-bold text-ink flex items-center gap-2">
                  <Bell className="w-4 h-4 text-violet stroke-[2.5]" />
                  <span>Daily Drop at 07:00 IST</span>
                </div>
                <p className="font-body text-caption text-muted">
                  Get notified when the daily five picks open
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Daily Drop at 07:00 IST notifications"
                checked={notifications}
                onChange={(e) => setNotifications(e.target.checked)}
                className="w-5 h-5 rounded border-[2px] border-ink accent-violet cursor-pointer"
              />
            </div>

            <div className="pt-3 border-t-[1.5px] border-ink/20 flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="font-display text-sm font-bold text-ink flex items-center gap-2">
                  <Moon className="w-4 h-4 text-violet stroke-[2.5]" />
                  <span>Quiet Hours (22:00 – 07:00 IST)</span>
                </div>
                <p className="font-body text-caption text-muted">
                  Mute all game alerts during sleeping hours
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Quiet Hours (22:00 to 07:00 IST)"
                checked={quietHours}
                onChange={(e) => setQuietHours(e.target.checked)}
                className="w-5 h-5 rounded border-[2px] border-ink accent-violet cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Display Theme */}
        <div className="space-y-2">
          <h2 className="font-display text-caption font-bold uppercase tracking-wider text-muted px-1">
            Appearance
          </h2>

          <div className="p-4 rounded-m bg-paper border-[2.5px] border-ink shadow-sticker flex items-center justify-between">
            <div className="space-y-0.5">
              <div className="font-display text-sm font-bold text-ink flex items-center gap-2">
                <span className="w-4 h-4 rounded-pill bg-cream border border-ink inline-block" />
                <span>Visual Theme</span>
              </div>
              <p className="font-body text-caption text-muted">
                Sticker Pop (Cream Desk, v1 single source of truth)
              </p>
            </div>

            <span className="font-display text-xs font-bold text-ink bg-sun px-3 py-1 rounded-pill border-[1.5px] border-ink">
              Default
            </span>
          </div>
        </div>

        {/* DPDP Granular Data Consents (P10F.04) */}
        <div className="space-y-2">
          <h2 className="font-display text-caption font-bold uppercase tracking-wider text-muted px-1">
            Data Consents (DPDP Act)
          </h2>

          <div className="p-4 rounded-m bg-paper border-[2.5px] border-ink shadow-sticker space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5 max-w-[280px]">
                <div className="font-display text-sm font-bold text-ink flex items-center gap-2">
                  <Activity className="w-4 h-4 text-violet stroke-[2.5]" />
                  <span>Anonymous Quality Telemetry</span>
                </div>
                <p className="font-body text-caption text-muted">
                  Measures dwell and question balance. Zero PII, severed pseudonymous ID, default OFF.
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Anonymous Quality Telemetry consent"
                checked={analyticsConsent}
                onChange={(e) => handleToggleConsent("analytics", e.target.checked)}
                className="w-5 h-5 rounded border-[2px] border-ink accent-violet cursor-pointer"
              />
            </div>

            <div className="pt-3 border-t-[1.5px] border-ink/20 flex items-center justify-between">
              <div className="space-y-0.5 max-w-[280px]">
                <div className="font-display text-sm font-bold text-ink flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-violet stroke-[2.5]" />
                  <span>Taste &amp; Theme Personalisation</span>
                </div>
                <p className="font-body text-caption text-muted">
                  Customizes non-Drop themes and Meme Corner. Never personalises Daily Drop questions.
                </p>
              </div>
              <input
                type="checkbox"
                aria-label="Taste and Theme Personalisation consent"
                checked={personalisationConsent}
                onChange={(e) => handleToggleConsent("personalisation", e.target.checked)}
                className="w-5 h-5 rounded border-[2px] border-ink accent-violet cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* DPDP Privacy & Legal Rights */}
        <div className="space-y-2">
          <h2 className="font-display text-caption font-bold uppercase tracking-wider text-muted px-1">
            Privacy &amp; Data Rights (DPDP)
          </h2>

          <div className="p-4 rounded-m bg-paper border-[2.5px] border-ink shadow-sticker space-y-3">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="font-display text-sm font-bold text-ink flex items-center gap-2">
                  <Download className="w-4 h-4 text-violet stroke-[2.5]" />
                  <span>Download My Data (Portability)</span>
                </div>
                <p className="font-body text-caption text-muted">
                  Export all picks, sealed twins, and streaks as JSON
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleExport}
                isLoading={isExporting}
              >
                Export
              </Button>
            </div>

            <div className="pt-3 border-t-[1.5px] border-ink/20 flex items-center justify-between">
              <div className="space-y-0.5">
                <div className="font-display text-sm font-bold text-error flex items-center gap-2">
                  <Trash2 className="w-4 h-4 text-error stroke-[2.5]" />
                  <span>Erase Account (Right to Erasure)</span>
                </div>
                <p className="font-body text-caption text-muted">
                  Permanently disassociate all history and remove account
                </p>
              </div>
              <Button
                variant="danger"
                size="sm"
                onClick={() => setShowDeleteConfirm(true)}
              >
                Erase
              </Button>
            </div>
          </div>
        </div>

        {/* Transparency & Community Guidelines */}
        <div className="space-y-2">
          <h2 className="font-display text-caption font-bold uppercase tracking-wider text-muted px-1">
            About &amp; Safety
          </h2>

          <div className="grid grid-cols-2 gap-2.5">
            <Button
              variant="secondary"
              size="md"
              onClick={() => router.push("/about")}
              className="flex items-center justify-start gap-2 text-xs"
            >
              <Info className="w-4 h-4 text-muted stroke-[2]" />
              <span>About OmeTwin</span>
            </Button>

            <Button
              variant="secondary"
              size="md"
              onClick={() => router.push("/privacy")}
              className="flex items-center justify-start gap-2 text-xs"
            >
              <Shield className="w-4 h-4 text-muted stroke-[2]" />
              <span>Privacy Notice</span>
            </Button>

            <Button
              variant="secondary"
              size="md"
              onClick={() => router.push("/terms")}
              className="flex items-center justify-start gap-2 text-xs"
            >
              <FileText className="w-4 h-4 text-muted stroke-[2]" />
              <span>Terms of Service</span>
            </Button>

            <Button
              variant="secondary"
              size="md"
              onClick={() => setShowReportModal(true)}
              className="flex items-center justify-start gap-2 text-xs"
            >
              <Flag className="w-4 h-4 text-coral stroke-[2]" />
              <span>Report an Issue</span>
            </Button>

            <Button
              variant="secondary"
              size="md"
              onClick={() => router.push("/changelog")}
              className="flex items-center justify-start gap-2 text-xs"
            >
              <Sparkles className="w-4 h-4 text-violet stroke-[2]" />
              <span>What&apos;s New</span>
            </Button>

            <StatusDotLink className="justify-start" />
          </div>

          <PrivacyReceiptCard
            isAuthenticated={auth.isAuthenticated}
            onExport={handleExport}
          />
        </div>
      </div>
      </Page>

      {/* Delete Confirmation Sheet */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 bg-ink/40 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-l bg-paper p-6 border-[2.5px] border-ink shadow-card space-y-4 text-center animate-in zoom-in-95 duration-200">
            <div className="w-12 h-12 rounded-pill bg-coral/20 border-[2px] border-ink mx-auto flex items-center justify-center text-error">
              <Trash2 className="w-6 h-6 stroke-[2.5]" />
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-display-m font-extrabold text-ink">
                Permanently erase your account?
              </h3>
              <p className="font-body text-caption text-muted leading-relaxed">
                This will disassociate all your daily picks, twin pairings, and streaks under the DPDP Right to Erasure. This action cannot be undone.
              </p>
            </div>
            <div className="flex gap-2 pt-2">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setShowDeleteConfirm(false)}
                className="w-1/2"
              >
                Keep Account
              </Button>
              <Button
                variant="danger"
                size="md"
                onClick={handleDeleteAccount}
                isLoading={isDeleting}
                className="w-1/2"
              >
                Yes, Erase All
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Report Modal */}
      <ReportModal
        open={showReportModal}
        onOpenChange={setShowReportModal}
        targetType="other"
      />
    </main>
  );
}
