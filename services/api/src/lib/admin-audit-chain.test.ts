import { describe, expect, it } from "vitest";
import { buildAuditChain, verifyAuditChain } from "./admin-audit-chain.js";

describe("admin-audit-chain", () => {
  const sample = [
    {
      id: "aud-1",
      actor: "owner@oddly.app",
      action: "config_update",
      targetType: "app_config",
      targetId: "feature.meme_lab",
      createdAtIso: "2026-12-16T07:00:00.000Z",
      payloadJson: '{"value":false}',
    },
    {
      id: "aud-2",
      actor: "admin@oddly.app",
      action: "incident_mode",
      targetType: "system",
      targetId: "incident_mode",
      createdAtIso: "2026-12-16T07:05:00.000Z",
      payloadJson: '{"active":true}',
    },
  ];

  it("builds and verifies an untampered SHA-256 hash chain", () => {
    const chain = buildAuditChain(sample);
    expect(chain).toHaveLength(2);
    expect(chain[0].prevHash).toBe("GENESIS");
    expect(chain[1].prevHash).toBe(chain[0].chainHash);

    const check = verifyAuditChain(chain);
    expect(check).toEqual({ ok: true, checked: 2 });
  });

  it("detects tampering when payload or hash is modified", () => {
    const chain = buildAuditChain(sample);
    const tampered = [
      { ...chain[0], payloadJson: '{"value":true}' },
      chain[1],
    ];
    const check = verifyAuditChain(tampered);
    expect(check.ok).toBe(false);
    if (!check.ok) {
      expect(check.brokenAtId).toBe("aud-1");
    }
  });
});

