import { createHash } from "node:crypto";

export interface AuditChainInput {
  prevHash: string;
  id: string;
  actor: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  createdAtIso: string;
  payloadJson: string;
}

export interface AuditChainEntry extends AuditChainInput {
  chainHash: string;
}

export function computeAuditChainHash(input: AuditChainInput): string {
  const canonical = [
    input.prevHash,
    input.id,
    input.actor,
    input.action,
    input.targetType ?? "",
    input.targetId ?? "",
    input.createdAtIso,
    input.payloadJson,
  ].join("|");
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

export function buildAuditChain(
  rows: Array<Omit<AuditChainInput, "prevHash">>,
  genesisHash = "GENESIS"
): AuditChainEntry[] {
  let prev = genesisHash;
  return rows.map((row) => {
    const chainHash = computeAuditChainHash({ ...row, prevHash: prev });
    const entry: AuditChainEntry = { ...row, prevHash: prev, chainHash };
    prev = chainHash;
    return entry;
  });
}

export function verifyAuditChain(
  entries: AuditChainEntry[],
  genesisHash = "GENESIS"
): { ok: true; checked: number } | { ok: false; brokenAtId: string; reason: string } {
  let expectedPrev = genesisHash;
  for (const entry of entries) {
    if (entry.prevHash !== expectedPrev) {
      return {
        ok: false,
        brokenAtId: entry.id,
        reason: `prevHash mismatch at ${entry.id}`,
      };
    }
    const recomputed = computeAuditChainHash(entry);
    if (recomputed !== entry.chainHash) {
      return {
        ok: false,
        brokenAtId: entry.id,
        reason: `chainHash mismatch at ${entry.id}`,
      };
    }
    expectedPrev = entry.chainHash;
  }
  return { ok: true, checked: entries.length };
}

