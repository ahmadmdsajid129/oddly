"use client";

import React, { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AntiTwinCard } from "@/components/results/AntiTwinCard";
import { Button } from "@/components/ui/Button";
import { BrandMark } from "@/components/icons";
import { ArrowLeft, Share2 } from "lucide-react";
import { api } from "@/lib/api";
import { ShareSheet } from "@/components/share/ShareSheet";

function AntiTwinContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [dropId, setDropId] = useState<string | null>(searchParams.get("dropId"));
  const [loading, setLoading] = useState<boolean>(!searchParams.get("dropId"));
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function resolveDrop() {
      if (!dropId) {
        try {
          const todayDrop = await api.drops.getToday();
          if (active && todayDrop && todayDrop.id) {
            setDropId(todayDrop.id);
          }
        } catch {
          // Handled by empty state below
        } finally {
          if (active) setLoading(false);
        }
      } else {
        setLoading(false);
      }
    }
    void resolveDrop();
    return () => {
      active = false;
    };
  }, [dropId]);

  return (
    <main className="min-h-screen bg-cream text-ink flex flex-col p-4 sm:p-6 max-w-lg mx-auto pb-16">
      {/* Top Header */}
      <header className="flex items-center justify-between py-2 mb-6">
        <Button
          variant="secondary"
          size="sm"
          onClick={() => router.push("/")}
        >
          <ArrowLeft className="w-4 h-4 stroke-[2.5]" />
          <span>Home</span>
        </Button>

        <div className="flex items-center gap-2">
          <BrandMark size={28} />
          <h1 className="font-display text-xl font-extrabold text-ink">
            Anti-Twin
          </h1>
        </div>

        <div className="w-12" />
      </header>

      {/* Main Card */}
      <div className="my-auto flex flex-col items-center">
        {dropId ? (
          <AntiTwinCard
            dropId={dropId}
            onShare={() => setShareOpen(true)}
          />
        ) : loading ? (
          <div className="p-6 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker text-center">
            <p className="font-body text-sm text-muted">
              Loading today&apos;s drop...
            </p>
          </div>
        ) : (
          <div className="p-6 rounded-l bg-paper border-[2.5px] border-ink shadow-sticker text-center space-y-4 max-w-sm">
            <p className="font-display text-base font-extrabold text-ink">
              No Drop today
            </p>
            <p className="font-body text-sm text-muted">
              This lane is resting right now. Check back at 07:00 IST for the next Drop.
            </p>
            <Button
              variant="primary"
              size="md"
              className="w-full min-h-[44px]"
              onClick={() => router.push("/")}
            >
              Back to Home
            </Button>
          </div>
        )}
      </div>

      {/* Share Sheet modal */}
      {dropId && (
        <ShareSheet
          isOpen={shareOpen}
          onClose={() => setShareOpen(false)}
          dropId={dropId}
        />
      )}
    </main>
  );
}

export default function AntiTwinPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-cream" />}>
      <AntiTwinContent />
    </Suspense>
  );
}
