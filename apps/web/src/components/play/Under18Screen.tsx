"use client";

import React from "react";
import { BrandMark } from "@/components/icons";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";

interface Under18ScreenProps {
  onBack: () => void;
}

export function Under18Screen({ onBack }: Under18ScreenProps) {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-4 relative z-10">
      <div className="max-w-md w-full p-5 sm:p-8 text-center space-y-4 rounded-l border-[2.5px] border-ink bg-paper shadow-sticker">
        <div className="flex justify-center">
          <BrandMark size={48} />
        </div>

        <DeskSketch kind="account" className="size-12 mx-auto -rotate-6" />

        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold font-display text-ink">
            Thanks for visiting OmeTwin
          </h1>
          <p className="text-sm text-muted leading-relaxed">
            Because of privacy regulations (including India&apos;s Digital Personal Data Protection
            Act) and our commitment to user safety, OmeTwin is strictly restricted to adults aged 18
            and older.
          </p>
        </div>

        <div className="p-3 rounded-m bg-cream border-2 border-dashed border-ink text-sm text-ink leading-relaxed">
          No age confirmation or game answers were submitted.
        </div>

        <button type="button" className={deskAction + " w-full justify-center"} onClick={onBack}>
          Back to Homepage
        </button>
      </div>
    </main>
  );
}
