"use client";

import React, { useState } from "react";
import {
  Button,
  Card,
  Chip,
  ErrorState,
  KpiCard,
  StatusChip,
} from "@/components/kit";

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

  async function runEvaluation() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/v1/admin/ops/panel-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question_id: questionId.trim() || undefined,
          options,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? data?.message ?? "Panel evaluation failed");
      } else {
        setResult(data);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Network error");
    } finally {
      setLoading(false);
    }
  }

  function updateVote(index: number, votes: number) {
    setOptions((prev) =>
      prev.map((opt, idx) => (idx === index ? { ...opt, votes: Math.max(0, votes) } : opt))
    );
  }

  function addOption() {
    const idx = options.length + 1;
    setOptions((prev) => [
      ...prev,
      { key: `opt_${idx}`, label: `Option ${idx}`, votes: 10 },
    ]);
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold tracking-tight text-tx">Panel-Test Entropy</h1>
            <Chip className="font-mono text-[11px]">ref: P11.36</Chip>
          </div>
          <p className="mt-1 text-sm text-tx2">
            Evaluate option vote distribution and normalized Shannon entropy before publishing a Drop.
          </p>
        </div>
      </header>

      {error ? <ErrorState title="Evaluation failed" message={error} onRetry={runEvaluation} /> : null}

      <Card className="space-y-4">
        <label className="block text-xs font-medium text-tx2">
          Optional Question ID (leave blank for simulated panel)
          <input
            type="text"
            value={questionId}
            onChange={(e) => setQuestionId(e.target.value)}
            placeholder="UUID of question to stamp"
            className="mt-1 w-full rounded-control border border-line bg-s2 px-3 py-2 font-mono text-sm text-tx"
          />
        </label>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-tx2">Simulated Panel Votes</span>
            <Button variant="secondary" size="sm" onClick={addOption}>+ Add Option</Button>
          </div>
          <div className="space-y-2">
            {options.map((opt, idx) => (
              <div key={opt.key} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  value={opt.label}
                  onChange={(e) =>
                    setOptions((prev) =>
                      prev.map((o, i) => (i === idx ? { ...o, label: e.target.value } : o))
                    )
                  }
                  className="sm:col-span-2 rounded-control border border-line bg-s2 px-3 py-2 text-sm text-tx"
                />
                <input
                  type="number"
                  min={0}
                  value={opt.votes}
                  onChange={(e) => updateVote(idx, Number(e.target.value))}
                  className="rounded-control border border-line bg-s2 px-3 py-2 font-mono text-sm text-tx tabular-nums"
                />
              </div>
            ))}
          </div>
        </div>

        <Button onClick={runEvaluation} disabled={loading}>
          {loading ? "Evaluating..." : "Run Entropy Evaluation"}
        </Button>
      </Card>

      {result ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <KpiCard label="Total Votes" value={result.total_votes} />
            <KpiCard label="Panel Entropy" value={result.panel_entropy.toFixed(3)} />
            <KpiCard label="Normalized Entropy" value={`${(result.normalized_entropy * 100).toFixed(1)}%`} />
            <KpiCard label="Skew Warning" value={result.has_skew_warnings ? "WARNING" : "CLEAN"} />
          </div>

          <Card className="space-y-3">
            <h2 className="font-display text-base font-bold text-tx">Option Breakdown</h2>
            <div className="divide-y divide-line">
              {result.options.map((opt) => (
                <div key={opt.key} className="flex items-center justify-between py-2.5 text-sm">
                  <div>
                    <span className="font-medium text-tx">{opt.label}</span>
                    <span className="ml-2 font-mono text-xs text-tx3">{opt.votes} votes ({opt.share_pct.toFixed(1)}%)</span>
                  </div>
                  <StatusChip
                    status={opt.skew_flag ? "warn" : "ok"}
                    label={opt.skew_flag ?? "Balanced"}
                  />
                </div>
              ))}
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
