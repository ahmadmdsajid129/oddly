"use client";

import React, { useEffect, useState } from "react";
import { ResponsiveDialog } from "@/components/ui/Dialogs";
import { Checkbox } from "@/components/ui/FormControls";
import { deskAction } from "@/components/ui/DeskSketch";
import { ArrowRight, ShieldCheck } from "lucide-react";

interface AgeGateModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void | Promise<void>;
  onUnder18: () => void;
  confirmLabel?: string;
}

export function AgeGateModal({
  open,
  onOpenChange,
  onConfirm,
  onUnder18,
  confirmLabel = "Continue to today's five",
}: AgeGateModalProps) {
  const [agreed, setAgreed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) {
      setAgreed(false);
      setError("");
    }
  }, [open]);

  async function confirm() {
    if (!agreed || saving) return;
    setSaving(true);
    setError("");
    try {
      await onConfirm();
    } catch {
      setError("Age confirmation could not be saved. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(next) => {
        if (!saving) onOpenChange(next);
      }}
      title="Before you play"
      description="A quick age confirmation is all you need to play."
      deskArt="match"
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3 rounded-m border-2 border-ink bg-lavender p-3">
          <div className="shrink-0 w-[76px] h-[76px] -rotate-6 border-2 border-ink border-dashed bg-sun rounded-m shadow-sticker flex flex-col items-center justify-center">
            <span className="font-display text-3xl leading-none font-extrabold">18+</span>
            <span className="text-[11px] font-display font-bold">Adults only</span>
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-lg font-extrabold leading-tight">
              Are you 18 or older?
            </h3>
            <p className="text-xs text-ink mt-1">
              OmeTwin is for adults. You can play as a guest without creating an account.
            </p>
          </div>
        </div>

        <div className="rounded-m border-[2.5px] border-ink bg-paper shadow-sticker">
          <Checkbox
            checked={agreed}
            disabled={saving}
            onChange={(checked: boolean) => setAgreed(checked)}
            label={
              <span className="font-display font-bold text-sm">
                I confirm that I am 18 years of age or older
              </span>
            }
            className={
              "min-h-[64px] !border-0 p-3 focus-within:ring-2 focus-within:ring-violet " +
              (agreed ? "!bg-mint/30" : "")
            }
          />
        </div>
        {error && (
          <p role="alert" className="text-sm font-bold">
            {error}
          </p>
        )}
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            className={
              deskAction +
              " w-full justify-center !bg-mint disabled:opacity-50 disabled:cursor-not-allowed"
            }
            disabled={!agreed || saving}
            onClick={confirm}
          >
            {saving ? "Saving age confirmation…" : confirmLabel}
            <ArrowRight size={18} className="shrink-0" />
          </button>

          <button
            type="button"
            className={deskAction + " w-full justify-center"}
            onClick={onUnder18}
            disabled={saving}
          >
            I am under 18
          </button>
        </div>
        <div className="flex gap-2 items-start border-t-2 border-dashed border-ink pt-3">
          <ShieldCheck size={17} className="shrink-0" />
          <p className="text-xs text-muted">
            Your age confirmation enables play. We never ask for your phone number or password.
          </p>
        </div>
      </div>
    </ResponsiveDialog>
  );
}
