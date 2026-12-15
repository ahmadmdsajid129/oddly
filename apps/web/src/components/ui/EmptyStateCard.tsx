"use client";

import React from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";

export interface EmptyStateCardProps {
  title: string;
  description: string;
  ctaLabel?: string;
  ctaHref?: string;
  onCtaClick?: () => void;
  icon?: React.ReactNode;
}

export function EmptyStateCard({
  title,
  description,
  ctaLabel,
  ctaHref,
  onCtaClick,
  icon,
}: EmptyStateCardProps) {
  return (
    <div className="p-6 sm:p-8 rounded-[28px] bg-paper/90 backdrop-blur-sm border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] text-center space-y-3">
      <div className="w-12 h-12 rounded-pill bg-lavender/70 border border-ink/12 mx-auto flex items-center justify-center text-violet">
        {icon ?? <Sparkles className="w-5 h-5" />}
      </div>
      <h2 className="font-display text-lg font-extrabold text-ink">{title}</h2>
      <p className="font-body text-sm text-muted max-w-sm mx-auto leading-relaxed">
        {description}
      </p>
      {ctaLabel && ctaHref && (
        <div className="pt-1">
          <Link href={ctaHref}>
            <Button variant="primary" size="md">
              {ctaLabel}
            </Button>
          </Link>
        </div>
      )}
      {ctaLabel && !ctaHref && onCtaClick && (
        <div className="pt-1">
          <Button variant="primary" size="md" onClick={onCtaClick}>
            {ctaLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

