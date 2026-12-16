"use client";

import React from "react";
import { Card, EmptyState, Chip } from "@/components/kit";

export function StageStubPage({
  title,
  stage,
  description,
}: {
  title: string;
  stage: string;
  description: string;
}) {
  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-tx">{title}</h1>
          <p className="text-xs text-tx2">{description}</p>
        </div>
        <Chip>Scheduled: {stage}</Chip>
      </header>
      <Card>
        <EmptyState
          title={`${title} — Ready in ${stage}`}
          reason="Shell route and navigation wired. Live data and actions land in the matching ADM1 stage."
        />
      </Card>
    </div>
  );
}

