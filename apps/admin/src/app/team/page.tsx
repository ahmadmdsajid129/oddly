"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  LastUpdated,
  Skeleton,
} from "@/components/kit";

interface TeamData {
  allowlist: Array<{ email: string; source: string; role: string }>;
  matrix: Array<{
    role: string;
    operate: string;
    content: string;
    people: string;
    matching: string;
    system: string;
  }>;
}

export default function TeamPage() {
  const [data, setData] = useState<TeamData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<string>("Never");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/v1/admin/team");
      const json = await res.json();
      if (!res.ok || !json?.data) throw new Error(json?.error?.message ?? "Owner role required");
      setData(json.data);
      setUpdatedAt(new Date().toLocaleTimeString());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load team");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  if (error) {
    return <ErrorState title="Admins & Roles unavailable" message={error} onRetry={load} />;
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-tx">Admins &amp; Roles</h1>
          <p className="mt-1 text-sm text-tx2">
            Owner-only view of the configured admin allowlist and read-only role permission matrix.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <LastUpdated label={updatedAt} />
          <Button variant="secondary" size="sm" onClick={load}>Refresh</Button>
        </div>
      </header>

      <Card className="space-y-3">
        <div>
          <h2 className="font-display text-base font-bold text-tx">Allowlisted Operators</h2>
          <p className="text-xs text-tx2">Managed via ADMIN_EMAIL_ALLOWLIST environment configuration.</p>
        </div>
        {data && data.allowlist.length > 0 ? (
          <div className="divide-y divide-line">
            {data.allowlist.map((row) => (
              <div key={row.email} className="flex items-center justify-between py-2.5">
                <span className="font-mono text-sm text-tx">{row.email}</span>
                <div className="flex items-center gap-2">
                  <Chip>{row.source}</Chip>
                  <Chip className="text-lilac border-violet/40">{row.role}</Chip>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState title="No allowlist entries" reason="Set ADMIN_EMAIL_ALLOWLIST on the server." />
        )}
      </Card>

      <Card className="space-y-3">
        <div>
          <h2 className="font-display text-base font-bold text-tx">Role Permission Matrix (Read-Only)</h2>
          <p className="text-xs text-tx2">Enforced server-side by requireAdmin and route role checks.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-line text-xs uppercase text-tx3">
              <tr>
                <th className="py-2 pr-4">Role</th>
                <th className="py-2 pr-4">Operate</th>
                <th className="py-2 pr-4">Content</th>
                <th className="py-2 pr-4">People</th>
                <th className="py-2 pr-4">Matching</th>
                <th className="py-2">System</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {(data?.matrix ?? []).map((row) => (
                <tr key={row.role}>
                  <td className="py-2.5 pr-4 font-mono text-tx">{row.role}</td>
                  <td className="py-2.5 pr-4 text-tx2">{row.operate}</td>
                  <td className="py-2.5 pr-4 text-tx2">{row.content}</td>
                  <td className="py-2.5 pr-4 text-tx2">{row.people}</td>
                  <td className="py-2.5 pr-4 text-tx2">{row.matching}</td>
                  <td className="py-2.5 text-tx2">{row.system}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
