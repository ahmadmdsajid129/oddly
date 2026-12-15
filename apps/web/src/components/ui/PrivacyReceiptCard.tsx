"use client";

import React, { useEffect, useState } from "react";
import { Shield, Download, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

interface ReceiptItem {
  category: string;
  count: number;
  note: string;
}

export function PrivacyReceiptCard({
  isAuthenticated,
  onExport,
  onDelete,
}: {
  isAuthenticated: boolean;
  onExport?: () => void;
  onDelete?: () => void;
}) {
  const [items, setItems] = useState<ReceiptItem[] | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    fetch("/v1/me/privacy-receipt", { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.ok && Array.isArray(data.items)) {
          setItems(data.items);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  return (
    <section
      data-testid="privacy-receipt-card"
      className="p-5 rounded-[28px] bg-paper/90 backdrop-blur-sm border-[1.5px] border-ink/12 shadow-[0_24px_48px_-28px_rgba(20,18,58,0.28)] space-y-3"
    >
      <div className="flex items-center gap-2">
        <Shield className="w-5 h-5 text-violet" />
        <h3 className="font-display text-base font-extrabold text-ink">
          Privacy Receipt (What We Store)
        </h3>
      </div>

      {!isAuthenticated ? (
        <p className="font-body text-xs text-muted">
          Guest picks stay on this device until you sign in. No name, phone number, or IP address is stored.
        </p>
      ) : !items ? (
        <p className="font-body text-xs text-muted">Loading your server receipt...</p>
      ) : (
        <ul className="divide-y divide-ink/10 text-xs">
          {items.map((item) => (
            <li key={item.category} className="py-2 flex items-center justify-between gap-2">
              <div>
                <div className="font-display font-bold text-ink">{item.category}</div>
                <div className="font-body text-muted">{item.note}</div>
              </div>
              <span className="font-display font-extrabold text-ink tabular-nums px-2.5 py-0.5 rounded-pill bg-lavender/70">
                {item.count}
              </span>
            </li>
          ))}
        </ul>
      )}

      {(onExport || onDelete) && (
        <div className="flex flex-wrap gap-2 pt-1">
          {onExport && (
            <Button variant="secondary" size="sm" onClick={onExport}>
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </Button>
          )}
          {onDelete && (
            <Button variant="danger" size="sm" onClick={onDelete}>
              <Trash2 className="w-3.5 h-3.5" />
              <span>Erase All</span>
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

