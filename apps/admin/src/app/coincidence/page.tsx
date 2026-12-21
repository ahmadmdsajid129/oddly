"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { parseCsvLine } from "@oddly/shared/csv-line";

type Question = {
  id: string;
  prompt: string;
  option_a: string;
  option_b: string;
  status: string;
  reserve: boolean;
  language: string;
  topic: string;
  seen: number;
  reserved: number;
};
type Library = {
  questions: Question[];
  inventory: {
    available: number;
    english: number;
    low: number;
    critical: number;
    projected: number;
  };
  hasMore?: boolean;
  topics: string[];
};
const control = "min-h-11 rounded-m border border-line px-3 py-2 text-tx";

export default function CoincidencePage() {
  const [library, setLibrary] = useState<Library | null>(null);
  const [input, setInput] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("draft");
  const [page, setPage] = useState(0);
  const [withdraw, setWithdraw] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [language, setLanguage] = useState("en");
  const [topic, setTopic] = useState("general");
  const [languageFilter, setLanguageFilter] = useState("all");
  const [topicFilter, setTopicFilter] = useState("all");
  const [similar, setSimilar] = useState<{
    id: string;
    items: Array<{ id: string; prompt: string; score: number }>;
  } | null>(null);
  const generation = useRef(0);
  const load = useCallback(async () => {
    const request = ++generation.current;
    try {
      const query = new URLSearchParams({
        page: String(page),
        status: filter,
        language: languageFilter,
        topic: topicFilter,
      });
      const r = await fetch("/v1/admin/coincidence?" + query.toString(), { cache: "no-store" });
      if (!r.ok) throw Error("Unable to open the library.");
      const result = await r.json();
      if (request === generation.current) setLibrary(result);
    } catch (e) {
      if (request === generation.current) setMessage(String(e));
    }
  }, [page, filter, languageFilter, topicFilter]);
  useEffect(() => {
    void load();
    return () => {
      generation.current++;
    };
  }, [load]);
  async function mutate(path: string, body: unknown) {
    setBusy(true);
    try {
      const r = await fetch("/v1/admin/coincidence/" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await r.json();
      if (!r.ok)
        throw Error(result.error + (result.rows ? " at rows " + result.rows.join(", ") : ""));
      setMessage(
        path === "import"
          ? `${result.added} drafts added · ${result.duplicates} duplicates skipped`
          : `${result.changed} questions updated`
      );
      if (path === "import") setInput("");
      await load();
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  function importQuestions() {
    try {
      const lines = input
        .trim()
        .split(/\r?\n/)
        .filter((line) => line.trim());
      const headers = parseCsvLine(lines[0] ?? "").map((h) =>
        h.replace(/^\uFEFF/, "").toLowerCase()
      );
      const csv = ["prompt", "a", "b"].every((h) => headers.includes(h));
      const parsed = input.trim().startsWith("[")
        ? JSON.parse(input)
        : csv
          ? lines.slice(1).map((line) => {
              const fields = parseCsvLine(line);
              const row = Object.fromEntries(headers.map((h, i) => [h, fields[i]]));
              return {
                prompt: row.prompt,
                a: row.a,
                b: row.b,
                reserve: row.reserve?.toLowerCase() === "true",
                language: row.language || language,
                topic: row.topic || topic,
              };
            })
          : lines.map((line) => {
              const [prompt, a, b] = line.split("|").map((part) => part.trim());
              return { prompt, a, b, language, topic };
            });
      void mutate("import", parsed);
    } catch {
      setMessage(
        "Invalid input. Use JSON, CSV with prompt,a,b headers, or one question | option A | option B per line."
      );
    }
  }
  async function checkSimilar(id: string) {
    try {
      const response = await fetch("/v1/admin/coincidence/similar/" + encodeURIComponent(id), {
        cache: "no-store",
      });
      if (!response.ok) throw Error("Could not check similar questions.");
      setSimilar({ id, items: (await response.json()).similar });
    } catch (e) {
      setMessage(String(e));
    }
  }
  const visible =
    library?.questions.filter(
      (q) =>
        (filter === "all" ||
          q.status === filter ||
          (filter === "seen" && q.seen > 0) ||
          (filter === "unseen" && q.reserved === 0)) &&
        (languageFilter === "all" || q.language === languageFilter) &&
        (topicFilter === "all" || q.topic === topicFilter)
    ) ?? [];
  return (
    <main className="space-y-5 max-w-6xl">
      <header>
        <h1 className="font-display text-3xl font-bold text-tx">Final Coincidence Questions</h1>
        <p className="text-tx2">
          Approved questions automatically enter the assignment pool. Each account sees a question
          only once.
        </p>
      </header>
      {library && (
        <section className="grid gap-3 grid-cols-1 sm:grid-cols-3">
          {[
            ["Ready", library.inventory.available],
            ["Low coverage", library.inventory.low],
            ["Critical coverage", library.inventory.critical],
          ].map(([label, value]) => (
            <div key={label} className="border border-line rounded-m p-4">
              <p className="text-tx2">{label}</p>
              <p className="font-display text-2xl font-bold">{value}</p>
            </div>
          ))}
          {(library.inventory.english < 50 ||
            library.inventory.low > 0 ||
            library.inventory.projected > 0) && (
            <p role="alert" className="sm:col-span-3 font-bold">
              Question inventory needs replenishment. {library.inventory.english} English fallback
              questions ready. {library.inventory.projected} accounts could run out within seven
              days at their recent pace. Add and approve fresh prompts.
            </p>
          )}
        </section>
      )}
      <section className="border border-line rounded-m p-4 space-y-3">
        <h2 className="font-display text-xl font-bold">Add questions</h2>
        <label className="block text-tx2" htmlFor="question-import">
          Paste up to 1,000 rows (question | option A | option B), CSV with prompt,a,b headers, or a
          JSON array of prompt, a, b and optional reserve, language and topic.
        </label>
        <div className="grid sm:grid-cols-2 gap-2">
          <label>
            Default language{" "}
            <select
              className={control + " w-full"}
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              <option value="en">English</option>
              <option value="hi">Hindi</option>
              <option value="hinglish">Hinglish</option>
            </select>
          </label>
          <label>
            Default topic{" "}
            <input
              className={control + " w-full"}
              value={topic}
              maxLength={40}
              onChange={(e) => setTopic(e.target.value)}
            />
          </label>
        </div>
        <textarea
          id="question-import"
          className={control + " w-full min-h-36 bg-transparent"}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Your social battery is dead. | Cancel the plans | Go anyway"
        />
        <label className="block text-tx2">
          Upload CSV or JSON{" "}
          <input
            type="file"
            accept=".csv,.json"
            className="block min-h-11 max-w-full"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file && file.size <= 500_000) setInput(await file.text());
              else if (file) setMessage("File is too large.");
            }}
          />
        </label>
        <button className={control} disabled={busy || !input.trim()} onClick={importQuestions}>
          Import drafts
        </button>
      </section>
      {message && <p role="status">{message}</p>}
      <section className="border border-line rounded-m p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold">Question library</h2>
          <label>
            Filter{" "}
            <select
              className={control}
              value={filter}
              onChange={(e) => {
                setPage(0);
                setFilter(e.target.value);
              }}
            >
              {["draft", "approved", "retired", "withdrawn", "seen", "unseen", "all"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Language{" "}
            <select
              className={control}
              value={languageFilter}
              onChange={(e) => {
                setPage(0);
                setLanguageFilter(e.target.value);
              }}
            >
              {["all", "en", "hi", "hinglish"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Topic{" "}
            <select
              className={control}
              value={topicFilter}
              onChange={(e) => {
                setPage(0);
                setTopicFilter(e.target.value);
              }}
            >
              {["all", ...(library?.topics ?? [])].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          {filter === "draft" && visible.length > 0 && (
            <button
              className={control}
              disabled={busy}
              onClick={() =>
                void mutate("status", {
                  ids: visible.slice(0, 1000).map((q) => q.id),
                  status: "approved",
                })
              }
            >
              Approve visible batch ({Math.min(1000, visible.length)})
            </button>
          )}
        </div>
        <ul className="divide-y divide-line">
          {visible.map((q) => (
            <li key={q.id} className="py-3 flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-bold break-words">{q.prompt}</p>
                <p className="text-tx2 break-words">
                  {q.option_a} / {q.option_b}
                </p>
                <p className="text-xs text-tx2">
                  {q.status}
                  {q.reserve ? " · Reserve" : ""} · {q.language} · {q.topic} · {q.seen} seen ·{" "}
                  {q.reserved} reserved
                </p>
              </div>
              {q.status !== "withdrawn" && (
                <div className="flex flex-wrap gap-2">
                  <button
                    className={control}
                    disabled={busy}
                    onClick={() => void checkSimilar(q.id)}
                  >
                    Check similar
                  </button>
                  <button
                    className={control}
                    disabled={busy}
                    onClick={() =>
                      void mutate("status", {
                        ids: [q.id],
                        status: q.status === "approved" ? "retired" : "approved",
                      })
                    }
                  >
                    {q.status === "approved" ? "Retire" : "Approve"}
                  </button>
                  <button
                    className={control}
                    disabled={busy}
                    onClick={() => {
                      setWithdraw(q.id);
                      setReason("");
                    }}
                  >
                    Safety withdrawal
                  </button>
                </div>
              )}
              {similar?.id === q.id && (
                <div className="w-full border-t border-line pt-2 space-y-1 text-xs">
                  <div className="flex justify-between gap-2">
                    <strong>Possible similar prompts</strong>
                    <button className={control} onClick={() => setSimilar(null)}>
                      Close
                    </button>
                  </div>
                  {similar.items.length ? (
                    similar.items.map((item) => (
                      <p key={item.id}>
                        {item.prompt} · {Math.round(item.score * 100)}% concept overlap
                      </p>
                    ))
                  ) : (
                    <p>No close candidates found.</p>
                  )}
                </div>
              )}
              {withdraw === q.id && (
                <div className="w-full space-y-2">
                  <p className="text-xs text-tx2">
                    Withdraw unsafe content and replace unrevealed rounds. Completed records stay
                    intact.
                  </p>
                  <label className="block">
                    Reason{" "}
                    <input
                      className={control + " w-full"}
                      value={reason}
                      maxLength={300}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </label>
                  <button
                    disabled={busy || reason.trim().length < 5}
                    className={control}
                    onClick={() => {
                      void mutate("withdraw", { id: q.id, reason });
                      setWithdraw(null);
                    }}
                  >
                    Confirm safety withdrawal
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {!visible.length && <p className="text-tx2">No questions in this view.</p>}
        <div className="flex gap-2 items-center">
          <button
            className={control}
            disabled={busy || page === 0}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </button>
          <span>Page {page + 1}</span>
          <button
            className={control}
            disabled={busy || !library?.hasMore}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      </section>
    </main>
  );
}
