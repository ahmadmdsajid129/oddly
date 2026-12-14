"use client";

import { useState } from "react";
import Link from "next/link";

interface PanelOption {
  key: string;
  label: string;
  votes: number;
}

interface PanelResult {
  total_votes: number;
  panel_entropy: number;
  max_entropy: number;
  normalized_entropy: number;
  has_skew_warnings: boolean;
  options: Array<{
    key: string;
    label: string;
    votes: number;
    share_pct: number;
    skew_flag: string | null;
  }>;
}

export default function PanelTestPage() {
  const [questionId, setQuestionId] = useState("");
  const [options, setOptions] = useState<PanelOption[]>([
    { key: "opt_a", label: "Morning coffee", votes: 42 },
    { key: "opt_b", label: "Afternoon walk", votes: 38 },
    { key: "opt_c", label: "Midnight snack", votes: 20 },
  ]);
  const [result, setResult] = useState<PanelResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

  async function runEvaluation() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBase}/v1/admin/ops/panel-test`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-role": "editor",
        },
        body: JSON.stringify({
          question_id: questionId.trim() || undefined,
          options,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message ?? "Panel evaluation failed");
      } else {
        setResult(data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-cream text-ink p-6 md:p-10 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-muted">
            P11.06 &middot; Pre-Drop QA
          </p>
          <h1 className="text-2xl font-extrabold">Panel-Testing Evaluation</h1>
        </div>
        <Link
          href="/"
          className="min-h-[44px] px-4 py-2 rounded-lg border-2 border-ink bg-lavender text-ink text-xs font-bold flex items-center"
        >
          &larr; Dashboard
        </Link>
      </div>

      <section className="rounded-xl border-2 border-ink bg-cream p-6 space-y-4">
        <div className="space-y-1">
          <label className="text-xs font-bold uppercase text-muted">
            Question ID (optional)
          </label>
          <input
            type="text"
            value={questionId}
            onChange={(e) => setQuestionId(e.target.value)}
            placeholder="q-everyday-01"
            className="w-full min-h-[44px] px-3 rounded-lg border-2 border-ink bg-cream text-sm"
          />
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">Panel Option Votes</h2>
            <button
              type="button"
              onClick={() =>
                setOptions((prev) => [
                  ...prev,
                  {
                    key: `opt_${prev.length + 1}`,
                    label: `Option ${prev.length + 1}`,
                    votes: 10,
                  },
                ])
              }
              className="min-h-[44px] px-3 py-2 rounded-lg border-2 border-ink bg-sun text-ink text-xs font-bold"
            >
              + Add Option
            </button>
          </div>

          {options.map((opt, idx) => (
            <div key={opt.key} className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <input
                type="text"
                value={opt.label}
                onChange={(e) => {
                  const next = [...options];
                  next[idx] = { ...opt, label: e.target.value };
                  setOptions(next);
                }}
                className="min-h-[44px] px-3 rounded-lg border-2 border-ink bg-cream text-sm md:col-span-2"
              />
              <input
                type="number"
                min={0}
                value={opt.votes}
                onChange={(e) => {
                  const next = [...options];
                  next[idx] = { ...opt, votes: Number(e.target.value) || 0 };
                  setOptions(next);
                }}
                className="min-h-[44px] px-3 rounded-lg border-2 border-ink bg-cream text-sm"
              />
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={runEvaluation}
          disabled={loading}
          className="min-h-[44px] px-5 py-2 rounded-lg border-2 border-ink bg-violet text-cream text-sm font-bold"
        >
          {loading ? "Computing..." : "Evaluate Panel Entropy"}
        </button>

        {error && (
          <p className="text-sm font-bold text-error">{error}</p>
        )}
      </section>

      {result && (
        <section className="rounded-xl border-2 border-ink bg-lavender p-6 space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-xs text-muted font-bold">Total Votes</p>
              <p className="text-xl font-extrabold">{result.total_votes}</p>
            </div>
            <div>
              <p className="text-xs text-muted font-bold">Panel Entropy</p>
              <p className="text-xl font-extrabold">{result.panel_entropy} bits</p>
            </div>
            <div>
              <p className="text-xs text-muted font-bold">Normalized</p>
              <p className="text-xl font-extrabold">{result.normalized_entropy}</p>
            </div>
            <div>
              <p className="text-xs text-muted font-bold">Skew Status</p>
              <p className="text-xl font-extrabold">
                {result.has_skew_warnings ? "Skew Flagged" : "Balanced"}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {result.options.map((o) => (
              <div
                key={o.key}
                className="flex items-center justify-between rounded-lg border-2 border-ink bg-cream px-4 py-2 text-sm"
              >
                <span className="font-bold">{o.label}</span>
                <div className="flex items-center gap-3">
                  <span>{o.votes} votes ({o.share_pct}%)</span>
                  {o.skew_flag && (
                    <span className="px-2 py-0.5 rounded bg-coral text-cream text-xs font-bold">
                      {o.skew_flag}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

