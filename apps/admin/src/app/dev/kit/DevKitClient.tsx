"use client";

import React, { useState } from "react";
import {
  Button,
  Card,
  Chip,
  DiffDialog,
  Drawer,
  EmptyState,
  ErrorState,
  Kbd,
  KpiCard,
  LaneGlyph,
  PulseDot,
  Skeleton,
  StatusChip,
  ToastProvider,
  useAdminToast,
  VirtualTable,
} from "@/components/kit";

interface DemoRow {
  id: string;
  lane: string;
  status: "ok" | "warn" | "danger";
  count: number;
}

const DEMO_ROWS: DemoRow[] = Array.from({ length: 250 }, (_, i) => ({
  id: `q_${String(i + 1).padStart(4, "0")}`,
  lane: i % 3 === 0 ? "everyday" : i % 3 === 1 ? "memes" : "situations",
  status: i % 7 === 0 ? "warn" : i % 11 === 0 ? "danger" : "ok",
  count: (i * 17) % 900,
}));

function DevKitInner() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [diffOpen, setDiffOpen] = useState(false);
  const { pushToast } = useAdminToast();

  return (
    <main className="min-h-screen bg-bg text-tx p-4 sm:p-8 max-w-6xl mx-auto space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-tx">
            Control Room UI Kit
          </h1>
          <p className="text-xs text-tx2">
            Stage A1 Foundations · Dark Operations Theme · Dev Only
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PulseDot status="ok" label="Healthy" />
          <Kbd>⌘K</Kbd>
          <Kbd>?</Kbd>
        </div>
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Players today"
          value="1,284"
          delta="+8.2%"
          sparkline={[410, 480, 530, 620, 790, 950, 1120, 1284]}
        />
        <KpiCard
          label="Submissions today"
          value="1,105"
          delta="86%"
          sparkline={[320, 390, 460, 580, 710, 880, 990, 1105]}
        />
        <KpiCard label="Content runway" value="14d" delta="Everyday" />
        <KpiCard label="p95 API latency" value="—" notBuilt />
      </section>

      <Card className="space-y-4">
        <h2 className="font-display text-sm font-bold text-tx">
          Buttons, Chips &amp; Lane Glyphs
        </h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="primary" size="sm" onClick={() => pushToast("Saved change", "ok")}>
            Primary Action
          </Button>
          <Button variant="secondary" size="sm" onClick={() => setDrawerOpen(true)}>
            Open Drawer
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setDiffOpen(true)}>
            Preview Diff
          </Button>
          <Button variant="danger" size="sm" onClick={() => pushToast("Kill-switch requires step-up", "danger")}>
            Danger
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <StatusChip status="ok" label="Open" />
          <StatusChip status="warn" label="Runway < 14d" />
          <StatusChip status="danger" label="SLA Breach" />
          <StatusChip status="info" label="Scheduled" />
          <Chip>ref: A1</Chip>
          <LaneGlyph slug="everyday" />
          <LaneGlyph slug="memes" />
          <LaneGlyph slug="situations" />
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-tx">
            VirtualTable (250 items, windowed DOM)
          </h2>
          <span className="font-mono text-xs text-tx3">40px row density</span>
        </div>
        <VirtualTable
          rows={DEMO_ROWS}
          rowKey={(r) => r.id}
          viewportHeightPx={240}
          columns={[
            {
              key: "id",
              header: "ID",
              render: (r) => <span className="font-mono text-tx2">{r.id}</span>,
            },
            {
              key: "lane",
              header: "Lane",
              render: (r) => <LaneGlyph slug={r.lane} />,
            },
            {
              key: "status",
              header: "Status",
              render: (r) => <StatusChip status={r.status} label={r.status.toUpperCase()} />,
            },
            {
              key: "count",
              header: "Uses",
              align: "right",
              render: (r) => <span className="font-mono text-tx">{r.count}</span>,
            },
          ]}
        />
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Skeleton className="h-36" />
        <EmptyState
          title="No open reports"
          reason="All player reports have been triaged within SLA."
        />
        <ErrorState
          message="Upstream snapshot timed out after 2000ms."
          requestId="req_a1b2c3d4"
          onRetry={() => pushToast("Retrying...", "info")}
        />
      </div>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Inspect Item"
        subtitle="Keyboard: Esc closes and restores focus"
      >
        <p className="text-sm text-tx2">
          Drawer content renders inside Control Room surface s1 with hairline borders.
        </p>
      </Drawer>

      <DiffDialog
        open={diffOpen}
        onClose={() => setDiffOpen(false)}
        onConfirm={() => {
          setDiffOpen(false);
          pushToast("Config diff applied", "ok");
        }}
        title="Confirm Config Change"
        before={{ "timing.drop_open_time_ist": "07:00:00" }}
        after={{ "timing.drop_open_time_ist": "07:05:00" }}
      />
    </main>
  );
}

export default function DevKitClient() {
  return (
    <ToastProvider>
      <DevKitInner />
    </ToastProvider>
  );
}

