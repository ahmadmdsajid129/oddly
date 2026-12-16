"use client";

import React, { useMemo, useState } from "react";
import { Upload, CheckCircle2, AlertTriangle } from "lucide-react";
import { Button, Card, Dialog, StatusChip, useAdminToast } from "@/components/kit";
import { validateImportJsonText } from "@/lib/importer-validator";

export default function BulkImporterPage() {
  const { pushToast } = useAdminToast();
  const [rawText, setRawText] = useState("");
  const [dryRunResult, setDryRunResult] = useState<string | null>(null);
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [confirmCount, setConfirmCount] = useState("");
  const [busy, setBusy] = useState(false);

  const validation = useMemo(() => {
    if (!rawText.trim()) return null;
    return validateImportJsonText(rawText);
  }, [rawText]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    setDryRunResult(null);
  };

  const handleDryRun = async () => {
    if (!validation?.ok) return;
    setBusy(true);
    try {
      const res = await fetch("/v1/admin/ops/drops/import", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-idempotency-key": `dry_${validation.contentHash}`,
        },
        body: JSON.stringify({ dryRun: true, payload: JSON.parse(rawText) }),
      });
      const json = await res.json().catch(() => ({}));
      setDryRunResult(
        res.ok
          ? `Dry run OK (${validation.dropsCount} drops, hash ${validation.contentHash})`
          : json?.message || `HTTP ${res.status}`
      );
    } catch (err) {
      setDryRunResult(err instanceof Error ? err.message : "Dry run failed");
    } finally {
      setBusy(false);
    }
  };

  const handleCommit = async () => {
    if (!validation?.ok) return;
    if (Number(confirmCount.trim()) !== validation.dropsCount) {
      pushToast(`Type ${validation.dropsCount} to confirm commit.`, "danger");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/v1/admin/ops/drops/import", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-idempotency-key": `commit_${validation.contentHash}`,
        },
        body: JSON.stringify({ dryRun: false, payload: JSON.parse(rawText) }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.ok) {
        pushToast(`Imported ${validation.dropsCount} drops (hash ${validation.contentHash})`, "ok");
        setStepUpOpen(false);
      } else {
        pushToast(json?.message || `Import failed (HTTP ${res.status})`, "danger");
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-2xl font-bold text-tx">Bulk Importer</h1>
        <p className="text-xs text-tx2">
          Max 2 MB JSON · Idempotent content hash · Step-up confirmation required on commit
        </p>
      </header>

      <Card className="space-y-4">
        <label className="flex flex-col items-center justify-center p-6 rounded-control border border-dashed border-line-strong bg-bg/60 cursor-pointer hover:bg-s2/40 transition-colors">
          <Upload className="w-6 h-6 text-violet mb-2" />
          <span className="text-xs font-medium text-tx">Drop or choose a .json Drop schedule file</span>
          <input
            type="file"
            accept=".json,application/json"
            onChange={(e) => void handleFile(e.target.files?.[0])}
            className="sr-only"
          />
        </label>

        <textarea
          value={rawText}
          onChange={(e) => {
            setRawText(e.target.value);
            setDryRunResult(null);
          }}
          rows={10}
          placeholder='{"drops":[{"drop_date":"2026-12-25","lane":"everyday","questions":[...]}]}'
          className="w-full p-3 rounded-control bg-bg border border-line font-mono text-xs text-tx outline-none focus:border-violet"
        />

        {validation && (
          <div className="p-4 rounded-control bg-s2 border border-line space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusChip
                  status={validation.ok ? "ok" : "danger"}
                  label={validation.ok ? "Valid Batch" : `${validation.issues.length} Issue(s)`}
                />
                <span className="font-mono text-tx2">
                  {validation.dropsCount} drops · {validation.questionsCount} questions · hash {validation.contentHash}
                </span>
              </div>
              {validation.dates.length > 0 && (
                <span className="font-mono text-tx3">
                  Dates: {validation.dates.slice(0, 5).join(", ")}
                  {validation.dates.length > 5 ? "…" : ""}
                </span>
              )}
            </div>

            {validation.issues.length > 0 && (
              <ul className="space-y-1 text-danger-tx">
                {validation.issues.map((iss, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span className="font-mono">[{iss.rule}]</span>
                    <span>{iss.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {dryRunResult && (
          <div className="p-3 rounded-control bg-mint/10 border border-mint/30 text-xs text-mint flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{dryRunResult}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={!validation?.ok || busy}
            onClick={() => void handleDryRun()}
          >
            Dry Run
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={!validation?.ok || busy}
            onClick={() => {
              setConfirmCount("");
              setStepUpOpen(true);
            }}
          >
            Commit Import
          </Button>
        </div>
      </Card>

      <Dialog
        open={stepUpOpen}
        onClose={() => setStepUpOpen(false)}
        title="Confirm Import Commit"
      >
        <div className="space-y-3 text-xs">
          <p className="text-tx2">
            Type the exact number of drops to import (<strong>{validation?.dropsCount ?? 0}</strong>):
          </p>
          <input
            type="text"
            value={confirmCount}
            onChange={(e) => setConfirmCount(e.target.value)}
            className="w-full min-h-[38px] px-3 rounded-control bg-bg border border-line font-mono text-tx"
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setStepUpOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" isLoading={busy} onClick={() => void handleCommit()}>
              Confirm Commit
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
