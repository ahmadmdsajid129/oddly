"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Users, Eye, ShieldOff, Search } from "lucide-react";

interface MaskedUser {
  id: string;
  did_masked: string;
  region: string;
  age_band: string;
  has_account: boolean;
  is_synthetic: boolean;
  submissions_count: number;
  orbits_count: number;
}

const ADMIN_HEADERS: Record<string, string> = {
  "Content-Type": "application/json",
  "x-admin-role": "owner",
  "x-admin-id": "users_drawer_ui",
};

export default function UsersPage() {
  const [users, setUsers] = useState<MaskedUser[]>([]);
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<MaskedUser | null>(null);
  const [revealed, setRevealed] = useState<{ did: string; audit_id: string } | null>(null);
  const [reason, setReason] = useState("Investigating safety report");
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async (query: string) => {
    const res = await fetch(`/v1/admin/ops/users?q=${encodeURIComponent(query)}`, {
      headers: ADMIN_HEADERS,
    });
    const json = await res.json();
    if (json?.ok) setUsers(json.users || []);
  }, []);

  useEffect(() => {
    load("");
  }, [load]);

  const handleReveal = async (id: string) => {
    const res = await fetch(`/v1/admin/ops/users/${encodeURIComponent(id)}/reveal`, {
      method: "POST",
      headers: ADMIN_HEADERS,
      body: JSON.stringify({ reason }),
    });
    const json = await res.json();
    if (json?.ok) {
      setRevealed({ did: json.did, audit_id: json.audit_id });
      setMsg(`Logged reveal for ${id.slice(0, 8)} (Audit ${json.audit_id.slice(0, 8)})`);
    }
  };

  const handleSuspend = async (id: string) => {
    const res = await fetch(`/v1/admin/ops/users/${encodeURIComponent(id)}/suspend`, {
      method: "POST",
      headers: { ...ADMIN_HEADERS, "x-idempotency-key": `suspend_${id}_${Date.now()}` },
      body: JSON.stringify({ reason }),
    });
    const json = await res.json();
    if (json?.ok) {
      setMsg(`Suspended ${id.slice(0, 8)} — severed ${json.severed_orbits} Orbits (Audit ${json.audit_id.slice(0, 8)})`);
      await load(q);
    }
  };

  return (
    <div className="min-h-screen bg-ink text-cream p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-cream/20 pb-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="min-h-[44px] px-3 py-2 rounded-lg border border-cream/30 text-xs font-bold flex items-center gap-1.5">
              <ArrowLeft className="w-4 h-4" />
              <span>Mission Control</span>
            </Link>
            <h1 className="text-xl font-extrabold flex items-center gap-2">
              <Users className="w-5 h-5 text-mint" />
              <span>Users (Masked) &amp; Logged Reveal</span>
            </h1>
          </div>
          <div className="flex gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search ID or region..."
              className="min-h-[40px] px-3 rounded bg-ink border border-cream/30 text-xs"
            />
            <button
              type="button"
              onClick={() => load(q)}
              className="min-h-[40px] px-3 rounded bg-violet text-xs font-bold flex items-center gap-1"
            >
              <Search className="w-3.5 h-3.5" /> Search
            </button>
          </div>
        </header>

        {msg && <div className="p-3 rounded-lg border border-mint bg-mint/10 text-xs font-bold">{msg}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <section className="lg:col-span-2 bg-cream/5 border border-cream/20 rounded-xl p-4 space-y-2 max-h-[520px] overflow-y-auto">
            {users.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  setSelected(u);
                  setRevealed(null);
                }}
                className="w-full text-left p-3 rounded-lg bg-ink border border-cream/20 hover:border-mint flex justify-between text-xs"
              >
                <span>
                  <strong>{u.did_masked}</strong> • {u.region} • {u.age_band}
                </span>
                <span className="text-cream/60">
                  {u.submissions_count} subs • {u.orbits_count} orbits
                </span>
              </button>
            ))}
          </section>

          <section className="bg-cream/5 border border-cream/20 rounded-xl p-4 space-y-4">
            <h2 className="font-bold text-sm text-sun">User Drawer</h2>
            {!selected ? (
              <p className="text-xs text-cream/60">Select a masked user to inspect or take action.</p>
            ) : (
              <div className="space-y-3 text-xs">
                <div><strong>ID:</strong> {selected.id}</div>
                <div><strong>Masked DID:</strong> {selected.did_masked}</div>
                <div><strong>Region / Age:</strong> {selected.region} / {selected.age_band}</div>
                {revealed && (
                  <div className="p-2.5 rounded bg-sun/20 border border-sun text-cream">
                    <strong>Revealed DID:</strong> {revealed.did}
                  </div>
                )}
                <input
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 rounded bg-ink border border-cream/30"
                  placeholder="Mandatory audit reason..."
                />
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => handleReveal(selected.id)}
                    className="min-h-[44px] px-3 rounded bg-sun text-ink font-bold flex items-center justify-center gap-1.5"
                  >
                    <Eye className="w-4 h-4" /> Logged Reveal DID
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSuspend(selected.id)}
                    className="min-h-[44px] px-3 rounded bg-coral text-cream font-bold flex items-center justify-center gap-1.5"
                  >
                    <ShieldOff className="w-4 h-4" /> Suspend &amp; Sever Orbits
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

