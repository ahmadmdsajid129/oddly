"use client";

import React from "react";

export interface PreviewQuestion {
  lane: string;
  format: "pick1" | "pick2of6" | "rank3" | "slider7" | "scene" | "say_it";
  prompt: string;
  options: string[];
}

export function PhonePreview({ question }: { question: PreviewQuestion }) {
  return (
    <div
      data-testid="phone-preview-frame"
      className="w-[340px] mx-auto rounded-[28px] border-[4px] border-cream/80 bg-cream text-ink p-5 shadow-xl space-y-4"
    >
      <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted">
        <span className="px-2 py-0.5 rounded-full bg-lavender border border-ink">{question.lane}</span>
        <span>{question.format}</span>
      </div>

      <h3 className="text-lg font-extrabold leading-snug text-ink">
        {question.prompt.trim() || "Enter a question prompt..."}
      </h3>

      {question.format === "slider7" ? (
        <div className="space-y-2 pt-2">
          <input type="range" min={1} max={7} defaultValue={4} className="w-full accent-violet" />
          <div className="flex justify-between text-[11px] font-bold text-muted">
            <span>1 (Low)</span>
            <span>4</span>
            <span>7 (High)</span>
          </div>
        </div>
      ) : question.format === "say_it" ? (
        <div className="space-y-2 pt-1">
          <textarea
            readOnly
            rows={3}
            placeholder="Free-text response (Gate G4, <= 140 chars)..."
            className="w-full p-3 rounded-xl bg-paper border-[2px] border-ink text-xs text-muted"
          />
          <div className="text-[11px] font-bold text-muted text-right">0 / 140</div>
        </div>
      ) : (
        <div className="space-y-2">
          {question.options.map((opt, idx) => (
            <div
              key={`${idx}-${opt}`}
              className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-paper border-[2px] border-ink text-sm font-bold flex items-center justify-between"
            >
              <span>{opt || `Option ${idx + 1}`}</span>
              {question.format === "rank3" && (
                <span className="text-xs text-muted">#{idx + 1}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

