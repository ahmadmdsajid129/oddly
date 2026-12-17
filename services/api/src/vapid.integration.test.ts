import { randomBytes } from "node:crypto";
import { it, expect } from "vitest";
import { prisma } from "./db/client.js";
import { loadIdentity, validateVapid } from "./notifications/vapid.js";
it.skipIf(!process.env.DATABASE_URL?.includes("oddly_pairing_qa"))(
  "provisions a matching VAPID pair once and refuses silent key rotation",
  async () => {
    const secret = randomBytes(32).toString("hex");
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`CREATE TEMP TABLE ot_push_identity(pub text,box bytea,iv bytea,tag bytea) ON COMMIT DROP`;
      const a = await loadIdentity(tx, secret),
        b = await loadIdentity(tx, secret);
      expect(a.publicKey).toEqual(b.publicKey);
      validateVapid(a.publicKey, b.privateKey);
      await expect(loadIdentity(tx, randomBytes(32).toString("hex"))).rejects.toThrow();
      const same = await loadIdentity(tx, secret);
      expect(same.publicKey).toBe(a.publicKey);
    });
  }
);
