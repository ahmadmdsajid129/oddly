"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Upload, CheckCircle2, AlertTriangle } from "lucide-react";

const SAMPLE_JSON = JSON.stringify(
  {
    drops: [
      {
        lane: "everyday",
        drop_date: "2027-01-15",
        questions: [
          {
            position: 1,
            format: "pick1",
            prompt: "Morning chai or filter coffee?",
            options: [
              { value: "chai", label: "Masala Chai" },
              { value: "coffee", label: "Filter Coffee" },
            ],
            tags: ["food-style"],
          },
          {
            position: 2,
            format: "slider7",
            prompt: "How early do you wake up on Sunday?",
            options: [],
            tags: ["sleep-and-time"],
          },
          {
            position: 3,
            format: "pick2of6",
            prompt: "Pick two desk essentials:",
            options: [
              { value: "a", label: "Mug" },
              { value: "b", label: "Lamp" },
              { value: "c", label: "Pen" },
              { value: "d", label: "Notebook" },
              { value: "e", label: "Plant" },
              { value: "f", label: "Clock" },
            ],
            tags: ["daily-habits"],
          },
          {
            position: 4,
            format: "rank3",
            prompt: "Rank these tea-time snacks:",
            options: [
              { value: "x", label: "Samosa" },
              { value: "y", label: "Popcorn" },
              { value: "z", label: "Roasted peanuts" },
            ],
            tags: ["food-style"],
          },
          {
            position: 5,
            format: "pick1",
            prompt: "Window seat or aisle seat?",
            options: [
              { value: "window", label: "Window" },
              { value: "aisle", label: "Aisle" },
            ],
            tags: ["quirks"],
          },
        ],
      },
    ],
  },
  null,
  2
);

export default function BulkImportPage() {
  const [jsonText, setJsonText] = useState(SAMPLE_JSON);
  const [result, setResult] = useState<{
    ok: boolean;
    dryRun?: boolean;
    importedDrops?: number;
    importedQuestions?: number;
    audit_id?: string | null;
    errors?: string[];
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const runImport = async (dryRun: boolean) => {
    setBusy(true);
    setResult(null);
    try {
      const parsed = JSON.parse(jsonText);
      const drops = Array.isArray(parsed) ? parsed : parsed.drops;
      const res = await fetch("/v1/admin/ops/drops/import", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-role": "owner",
          "x-admin-id": "admin_importer_ui",
        },
        body: JSON.stringify({ drops, dry_run: dryRun, reason: "Mission Control JSON batch import" }),
      });
      const data = await res.json();
      setResult(data);
    } catch (err) {
      setResult({ ok: false, errors: [err instanceof Error ? err.message : "Invalid JSON"] });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-ink text-cream p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <header className="flex items-center justify-between border-b border-cream/20 pb-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="min-h-[44px] px-3 py-2 rounded-lg border border-cream/30 text-xs font-bold flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Mission Control</span>
            </Link>
            <h1 className="text-xl font-extrabold">Bulk JSON Batch Importer &amp; Validator</h1>
          </div>
          <Link
            href="/questions"
            className="min-h-[44px] px-4 py-2 rounded-lg border border-cream/30 text-xs font-bold flex items-center"
          >
            Question Editor
          </Link>
        </header>

        <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-4">
          <p className="text-xs text-cream/70">
            Validates 5-question Drops, format option counts, Memes lane isolation, and Section 9.1 forbidden topics.
          </p>
          <textarea
            rows={16}
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            className="w-full p-3 rounded-lg bg-ink border border-cream/30 font-mono text-xs text-cream"
          />
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => runImport(true)}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-sun text-ink font-bold text-xs"
            >
              Dry Run / Validate Only
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => runImport(false)}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-violet text-cream font-bold text-xs flex items-center gap-1.5"
            >
              <Upload className="w-4 h-4" />
              <span>Commit Import</span>
            </button>
          </div>
        </section>

        {result && (
          <div
            className={`rounded-xl border p-4 text-xs space-y-2 ${
              result.ok ? "border-mint bg-mint/10" : "border-coral bg-coral/10"
            }`}
          >
            <div className="font-bold flex items-center gap-2">
              {result.ok ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-mint" />
                  <span>
                    {result.dryRun ? "Validation Passed (Dry Run)" : "Import Committed"} —{" "}
                    {result.importedDrops} Drops / {result.importedQuestions} Questions
                    {result.audit_id ? ` (Audit ${result.audit_id})` : ""}
                  </span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 text-coral" />
                  <span>Validation Failed</span>
                </>
              )}
            </div>
            {result.errors && result.errors.length > 0 && (
              <ul className="list-disc pl-5 space-y-1 text-coral">
                {result.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

