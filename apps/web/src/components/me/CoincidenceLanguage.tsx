"use client";

import { useEffect, useState } from "react";
import { deskAction } from "@/components/ui/DeskSketch";

const languages = [
  ["en", "English"],
  ["hi", "हिन्दी"],
  ["hinglish", "Hinglish"],
] as const;
export function CoincidenceLanguage() {
  const [language, setLanguage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/v1/me/coincidence-language", { cache: "no-store", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.language) setLanguage(data.language);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  if (!language) return null;
  async function save(next: string) {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/v1/me/coincidence-language", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: next }),
      });
      if (!r.ok) throw Error();
      setLanguage((await r.json()).language);
    } catch {
      setError("Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="border-t-2 border-dashed border-ink pt-3 space-y-2">
      <label htmlFor="coincidence-language" className="block font-display font-bold text-sm">
        Final Coincidence language
      </label>
      <p className="text-xs text-muted">
        When both Twins choose the same language, we look for a fresh question in that language
        first.
      </p>
      <select
        id="coincidence-language"
        value={language}
        disabled={busy}
        className={deskAction + " w-full min-h-11"}
        onChange={(e) => void save(e.target.value)}
      >
        {languages.map(([value, label]) => (
          <option value={value} key={value}>
            {label}
          </option>
        ))}
      </select>
      {error && (
        <p role="alert" className="text-xs font-bold">
          {error}
        </p>
      )}
    </div>
  );
}
