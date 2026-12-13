"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Settings, RotateCcw, CheckCircle2 } from "lucide-react";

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

const ADMIN_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  "x-admin-role": "owner",
  "x-admin-id": "config_editor_ui",
};

export default function ConfigEditorsPage() {
  const [configs, setConfigs] = useState<ConfigRow[]>([]);
  const [contents, setContents] = useState<ContentRow[]>([]);
  const [pages, setPages] = useState<PageRow[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const [cfgKey, setCfgKey] = useState("privacy.k_anonymity_min_size");
  const [cfgVal, setCfgVal] = useState("20");
  const [contentKey, setContentKey] = useState("lane.everyday.name");
  const [contentVal, setContentVal] = useState("Everyday");
  const [pageSlug, setPageSlug] = useState("about");
  const [pageTitle, setPageTitle] = useState("About Oddly");
  const [pageMd, setPageMd] = useState("# About Oddly\n\nFind your stranger twin.");

  const load = useCallback(async () => {
    const res = await fetch("/v1/admin/ops/config-bundle", { headers: ADMIN_HEADERS });
    const json = await res.json();
    if (json?.ok) {
      setConfigs(json.configs || []);
      setContents(json.contents || []);
      setPages(json.pages || []);
      setHistory(json.history || []);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const saveConfig = async () => {
    let parsed: unknown = cfgVal;
    try {
      parsed = JSON.parse(cfgVal);
    } catch {}
    const res = await fetch(`/v1/admin/ops/config/${encodeURIComponent(cfgKey)}`, {
      method: "PUT",
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ value: parsed, reason: "Updated via /config" }),
    });
    const json = await res.json();
    if (json?.ok) {
      setMsg(`Saved config '${cfgKey}' (Audit ${json.audit_id.slice(0, 8)})`);
      await load();
    }
  };

  const rollbackConfig = async (auditId: string) => {
    const res = await fetch(`/v1/admin/ops/config/${encodeURIComponent(auditId)}/rollback`, {
      method: "POST",
      headers: ADMIN_HEADERS,
    });
    const json = await res.json();
    if (json?.ok) {
      setMsg(`Rolled back '${json.config.key}' (Audit ${json.audit_id.slice(0, 8)})`);
      await load();
    }
  };

  const saveContent = async () => {
    const res = await fetch("/v1/admin/ops/content", {
      method: "PUT",
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ key: contentKey, locale: "en", value: contentVal, reason: "Updated copy" }),
    });
    const json = await res.json();
    if (json?.ok) {
      setMsg(`Saved copy '${contentKey}'`);
      await load();
    }
  };

  const savePage = async () => {
    const res = await fetch(`/v1/admin/ops/pages/${encodeURIComponent(pageSlug)}`, {
      method: "PUT",
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ title: pageTitle, body_md: pageMd, reason: "Updated markdown page" }),
    });
    const json = await res.json();
    if (json?.ok) {
      setMsg(`Saved page '/${pageSlug}'`);
      await load();
    }
  };

  return (
    <div className="min-h-screen bg-ink text-cream p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex items-center justify-between border-b border-cream/20 pb-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="min-h-[44px] px-3 py-2 rounded-lg border border-cream/30 text-xs font-bold flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Mission Control</span>
            </Link>
            <h1 className="text-xl font-extrabold flex items-center gap-2">
              <Settings className="w-5 h-5 text-mint" />
              <span>Config, Copy &amp; Pages Editors (with Rollback)</span>
            </h1>
          </div>
        </header>

        {msg && (
          <div className="p-3 rounded-lg border border-mint bg-mint/10 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-mint" />
            <span>{msg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* AppConfig Editor */}
          <section className="bg-cream/5 border border-cream/20 rounded-xl p-4 space-y-3">
            <h2 className="font-bold text-sm text-mint">app_config ({configs.length})</h2>
            <input
              value={cfgKey}
              onChange={(e) => setCfgKey(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded bg-ink border border-cream/30 text-xs"
              placeholder="config key"
            />
            <input
              value={cfgVal}
              onChange={(e) => setCfgVal(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded bg-ink border border-cream/30 text-xs"
              placeholder="JSON value"
            />
            <button
              type="button"
              onClick={saveConfig}
              className="min-h-[44px] w-full rounded-lg bg-violet text-cream font-bold text-xs"
            >
              Save Config
            </button>
          </section>

          {/* AppContent Editor */}
          <section className="bg-cream/5 border border-cream/20 rounded-xl p-4 space-y-3">
            <h2 className="font-bold text-sm text-sun">app_content ({contents.length})</h2>
            <input
              value={contentKey}
              onChange={(e) => setContentKey(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded bg-ink border border-cream/30 text-xs"
            />
            <textarea
              rows={3}
              value={contentVal}
              onChange={(e) => setContentVal(e.target.value)}
              className="w-full p-2.5 rounded bg-ink border border-cream/30 text-xs"
            />
            <button
              type="button"
              onClick={saveContent}
              className="min-h-[44px] w-full rounded-lg bg-sun text-ink font-bold text-xs"
            >
              Save Copy String
            </button>
          </section>

          {/* Pages Markdown Editor */}
          <section className="bg-cream/5 border border-cream/20 rounded-xl p-4 space-y-3">
            <h2 className="font-bold text-sm text-cream">pages markdown ({pages.length})</h2>
            <input
              value={pageSlug}
              onChange={(e) => setPageSlug(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded bg-ink border border-cream/30 text-xs"
            />
            <input
              value={pageTitle}
              onChange={(e) => setPageTitle(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded bg-ink border border-cream/30 text-xs"
            />
            <textarea
              rows={3}
              value={pageMd}
              onChange={(e) => setPageMd(e.target.value)}
              className="w-full p-2.5 rounded bg-ink border border-cream/30 font-mono text-xs"
            />
            <button
              type="button"
              onClick={savePage}
              className="min-h-[44px] w-full rounded-lg bg-mint text-ink font-bold text-xs"
            >
              Save Page
            </button>
          </section>
        </div>

        {/* Version History & One-Click Rollback */}
        <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-3">
          <h2 className="font-bold text-sm uppercase tracking-wider">Version History &amp; Rollback</h2>
          <div className="space-y-2 max-h-64 overflow-y-auto text-xs">
            {history.map((h) => (
              <div key={h.id} className="p-2.5 rounded bg-ink border border-cream/20 flex items-center justify-between">
                <span>
                  <strong>{h.action}</strong> on <code>{h.target_id}</code> by {h.actor}
                </span>
                {h.action === "config_update" && (
                  <button
                    type="button"
                    onClick={() => rollbackConfig(h.id)}
                    className="min-h-[36px] px-3 py-1 rounded bg-coral text-cream font-bold flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Rollback
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

