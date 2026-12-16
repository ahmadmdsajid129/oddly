"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Chip,
  DiffDialog,
  EmptyState,
  ErrorState,
  LastUpdated,
  Skeleton,
  useAdminToast,
} from "@/components/kit";
import { requestStepUpToken } from "@/lib/step-up-client";

interface ConfigRow {
  key: string;
  value: unknown;
}
interface ContentRow {
  key: string;
  locale: string;
  value: string;
}
interface PageRow {
  slug: string;
  title: string;
  body_md: string;
}
interface HistoryRow {
  id: string;
  action: string;
  target_id: string;
  actor: string;
  created_at: string;
}

export default function ConfigFlagsCopyPage() {
  const { pushToast } = useAdminToast();
  const [configs, setConfigs] = useState<ConfigRow[]>([]);
  const [contents, setContents] = useState<ContentRow[]>([]);
  const [pages, setPages] = useState<PageRow[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>("Never");

  const [cfgKey, setCfgKey] = useState("privacy.k_anonymity_min_size");
  const [cfgType, setCfgType] = useState<"boolean" | "number" | "json">("number");
  const [cfgVal, setCfgVal] = useState("20");
  const [cfgReason, setCfgReason] = useState("");
  const [diffOpen, setDiffOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [contentKey, setContentKey] = useState("lane.everyday.name");
  const [contentVal, setContentVal] = useState("Everyday");
  const [pageSlug, setPageSlug] = useState("about");
  const [pageTitle, setPageTitle] = useState("About Oddly");
  const [pageMd, setPageMd] = useState("# About Oddly\n\nFind your stranger twin.");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/v1/admin/ops/config-bundle");
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message ?? "Failed to load config bundle");
      setConfigs(json.configs || []);
      setContents(json.contents || []);
      setPages(json.pages || []);
      setHistory(json.history || []);
      setUpdatedAt(new Date().toLocaleTimeString());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load config bundle");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const selectConfigRow = (row: ConfigRow) => {
    setCfgKey(row.key);
    if (typeof row.value === "boolean") {
      setCfgType("boolean");
      setCfgVal(row.value ? "true" : "false");
    } else if (typeof row.value === "number") {
      setCfgType("number");
      setCfgVal(String(row.value));
    } else {
      setCfgType("json");
      setCfgVal(JSON.stringify(row.value));
    }
  };

  const existingRow = configs.find((c) => c.key === cfgKey);

  const parseTypedValue = (): { ok: true; value: unknown } | { ok: false; error: string } => {
    if (cfgType === "boolean") {
      if (cfgVal !== "true" && cfgVal !== "false") {
        return { ok: false, error: "Boolean flags must be true or false." };
      }
      return { ok: true, value: cfgVal === "true" };
    }
    if (cfgType === "number") {
      const num = Number(cfgVal);
      if (!Number.isFinite(num) || cfgVal.trim() === "") {
        return { ok: false, error: "Numeric config must be a valid finite number." };
      }
      return { ok: true, value: num };
    }
    try {
      return { ok: true, value: JSON.parse(cfgVal) };
    } catch {
      return { ok: true, value: cfgVal };
    }
  };

  const commitConfig = async () => {
    const parsed = parseTypedValue();
    if (!parsed.ok) {
      pushToast(parsed.error, "danger");
      return;
    }
    setBusy(true);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (cfgKey.startsWith("feature.") && cfgReason.trim().length >= 10) {
        headers["x-admin-step-up"] = await requestStepUpToken("config.update", cfgReason.trim());
      }
      const res = await fetch(`/v1/admin/ops/config/${encodeURIComponent(cfgKey)}`, {
        method: "PUT",
        headers,
        body: JSON.stringify({ value: parsed.value, reason: cfgReason.trim() || "Updated via /config" }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message ?? "Config save failed");
      pushToast(`Config saved: ${cfgKey} (${String(json.audit_id).slice(0, 8)})`, "ok");
      setDiffOpen(false);
      setCfgReason("");
      await load();
    } catch (e) {
      pushToast(e instanceof Error ? e.message : "Save failed", "danger");
    } finally {
      setBusy(false);
    }
  };

  const rollbackConfig = async (auditId: string) => {
    try {
      const res = await fetch(`/v1/admin/ops/config/${encodeURIComponent(auditId)}/rollback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message ?? "Rollback failed");
      pushToast(`Config rolled back (${auditId.slice(0, 8)})`, "ok");
      await load();
    } catch (e) {
      pushToast(e instanceof Error ? e.message : "Rollback failed", "danger");
    }
  };

  const saveContent = async () => {
    try {
      const res = await fetch("/v1/admin/ops/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: contentKey, locale: "en", value: contentVal }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message ?? "Failed to save copy");
      pushToast(`Copy published: ${contentKey}`, "ok");
      await load();
    } catch (e) {
      pushToast(e instanceof Error ? e.message : "Save failed", "danger");
    }
  };

  const savePage = async () => {
    try {
      const res = await fetch(`/v1/admin/ops/pages/${encodeURIComponent(pageSlug)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: pageTitle, body_md: pageMd }),
      });
      const json = await res.json();
      if (!res.ok || !json?.ok) throw new Error(json?.error?.message ?? "Failed to save page");
      pushToast(`Static page published: ${pageSlug}`, "ok");
      await load();
    } catch (e) {
      pushToast(e instanceof Error ? e.message : "Save failed", "danger");
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Config & Flags unavailable" message={error} onRetry={load} />;
  }

  const previewParsed = parseTypedValue();

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-tx">Config, Flags &amp; Copy</h1>
            <Chip className="font-mono text-[11px]">ref: P11.19</Chip>
          </div>
          <p className="mt-1 text-sm text-tx2">
            Typed feature flags, diff-before-save publishing, one-click audit rollback, and copy/page editors.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LastUpdated label={updatedAt} />
          <Button variant="secondary" size="sm" onClick={load}>Refresh</Button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <div>
            <h2 className="font-display text-base font-bold text-tx">Typed Config &amp; Flag Editor</h2>
            <p className="text-xs text-tx2">Boolean flags enforce strict true/false; string &apos;true&apos; is rejected server-side.</p>
          </div>
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-tx2">
                Config Key
                <input
                  value={cfgKey}
                  onChange={(e) => setCfgKey(e.target.value)}
                  className="mt-1 w-full rounded-control border border-line bg-s2 px-3 py-2 font-mono text-sm text-tx"
                />
              </label>
              <label className="block text-xs font-medium text-tx2">
                Value Type
                <select
                  value={cfgType}
                  onChange={(e) => setCfgType(e.target.value as "boolean" | "number" | "json")}
                  className="mt-1 w-full rounded-control border border-line bg-s2 px-3 py-2 text-sm text-tx"
                >
                  <option value="boolean">Boolean (true/false)</option>
                  <option value="number">Number</option>
                  <option value="json">JSON / String</option>
                </select>
              </label>
            </div>
            {cfgType === "boolean" ? (
              <div className="flex gap-2">
                {["true", "false"].map((b) => (
                  <Button
                    key={b}
                    size="sm"
                    variant={cfgVal === b ? "primary" : "secondary"}
                    onClick={() => setCfgVal(b)}
                  >
                    {b}
                  </Button>
                ))}
              </div>
            ) : (
              <label className="block text-xs font-medium text-tx2">
                Value
                <input
                  value={cfgVal}
                  onChange={(e) => setCfgVal(e.target.value)}
                  className="mt-1 w-full rounded-control border border-line bg-s2 px-3 py-2 font-mono text-sm text-tx"
                />
              </label>
            )}
            <label className="block text-xs font-medium text-tx2">
              Change Reason (min 10 chars for feature flags)
              <input
                value={cfgReason}
                onChange={(e) => setCfgReason(e.target.value)}
                placeholder="Why is this flag/config changing?"
                className="mt-1 w-full rounded-control border border-line bg-s2 px-3 py-2 text-sm text-tx"
              />
            </label>
            <Button onClick={() => setDiffOpen(true)}>Review Diff &amp; Save</Button>
          </div>
        </Card>

        <Card className="space-y-3">
          <div>
            <h2 className="font-display text-base font-bold text-tx">Active Config Keys</h2>
            <p className="text-xs text-tx2">Click any row to load into the editor.</p>
          </div>
          {configs.length > 0 ? (
            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {configs.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => selectConfigRow(c)}
                  className="flex w-full items-center justify-between rounded-control border border-line bg-s2 px-3 py-2 text-left text-xs hover:bg-s3"
                >
                  <span className="font-mono text-tx">{c.key}</span>
                  <span className="font-mono text-tx2">{JSON.stringify(c.value)}</span>
                </button>
              ))}
            </div>
          ) : (
            <EmptyState title="No config keys" reason="Config entries will appear here." />
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <div>
            <h2 className="font-display text-base font-bold text-tx">Copy Strings (app_content)</h2>
            <p className="text-xs text-tx2">Loaded {contents.length} entries.</p>
          </div>
          <input
            value={contentKey}
            onChange={(e) => setContentKey(e.target.value)}
            className="w-full rounded-control border border-line bg-s2 px-3 py-2 font-mono text-sm text-tx"
            placeholder="content.key"
          />
          <textarea
            value={contentVal}
            onChange={(e) => setContentVal(e.target.value)}
            rows={2}
            className="w-full rounded-control border border-line bg-s2 p-2.5 text-sm text-tx"
          />
          <Button variant="secondary" onClick={saveContent}>Publish Copy</Button>
        </Card>

        <Card className="space-y-3">
          <div>
            <h2 className="font-display text-base font-bold text-tx">Static Pages (Markdown)</h2>
            <p className="text-xs text-tx2">Loaded {pages.length} pages.</p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              value={pageSlug}
              onChange={(e) => setPageSlug(e.target.value)}
              className="rounded-control border border-line bg-s2 px-3 py-2 font-mono text-sm text-tx"
              placeholder="slug"
            />
            <input
              value={pageTitle}
              onChange={(e) => setPageTitle(e.target.value)}
              className="rounded-control border border-line bg-s2 px-3 py-2 text-sm text-tx"
              placeholder="Title"
            />
          </div>
          <textarea
            value={pageMd}
            onChange={(e) => setPageMd(e.target.value)}
            rows={3}
            className="w-full rounded-control border border-line bg-s2 p-2.5 font-mono text-xs text-tx"
          />
          <Button variant="secondary" onClick={savePage}>Publish Page</Button>
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="font-display text-base font-bold text-tx">Config Audit History &amp; One-Click Rollback</h2>
        {history.length > 0 ? (
          <div className="divide-y divide-line">
            {history.map((h) => (
              <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                <div>
                  <span className="font-mono text-xs text-tx">{h.target_id}</span>
                  <span className="ml-2 text-xs text-tx3">by {h.actor} · {new Date(h.created_at).toLocaleString()}</span>
                </div>
                <Button variant="secondary" size="sm" onClick={() => rollbackConfig(h.id)}>Rollback</Button>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No config changes yet" reason="Audit entries appear after saving config keys." />
        )}
      </Card>

      <DiffDialog
        open={diffOpen}
        onClose={() => setDiffOpen(false)}
        title={`Confirm Config Update: ${cfgKey}`}
        before={existingRow ? existingRow.value : "(unset)"}
        after={previewParsed.ok ? previewParsed.value : previewParsed.error}
        onConfirm={commitConfig}
        confirmLabel={busy ? "Saving..." : "Publish Change"}
      />
    </div>
  );
}
