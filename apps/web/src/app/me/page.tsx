"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Bell, Check, Flag, LogOut, Moon, Trash2 } from "lucide-react";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/ui/Toast";
import { ReportModal } from "@/components/ui/ReportModal";
import { ResponsiveDialog } from "@/components/ui/Dialogs";
import { MeWorkshop, WorkshopProfileAvatar } from "@/components/me/MeWorkshop";
import { MeNxSection } from "@/components/me/MeNxSection";
import { CoincidenceLanguage } from "@/components/me/CoincidenceLanguage";
import { PrivacyReceiptCard } from "@/components/ui/PrivacyReceiptCard";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { Page } from "@/components/ui/AppShell";
import { api } from "@/lib/api";
import { browserSubscription } from "@/lib/push";
import { sendContentSignal, setAnalyticsConsentLocal, useAnalyticsConsent } from "@/lib/signals";
import { usePlayStore } from "@/lib/play-store";

const paper = "min-w-0 rounded-l border-[2.5px] border-ink shadow-sticker bg-paper";
const links = [
  { href: "/games", art: "match", label: "My game records", caption: "Ghost trails & perception" },
  { href: "/history", art: "history", label: "My archive", caption: "Your past Drops" },
  { href: "/orbit", art: "orbit", label: "My Orbits", caption: "Shared moments" },
  { href: "/me/streaks", art: "streak", label: "Streaks", caption: "Your own rhythm" },
  { href: "/me/badges", art: "starChart", label: "Badges", caption: "Your collection" },
] as const;
const helpLinks = [
  { href: "/about", label: "About OmeTwin" },
  { href: "/terms", label: "Terms of service" },
  { href: "/changelog", label: "What's new" },
  { href: "/status", label: "System status" },
];

function SectionTitle({
  kind,
  children,
}: {
  kind: React.ComponentProps<typeof DeskSketch>["kind"];
  children: React.ReactNode;
}) {
  return (
    <h2 className="flex items-center gap-2 font-display font-extrabold text-lg">
      <DeskSketch kind={kind} className="size-8" />
      {children}
    </h2>
  );
}

function SettingToggle({
  title,
  detail,
  checked,
  disabled,
  onChange,
}: {
  title: string;
  detail: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex min-h-[60px] items-center justify-between gap-3 cursor-pointer">
      <span className="min-w-0 flex-1">
        <span className="block font-display font-bold text-sm">{title}</span>
        <span className="block text-xs text-muted mt-1">{detail}</span>
      </span>
      <span className="relative flex shrink-0 items-center justify-center min-h-11 min-w-14">
        <input
          type="checkbox"
          aria-label={title}
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer absolute inset-0 cursor-pointer opacity-0 disabled:cursor-not-allowed"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none relative w-14 h-8 rounded-pill border-2 border-ink bg-lavender shadow-sticker peer-checked:bg-mint peer-focus-visible:ring-2 peer-focus-visible:ring-violet peer-focus-visible:ring-offset-2 peer-disabled:opacity-60"
        >
          <span
            className={
              "absolute top-0.5 left-0.5 size-6 rounded-pill bg-paper border-2 border-ink grid place-items-center transition-transform motion-reduce:transition-none " +
              (checked ? "translate-x-6" : "")
            }
          >
            {checked && <Check size={14} strokeWidth={3} />}
          </span>
        </span>
      </span>
    </label>
  );
}

type AlertStatus = {
  enabled: boolean;
  chatEnabled?: boolean;
  dropEnabled?: boolean;
  key: string | null;
};
async function alertStatus(body?: object): Promise<AlertStatus> {
  const response = await fetch("/v1/inbox", {
    cache: "no-store",
    credentials: "include",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!response.ok) throw Error("Could not update alerts");
  const data = await response.json();
  if (typeof data.enabled !== "boolean") throw Error("Invalid alert response");
  return data;
}

export default function MePage() {
  const auth = useAuth();
  if (auth.isLoading)
    return (
      <main className="p-6" role="status">
        Opening your corner...
      </main>
    );
  return <MeDesk key={auth.account?.id ?? "guest"} />;
}

function MeDesk() {
  const router = useRouter();
  const auth = useAuth();
  const { toast } = useToast();
  const cache = useQueryClient();
  const owner = auth.account?.id ?? "guest";
  const [busy, setBusy] = useState<"consent" | "alerts" | "export" | "delete" | "logout" | null>(
    null
  );
  const [showDelete, setShowDelete] = useState(false);
  const [view, setView] = useState<"journey" | "workshop" | null>(null);
  const [workshopVisited, setWorkshopVisited] = useState(false);
  const [settings, setSettings] = useState(false);
  const [workshopTab, setWorkshopTab] = useState<"avatar" | "replay" | "secrets" | "capsules">(
    "avatar"
  );
  const openWorkshop = useCallback((tab: typeof workshopTab) => {
    setWorkshopTab(tab);
    setWorkshopVisited(true);
    setView("workshop");
  }, []);
  const analyticsConsent = useAnalyticsConsent();
  useEffect(() => {
    if (analyticsConsent) sendContentSignal({ action: "navigation", page: "me" });
  }, [analyticsConsent]);
  useEffect(() => {
    if (settings && analyticsConsent) sendContentSignal({ action: "navigation", page: "settings" });
  }, [settings, analyticsConsent]);
  useEffect(() => {
    if (!view) return;
    sendContentSignal({ action: "navigation", page: view });
    const detail = document.getElementById(
      view === "journey" ? "journey-details" : "workshop-details"
    );
    detail?.scrollIntoView({
      block: "start",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }, [view]);
  useEffect(() => {
    const openDeepLink = () => {
      if (location.hash === "#personal-workshop") openWorkshop("avatar");
      if (location.hash === "#my-settings") setSettings(true);
    };
    openDeepLink();
    window.addEventListener("hashchange", openDeepLink);
    return () => window.removeEventListener("hashchange", openDeepLink);
  }, [openWorkshop]);
  const [showReport, setShowReport] = useState(false);
  const consentKey = ["me-consents", owner];
  const alertKey = ["me-alerts", owner];
  const consents = useQuery({
    queryKey: consentKey,
    enabled: settings,
    queryFn: async () => {
      const result = await api.consents.get();
      if (!result.ok) throw Error("Could not read consent");
      return result;
    },
    retry: false,
    gcTime: 0,
  });
  const alerts = useQuery({
    queryKey: alertKey,
    queryFn: () => alertStatus(),
    enabled: auth.isAuthenticated && settings,
    retry: false,
    gcTime: 0,
  });
  const streaks = useQuery({
    queryKey: ["me-streaks", owner],
    queryFn: async () => {
      const result = await api.me.getStreaks();
      if (!result.ok) throw Error("Could not read streaks");
      return result;
    },
    retry: false,
    gcTime: 0,
  });

  useEffect(() => {
    try {
      if (consents.data) setAnalyticsConsentLocal(consents.data.analytics === true);
    } catch {}
  }, [consents.data]);

  async function changeConsent(purpose: "analytics" | "personalisation", granted: boolean) {
    setBusy("consent");
    try {
      if (purpose === "analytics" && !granted) {
        try {
          setAnalyticsConsentLocal(false);
        } catch {}
      }
      const result = await api.consents.update(purpose, granted);
      if (!result.ok) throw Error("Consent not saved");
      cache.setQueryData(consentKey, (previous: typeof consents.data) =>
        previous ? { ...previous, [purpose]: granted } : previous
      );
      if (purpose === "analytics") {
        try {
          setAnalyticsConsentLocal(granted);
        } catch {}
      }
      toast(granted ? "Preference saved" : "Consent withdrawn", "success");
    } catch {
      toast("Could not save your preference. Please try again.", "error");
    } finally {
      setBusy(null);
    }
  }

  async function changeAlerts(channel: "drop" | "chat") {
    if (!alerts.data) return;
    setBusy("alerts");
    try {
      const enabled =
        channel === "chat"
          ? !!alerts.data.chatEnabled
          : (alerts.data.dropEnabled ?? alerts.data.enabled);
      const next = enabled
        ? await alertStatus({ action: "off", channel })
        : await alertStatus({
            ...(await browserSubscription(alerts.data.key!)).toJSON(),
            action: "enable",
            channel,
          });
      cache.setQueryData(alertKey, next);
      toast(
        `${channel === "chat" ? "Chat" : "Drop and Twin"} alerts ${enabled ? "turned off" : "enabled"}`,
        "success"
      );
    } catch {
      toast("Could not update alerts. Check browser permissions and try again.", "error");
    } finally {
      setBusy(null);
    }
  }

  async function exportData() {
    setBusy("export");
    try {
      const data = await api.me.exportData();
      if (!data.ok) throw Error("Export failed");
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "ometwin-data-" + new Date().toISOString().slice(0, 10) + ".json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast("Your data archive is ready", "success");
    } catch {
      toast("Could not export data. Please try again.", "error");
    } finally {
      setBusy(null);
    }
  }

  async function eraseData() {
    setBusy("delete");
    try {
      const result = await api.me.deleteAccount();
      if (!result.ok) throw Error("Erasure failed");
      try {
        setAnalyticsConsentLocal(false);
        usePlayStore.setState({
          drafts: {},
          pendingSubmissions: {},
          completedResults: {},
          adultConfirmed: false,
          lastPlayedLaneSlug: undefined,
        });
        for (const storage of [localStorage, sessionStorage]) {
          for (const key of Object.keys(storage)) {
            if (/^(oddly[_-]|ot:)/.test(key)) storage.removeItem(key);
          }
        }
      } catch {}
      cache.clear();
      await auth.logout();
      setShowDelete(false);
      toast("Your data has been erased", "success");
      router.push("/");
    } catch {
      toast("Could not erase your data. Please try again.", "error");
    } finally {
      setBusy(null);
    }
  }

  const stats = streaks.data?.overall;

  return (
    <main className="min-h-screen text-ink">
      <Page variant="fluid" className="max-w-6xl space-y-6 pb-8">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <DeskSketch kind="account" className="size-12 -rotate-6" />
            <div>
              <h1 className="font-display text-3xl sm:text-4xl font-extrabold">
                Your little corner.
              </h1>
              <p className="text-sm text-muted">Your discoveries, milestones and preferences.</p>
            </div>
          </div>
          <button type="button" onClick={() => setSettings(true)} className={deskAction}>
            <DeskSketch kind="settings" /> Settings <ArrowRight size={16} />
          </button>
        </header>

        <div className="space-y-5 min-w-0">
          <section aria-label="Your account" className={paper + " p-4 sm:p-5 relative"}>
            <div
              aria-hidden="true"
              className="absolute -top-2 right-6 h-4 w-16 -rotate-6 border border-ink bg-sun"
            />
            <div className="flex items-start gap-4">
              <WorkshopProfileAvatar />
              <div className="min-w-0 flex-1">
                <p className="font-display text-xs font-bold text-muted uppercase tracking-wide">
                  {auth.isAuthenticated ? "Your account" : "Guest player"}
                </p>
                <h2 className="font-display text-xl sm:text-2xl font-extrabold break-words">
                  {auth.account?.displayName || "Hey, stranger!"}
                </h2>
                <p className="text-xs text-muted mt-1">
                  {auth.isAuthenticated
                    ? "Signed in with Google. Your activity is private."
                    : "Sign in to keep your discoveries across devices."}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 my-5 border-t-2 border-dashed border-ink pt-4">
              {[
                { label: "Day streak", value: stats?.current },
                { label: "Best streak", value: stats?.longest },
                { label: "Days played", value: stats?.total_played },
              ].map((item) => (
                <div
                  key={item.label}
                  className="min-w-0 p-2 rounded-m bg-cream border border-ink text-center"
                >
                  <strong className="block font-display text-xl sm:text-2xl font-extrabold tabular-nums">
                    {item.value ?? "—"}
                  </strong>
                  <span className="block font-display text-[11px] font-bold">{item.label}</span>
                </div>
              ))}
            </div>
            {streaks.isError && (
              <button
                type="button"
                className={deskAction + " mb-3"}
                onClick={() => void streaks.refetch()}
              >
                Retry activity totals
              </button>
            )}
            {auth.isAuthenticated ? (
              <button type="button" className={deskAction} onClick={() => openWorkshop("avatar")}>
                <DeskSketch kind="account" /> Edit avatar
              </button>
            ) : (
              <button
                type="button"
                className={deskAction + " !bg-mint"}
                onClick={auth.openLoginModal}
              >
                Sign in to OmeTwin
              </button>
            )}
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className={paper + " p-4 space-y-3"}>
              <SectionTitle kind="passport">My journey</SectionTitle>
              <button
                type="button"
                className={deskAction + " w-full justify-between"}
                aria-expanded={view === "journey"}
                onClick={() => setView(view === "journey" ? null : "journey")}
              >
                <span className="flex items-center gap-2">
                  <DeskSketch kind="passport" /> Passport &amp; stamps
                </span>
                <ArrowRight size={16} />
              </button>
              {links
                .filter(({ href }) => href !== "/history" && href !== "/orbit")
                .map(({ href, art, label }) => (
                  <Link key={href} href={href} className={deskAction + " w-full justify-between"}>
                    <span className="flex items-center gap-2">
                      <DeskSketch kind={art} />
                      {label}
                    </span>
                    <ArrowRight size={16} />
                  </Link>
                ))}
            </section>
            <section className={paper + " p-4 space-y-3"}>
              <SectionTitle kind="account">Workshop</SectionTitle>
              {(
                [
                  ["avatar", "Avatar studio", "account"],
                  ["replay", "Past self", "history"],
                  ["secrets", "Secrets", "starChart"],
                  ["capsules", "Capsules", "ticketHunt"],
                ] as const
              ).map(([tab, label, art]) => (
                <button
                  key={tab}
                  type="button"
                  className={deskAction + " w-full justify-between"}
                  aria-expanded={view === "workshop" && workshopTab === tab}
                  onClick={() => openWorkshop(tab)}
                >
                  <span className="flex items-center gap-2">
                    <DeskSketch kind={art} />
                    {label}
                  </span>
                  <ArrowRight size={16} />
                </button>
              ))}
            </section>
          </div>
          <div id="journey-details" className="scroll-mt-4">
            <MeNxSection compact={view !== "journey"} />
          </div>
          {view && (
            <div className="flex justify-end">
              <button type="button" className={deskAction} onClick={() => setView(null)}>
                Close details
              </button>
            </div>
          )}
          {workshopVisited && (
            <div id="workshop-details" className="scroll-mt-4" hidden={view !== "workshop"}>
              <MeWorkshop selectedTab={workshopTab} onSelectTab={setWorkshopTab} />
            </div>
          )}
        </div>
      </Page>
      <ResponsiveDialog
        open={settings}
        onOpenChange={(open) => {
          if (!busy) setSettings(open);
        }}
        title="Settings"
        deskArt="settings"
        placement="drawer"
      >
        <div id="my-settings" className="space-y-5 min-w-0">
          <section className={paper + " p-4 sm:p-5 space-y-4"} aria-label="Notifications">
            <SectionTitle kind="settings">My reminders</SectionTitle>
            <div className="flex items-start gap-3">
              <Bell className="size-5 shrink-0 mt-1" />
              <div className="flex-1 min-w-0">
                <h3 className="font-display font-bold text-sm">Browser notifications</h3>
                <p className="text-xs text-muted mt-1">
                  Choose which notes reach you when OmeTwin is closed.
                </p>
              </div>
            </div>
            {!auth.isAuthenticated ? (
              <button className={deskAction + " w-full"} onClick={auth.openLoginModal}>
                Sign in to manage alerts <ArrowRight size={16} />
              </button>
            ) : alerts.isError ? (
              <button className={deskAction} onClick={() => void alerts.refetch()}>
                Retry alert status
              </button>
            ) : alerts.isPending ? (
              <p role="status" className="text-sm text-muted">
                Checking alerts…
              </p>
            ) : (
              <div className="space-y-3">
                {(
                  [
                    {
                      channel: "chat",
                      title: "Chat messages",
                      info: "New notes and chat invitations from your Twins, any time.",
                      enabled: !!alerts.data?.chatEnabled,
                      art: "account",
                    },
                    {
                      channel: "drop",
                      title: "Drops & Twin updates",
                      info: "Daily games, matches, tickets and shared activities.",
                      enabled: alerts.data?.dropEnabled ?? alerts.data?.enabled,
                      art: "match",
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.channel}
                    className="rounded-m border-2 border-ink bg-cream p-3 space-y-2"
                  >
                    <div className="flex gap-2 items-center">
                      <DeskSketch kind={item.art} className="size-9 shrink-0" />
                      <div className="min-w-0">
                        <h3 className="font-display font-extrabold text-sm">{item.title}</h3>
                        <p className="text-xs text-muted">{item.info}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-pressed={!!item.enabled}
                      className={
                        deskAction + " w-full justify-between " + (item.enabled ? "!bg-mint" : "")
                      }
                      disabled={busy !== null || (!item.enabled && !alerts.data?.key)}
                      onClick={() => void changeAlerts(item.channel)}
                    >
                      <span>
                        {item.enabled
                          ? `Turn off ${item.channel} alerts`
                          : `Enable ${item.channel} alerts`}
                      </span>
                      {item.enabled && <Check size={18} />}
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="border-t-2 border-dashed border-ink pt-3 flex items-start gap-3">
              <Moon size={20} className="shrink-0" />
              <div>
                <h3 className="font-display font-bold text-sm">Quiet hours</h3>
                <p className="text-xs text-muted mt-1">
                  Drop and Twin updates pause from 10 PM to 7 AM IST. Chat alerts follow your
                  separate preference.
                </p>
              </div>
            </div>
            {auth.isAuthenticated && (
              <Link href="/?inbox=1" className={deskAction + " justify-between"}>
                Open my inbox <ArrowRight size={16} />
              </Link>
            )}
            {auth.isAuthenticated && <CoincidenceLanguage />}
          </section>

          <section
            className={paper + " p-4 sm:p-5 space-y-3"}
            aria-label="Your consent preferences"
          >
            <SectionTitle kind="help">My privacy choices</SectionTitle>
            {consents.isPending ? (
              <p role="status" className="text-sm text-muted">
                Checking preferences…
              </p>
            ) : consents.isError ? (
              <button className={deskAction} onClick={() => void consents.refetch()}>
                Retry preferences
              </button>
            ) : (
              consents.data && (
                <>
                  <SettingToggle
                    title="Anonymous quality analytics"
                    detail="Help improve games with optional, pseudonymous usage and ratings. Detailed signals expire after 30 days."
                    checked={consents.data.analytics}
                    disabled={busy !== null}
                    onChange={(v) => void changeConsent("analytics", v)}
                  />
                  <div className="border-t border-dashed border-ink" />
                  <SettingToggle
                    title="Taste and theme personalisation"
                    detail="Allow optional customisation outside the daily questions."
                    checked={consents.data.personalisation}
                    disabled={busy !== null}
                    onChange={(v) => void changeConsent("personalisation", v)}
                  />
                </>
              )
            )}
            <Link
              href="/privacy"
              className="inline-flex min-h-11 items-center gap-2 font-bold text-sm underline underline-offset-4"
            >
              Read our privacy notice <ArrowRight size={14} />
            </Link>
          </section>

          <PrivacyReceiptCard
            owner={owner}
            onExport={exportData}
            onDelete={() => setShowDelete(true)}
            busy={busy !== null}
          />

          <section className={paper + " p-4 sm:p-5 space-y-3"}>
            <SectionTitle kind="help">Help &amp; information</SectionTitle>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {helpLinks.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className={deskAction + " justify-between min-w-0"}
                >
                  <span>{item.label}</span>
                  <ArrowRight size={15} className="shrink-0" />
                </Link>
              ))}
              <button
                type="button"
                onClick={() => setShowReport(true)}
                className={deskAction + " !bg-coral/20"}
              >
                <Flag size={16} className="shrink-0" /> Report an issue
              </button>
            </div>
          </section>
          {auth.isAuthenticated && (
            <button
              type="button"
              disabled={busy !== null}
              className={deskAction + " w-full justify-center"}
              onClick={async () => {
                setBusy("logout");
                try {
                  await auth.logout();
                } finally {
                  setBusy(null);
                }
              }}
            >
              <LogOut size={17} /> Sign out
            </button>
          )}
        </div>
      </ResponsiveDialog>
      <ResponsiveDialog
        open={showDelete}
        onOpenChange={(open) => {
          if (busy !== "delete") setShowDelete(open);
        }}
        title="Erase your data?"
        description="This permanently removes your saved activity and account, if you have one. This action cannot be undone."
        showCloseButton={busy !== "delete"}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={busy === "delete"}
            className={deskAction + " justify-center"}
            onClick={() => setShowDelete(false)}
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy === "delete"}
            className={deskAction + " !bg-coral justify-center"}
            onClick={eraseData}
          >
            <Trash2 size={17} />
            {busy === "delete" ? "Erasing…" : "Erase my data"}
          </button>
        </div>
      </ResponsiveDialog>
      <ReportModal open={showReport} onOpenChange={setShowReport} targetType="other" />
    </main>
  );
}
