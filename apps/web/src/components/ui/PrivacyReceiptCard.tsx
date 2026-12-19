"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown, Download, Trash2 } from "lucide-react";
import { DeskSketch, deskAction } from "./DeskSketch";

interface ReceiptItem {
  category: string;
  count: number;
  note: string;
}
export function PrivacyReceiptCard({
  owner,
  onExport,
  onDelete,
  busy,
}: {
  owner: string;
  onExport: () => void;
  onDelete: () => void;
  busy: boolean;
}) {
  const receipt = useQuery({
    queryKey: ["me-receipt", owner],
    queryFn: async () => {
      const response = await fetch("/v1/me/privacy-receipt", {
        credentials: "include",
        cache: "no-store",
      });
      if (response.status === 401) return null;
      if (!response.ok) throw Error("Could not load receipt");
      const data = await response.json();
      if (!data.ok || !Array.isArray(data.items)) throw Error("Invalid receipt");
      return data.items as ReceiptItem[];
    },
    retry: false,
    gcTime: 0,
  });
  return (
    <section
      aria-label="Your data"
      data-testid="privacy-receipt-card"
      className="min-w-0 rounded-l border-[2.5px] border-ink bg-paper shadow-sticker p-4 sm:p-5 space-y-3"
    >
      <header className="flex gap-3 items-center">
        <DeskSketch kind="history" className="size-10 -rotate-3" />
        <div>
          <h2 className="font-display font-extrabold text-lg">Your data receipt</h2>
          <p className="text-xs text-muted">See what we store and manage your information.</p>
        </div>
      </header>
      {receipt.isPending ? (
        <p role="status" className="text-sm text-muted">
          Checking your data…
        </p>
      ) : receipt.isError ? (
        <button type="button" className={deskAction} onClick={() => void receipt.refetch()}>
          Retry data receipt
        </button>
      ) : receipt.data === null ? (
        <p className="text-sm text-muted">
          Play your first Drop or sign in to view and manage your stored data.
        </p>
      ) : (
        receipt.data && (
          <>
            <details className="border-2 border-dashed border-ink rounded-m bg-cream p-3">
              <summary className="min-h-11 flex items-center justify-between gap-2 cursor-pointer font-display font-bold text-sm">
                View stored records <ChevronDown size={16} />
              </summary>
              <ul className="divide-y divide-ink/20">
                {receipt.data.map((item) => (
                  <li key={item.category} className="flex items-start justify-between gap-2 py-2">
                    <div className="min-w-0">
                      <span className="font-display font-bold text-sm">{item.category}</span>
                      <p className="text-xs text-muted">{item.note}</p>
                    </div>
                    <strong className="shrink-0 rounded-m bg-lavender border border-ink px-2 py-1 font-display text-sm">
                      {item.count}
                    </strong>
                  </li>
                ))}
              </ul>
            </details>
            <div className="grid gap-2 sm:grid-cols-2">
              <button className={deskAction} type="button" disabled={busy} onClick={onExport}>
                <Download size={18} className="shrink-0" /> Export my data
              </button>
              <button
                type="button"
                className={deskAction + " !bg-coral/20"}
                disabled={busy}
                onClick={onDelete}
              >
                <Trash2 size={18} className="shrink-0" /> Erase my data
              </button>
            </div>
          </>
        )
      )}
    </section>
  );
}
