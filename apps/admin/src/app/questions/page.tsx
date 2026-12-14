"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Smartphone, Library } from "lucide-react";
import { PhonePreview, type PreviewQuestion } from "@/components/PhonePreview";

interface LibraryItem {
  id: string;
  lane_slug: string;
  drop_date: string;
  position: number;
  format: string;
  prompt: string;
}

export default function QuestionsPage() {
  const [library, setLibrary] = useState<LibraryItem[]>([]);
  const [filterLane, setFilterLane] = useState<string>("all");
  const [draft, setDraft] = useState<PreviewQuestion>({
    lane: "everyday",
    format: "pick1",
    prompt: "On a rainy Sunday morning, what is your ideal first hour?",
    options: ["Hot chai & quiet window", "Back to sleep immediately"],
  });

  useEffect(() => {
    fetch("/v1/admin/ops/overview", {
      headers: { "x-admin-role": "owner", "x-admin-id": "admin_ui" },
    })
      .then((r) => r.json())
      .then((json) => {
        if (json?.ok && Array.isArray(json.questions_library)) {
          setLibrary(json.questions_library);
        }
      })
      .catch(() => {});
  }, []);

  const filtered =
    filterLane === "all" ? library : library.filter((q) => q.lane_slug === filterLane);

  const handleFormatChange = (fmt: PreviewQuestion["format"]) => {
    let options = draft.options;
    if (fmt === "slider7" || fmt === "say_it") options = [];
    else if (fmt === "pick2of6" && options.length < 6) {
      options = ["One", "Two", "Three", "Four", "Five", "Six"];
    } else if (fmt === "rank3" && options.length < 3) {
      options = ["First choice", "Second choice", "Third choice"];
    } else if ((fmt === "pick1" || fmt === "scene") && options.length < 2) {
      options = ["Option A", "Option B"];
    }
    setDraft({ ...draft, format: fmt, options });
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
            <h1 className="text-xl font-extrabold">Question Library &amp; Polymorphic Editor</h1>
          </div>
          <Link
            href="/import"
            className="min-h-[44px] px-4 py-2 rounded-lg bg-violet text-cream text-xs font-bold flex items-center"
          >
            Bulk Batch Importer →
          </Link>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left: Editor */}
          <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-4">
            <h2 className="font-bold text-sm uppercase tracking-wider text-mint">Polymorphic Editor</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs space-y-1">
                <span className="text-cream/70">Lane</span>
                <select
                  value={draft.lane}
                  onChange={(e) => setDraft({ ...draft, lane: e.target.value })}
                  className="w-full min-h-[44px] px-3 rounded-lg bg-ink border border-cream/30 text-sm"
                >
                  <option value="everyday">everyday</option>
                  <option value="memes">memes</option>
                </select>
              </label>
              <label className="text-xs space-y-1">
                <span className="text-cream/70">Format</span>
                <select
                  value={draft.format}
                  onChange={(e) => handleFormatChange(e.target.value as PreviewQuestion["format"])}
                  className="w-full min-h-[44px] px-3 rounded-lg bg-ink border border-cream/30 text-sm"
                >
                  <option value="pick1">pick1</option>
                  <option value="pick2of6">pick2of6</option>
                  <option value="rank3">rank3</option>
                  <option value="slider7">slider7</option>
                  <option value="scene">scene</option>
                  <option value="say_it">say_it (Gate G4)</option>
                </select>
              </label>
            </div>

            <label className="block text-xs space-y-1">
              <span className="text-cream/70">Prompt</span>
              <textarea
                rows={3}
                value={draft.prompt}
                onChange={(e) => setDraft({ ...draft, prompt: e.target.value })}
                className="w-full p-3 rounded-lg bg-ink border border-cream/30 text-sm"
              />
            </label>

            {draft.format !== "slider7" && draft.format !== "say_it" && (
              <div className="space-y-2">
                <div className="text-xs text-cream/70">Options ({draft.options.length})</div>
                {draft.options.map((opt, idx) => (
                  <input
                    key={idx}
                    type="text"
                    value={opt}
                    onChange={(e) => {
                      const next = [...draft.options];
                      next[idx] = e.target.value;
                      setDraft({ ...draft, options: next });
                    }}
                    className="w-full min-h-[44px] px-3 rounded-lg bg-ink border border-cream/30 text-sm"
                  />
                ))}
              </div>
            )}
          </section>

          {/* Right: Live Phone Preview */}
          <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 font-bold text-sm uppercase tracking-wider text-sun">
              <Smartphone className="w-4 h-4" />
              <span>Live Phone Preview (340px)</span>
            </div>
            <PhonePreview question={draft} />
          </section>
        </div>

        {/* Question Library Browser */}
        <section className="bg-cream/5 border border-cream/20 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-bold text-sm">
              <Library className="w-4 h-4 text-mint" />
              <span>Question Library ({filtered.length})</span>
            </div>
            <select
              value={filterLane}
              onChange={(e) => setFilterLane(e.target.value)}
              className="min-h-[40px] px-3 rounded-lg bg-ink border border-cream/30 text-xs"
            >
              <option value="all">All lanes</option>
              <option value="everyday">everyday</option>
              <option value="memes">memes</option>
            </select>
          </div>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {filtered.map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() =>
                  setDraft({
                    lane: q.lane_slug,
                    format: (["pick1", "pick2of6", "rank3", "slider7", "scene"].includes(q.format)
                      ? q.format
                      : "pick1") as PreviewQuestion["format"],
                    prompt: q.prompt,
                    options: q.format === "slider7" ? [] : ["Option A", "Option B"],
                  })
                }
                className="w-full text-left p-3 rounded-lg bg-ink border border-cream/20 hover:border-mint text-xs space-y-1"
              >
                <div className="text-cream/60">
                  {q.lane_slug} • {q.drop_date} • Q{q.position} • {q.format}
                </div>
                <div className="font-bold text-sm">{q.prompt}</div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

