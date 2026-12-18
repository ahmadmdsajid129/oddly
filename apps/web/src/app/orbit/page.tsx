"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Page } from "@/components/ui/AppShell";
import { DeskSketch, deskAction } from "@/components/ui/DeskSketch";
import { OrbitRequestCard } from "@/components/orbit/OrbitRequestCard";
import { OrbitListRow } from "@/components/orbit/OrbitListRow";
import { useAuth } from "@/components/providers/AuthProvider";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";

const sheet = "bg-paper rounded-l border-[2.5px] border-ink shadow-sticker p-4 sm:p-5";
export default function OrbitListPage() {
  const auth = useAuth(),
    owner = auth.account?.id ?? "guest",
    cache = useQueryClient(),
    toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const enabled = auth.isAuthenticated && !auth.isLoading;
  const keeps = useQuery({
    queryKey: ["orbit-requests", owner],
    queryFn: () => api.keeps.getIncoming(),
    enabled,
    retry: false,
    gcTime: 0,
    refetchInterval: 30000,
  });
  const connections = useQuery({
    queryKey: ["orbit-list", owner],
    queryFn: () => api.orbits.list(),
    enabled,
    retry: false,
    gcTime: 0,
    refetchInterval: 30000,
  });
  const incoming = keeps.data?.incoming ?? [],
    orbits = (connections.data?.orbits ?? []).filter((o) => o.status === "active");
  const cap = connections.data?.max_active,
    full = cap !== undefined && orbits.length >= cap;
  const latest = connections.data?.ok === true && !connections.isError;
  const requestReady = keeps.data?.ok === true && !keeps.isError;
  const refresh = () =>
    Promise.all([
      cache.invalidateQueries({ queryKey: ["orbit-requests", owner] }),
      cache.invalidateQueries({ queryKey: ["orbit-list", owner] }),
    ]);
  async function respond(id: string, decision: "accept" | "decline") {
    if (busy) return;
    setBusy(id);
    try {
      const res = await api.keeps.respond(id, decision);
      if (!res?.ok) throw Error(res?.message || "Could not respond.");
      toast.success(decision === "accept" ? "Your Orbit is connected!" : "Request dismissed.");
      await refresh();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not respond. Try again.");
      await refresh();
      return false;
    } finally {
      setBusy(null);
    }
  }
  return (
    <Page variant="bleed">
      <main className="max-w-[1200px] mx-auto px-3 sm:px-5 lg:px-8 py-4 sm:py-6 space-y-6">
        <header className="flex items-start sm:items-center gap-3">
          <Link
            href="/"
            aria-label="Back to home"
            className={deskAction + " !p-0 size-11 shrink-0 justify-center"}
          >
            <ArrowLeft size={19} />
          </Link>
          <div className="flex-1 min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold flex gap-2 items-center">
              <DeskSketch kind="orbit" className="size-9 sm:size-11" /> My Orbits
            </h1>
            <p className="text-sm text-muted mt-1">The people you decided to keep.</p>
          </div>
          <Link href="/globe" className={deskAction + " hidden sm:flex"}>
            <DeskSketch kind="globe" className="size-8" /> Twin Globe
          </Link>
        </header>
        {auth.isLoading ? (
          <div role="status" className={sheet + " font-bold"}>
            Opening your Orbits...
          </div>
        ) : !auth.isAuthenticated ? (
          <section className={sheet + " grid sm:grid-cols-[minmax(0,1fr)_auto] items-center gap-5"}>
            <div className="space-y-3">
              <h2 className="font-display text-2xl font-extrabold">Keep the coincidence alive.</h2>
              <p className="text-sm text-muted max-w-lg">
                When you and a Twin both choose Keep, you form an Orbit. Play together, send daily
                waves and unlock your private chat.
              </p>
              <button className={deskAction + " !bg-mint"} onClick={auth.openLoginModal}>
                <DeskSketch kind="account" className="size-8" /> Sign in with Google
              </button>
            </div>
            <DeskSketch kind="orbit" className="size-28 sm:size-36 mx-auto -rotate-6" />
          </section>
        ) : (
          <>
            <section aria-label="Your connections" className="grid grid-cols-3 gap-2 sm:gap-3">
              {[
                {
                  label: "Active Orbits",
                  value: latest ? orbits.length : undefined,
                  art: "orbit",
                  color: "!bg-mint",
                },
                {
                  label: "Incoming Keeps",
                  value: requestReady ? incoming.length : undefined,
                  art: "match",
                  color: "!bg-sun",
                },
                {
                  label: "Chat unlocked",
                  value:
                    latest && orbits.every((o) => o.chat_state !== undefined)
                      ? orbits.filter((o) => o.chat_state === "chat_ready").length
                      : undefined,
                  art: "passport",
                  color: "!bg-lavender",
                },
              ].map((item, i) => (
                <div
                  key={item.label}
                  className={
                    sheet +
                    " flex flex-col sm:flex-row items-start sm:items-center gap-1.5 sm:gap-3 !p-2 sm:!p-3 min-w-0 " +
                    item.color
                  }
                >
                  <DeskSketch
                    kind={item.art as "orbit" | "match" | "passport"}
                    className="size-7 sm:size-10 -rotate-6"
                  />
                  <div className="min-w-0">
                    <span className="block font-bold leading-tight text-[11px] sm:text-xs">
                      {item.label}
                    </span>
                    <strong className="block font-display font-extrabold text-2xl tabular-nums">
                      {item.value ?? "—"}
                      {i === 0 && cap !== undefined ? (
                        <span className="text-sm"> / {cap}</span>
                      ) : null}
                    </strong>
                  </div>
                </div>
              ))}
            </section>
            <section aria-label="Incoming Keep requests" className="space-y-3">
              <div className="flex flex-wrap justify-between gap-2 items-center">
                <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
                  <DeskSketch kind="match" className="size-8" /> Keeps inbox
                </h2>
                <button
                  className={deskAction + " !min-h-11"}
                  onClick={() => void refresh()}
                  disabled={!!busy || keeps.isFetching || connections.isFetching}
                >
                  <RefreshCw size={16} /> Refresh
                </button>
              </div>
              {keeps.isPending ? (
                <p role="status" className={sheet}>
                  Checking your requests...
                </p>
              ) : keeps.isError || !requestReady ? (
                <div role="alert" className={sheet + " space-y-3"}>
                  <p>Could not load your Keeps.</p>
                  <button className={deskAction} onClick={() => void keeps.refetch()}>
                    Retry requests
                  </button>
                </div>
              ) : incoming.length === 0 ? (
                <div className={sheet + " flex items-center gap-3"}>
                  <DeskSketch kind="match" className="size-12" />
                  <div>
                    <h3 className="font-display font-extrabold">Your inbox is quiet</h3>
                    <p className="text-sm text-muted">
                      When a Twin sends a Keep, it will appear here.
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {full && (
                    <p className="p-3 border-2 border-ink rounded-m bg-lavender text-sm font-bold">
                      Your Orbits are full. End a connection before accepting another.
                    </p>
                  )}
                  <div className="grid gap-4 md:grid-cols-2">
                    {incoming.map((request) => (
                      <OrbitRequestCard
                        key={request.id}
                        request={request}
                        onAccept={(id) => respond(id, "accept")}
                        onDecline={(id) => respond(id, "decline")}
                        disabled={!!busy}
                        full={full}
                      />
                    ))}
                  </div>
                </>
              )}
            </section>
            <section aria-label="Active Orbit connections" className="space-y-4">
              <h2 className="font-display text-xl font-extrabold flex items-center gap-2">
                <DeskSketch kind="orbit" className="size-8" /> Your constellation
              </h2>
              {connections.isPending ? (
                <p role="status" className={sheet}>
                  Finding your connections...
                </p>
              ) : connections.isError || !latest ? (
                <div role="alert" className={sheet + " space-y-3"}>
                  <p>Could not load your Orbits.</p>
                  <button className={deskAction} onClick={() => void connections.refetch()}>
                    Retry Orbits
                  </button>
                </div>
              ) : orbits.length === 0 ? (
                <div className={sheet + " space-y-3 text-center"}>
                  <DeskSketch kind="orbit" className="size-16 mx-auto -rotate-6" />
                  <h3 className="font-display text-xl font-extrabold">
                    Your first Orbit is waiting
                  </h3>
                  <p className="text-sm text-muted">
                    Find a Twin and choose Keep. When you both agree, you can start a connection.
                  </p>
                  <Link href="/" className={deskAction + " !bg-mint mx-auto w-fit"}>
                    Play today
                  </Link>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {orbits.map((orbit, index) => (
                    <OrbitListRow key={orbit.orbit_id} orbit={orbit} index={index} />
                  ))}
                </div>
              )}
            </section>
          </>
        )}
        <Link href="/globe" className={deskAction + " sm:hidden justify-center"}>
          <DeskSketch kind="globe" className="size-8" /> Twin Globe
        </Link>
      </main>
    </Page>
  );
}
