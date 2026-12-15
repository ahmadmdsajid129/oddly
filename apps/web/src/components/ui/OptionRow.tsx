"use client";

import React from "react";
import { Check } from "lucide-react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { feedback } from "@/lib/feedback";

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

export interface OptionRowProps {
  label: string;
  selected?: boolean;
  locked?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  className?: string;
  leftAdornment?: React.ReactNode;
  "data-testid"?: string;
}

export function OptionRow({
  label,
  selected = false,
  locked = false,
  disabled = false,
  onClick,
  className,
  leftAdornment,
  "data-testid": testId,
}: OptionRowProps) {
  const handleClick = () => {
    if (disabled || locked) return;
    feedback.triggerHaptic("select");
    feedback.playSound("tick");
    onClick?.();
  };

  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={selected}
      disabled={disabled || locked}
      onClick={handleClick}
      className={cn(
        "w-full min-h-[56px] px-5 py-3.5 rounded-[20px] border-[1.5px] font-display font-bold text-button text-ink text-left transition-all duration-[140ms] ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center justify-between gap-3 select-none cursor-pointer outline-none",
        selected
          ? "bg-lavender border-violet shadow-[4px_4px_0_var(--plate-b,#3DDBB0)]"
          : "bg-paper border-ink/12 shadow-[0_14px_28px_-20px_rgba(20,18,58,0.22)] hover:border-ink/25",
        locked && !selected && "opacity-60 pointer-events-none",
        disabled && "pointer-events-none opacity-50",
        className
      )}
    >
      <div className="flex items-center gap-3 flex-1 min-w-0">
        {leftAdornment && <span className="shrink-0">{leftAdornment}</span>}
        <span className="truncate">{label}</span>
      </div>

      {selected && (
        <span className="w-6 h-6 rounded-full bg-ink text-paper flex items-center justify-center shrink-0">
          <Check className="w-4 h-4 stroke-[3]" />
        </span>
      )}
    </button>
  );
}

