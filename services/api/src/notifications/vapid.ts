import { createCipheriv, createDecipheriv, createECDH, hkdfSync, randomBytes } from "node:crypto";
import type { PrismaClient } from "@oddly/shared";
type Row = { pub: string; box: Buffer; iv: Buffer; tag: Buffer };
export function validateVapid(publicKey: string, privateKey: string) {
  const signer = createECDH("prime256v1");
  signer.setPrivateKey(Buffer.from(privateKey, "base64url"));
  if (signer.getPublicKey().toString("base64url") !== publicKey)
    throw Error("Inconsistent VAPID keypair");
}
export async function provision(db: PrismaClient, secret: string) {
  return db.$transaction((tx) => loadIdentity(tx, secret));
}
export async function loadIdentity(
  tx: Pick<PrismaClient, "$executeRaw" | "$queryRaw">,
  secret: string
) {
  if (secret.length < 32) throw Error("No suitable wrapping secret");
  const key = Buffer.from(hkdfSync("sha256", secret, "ometwin-v1", "webpush/identity/wrap", 32));

  await tx.$executeRaw`SELECT pg_advisory_xact_lock(29841759)`;
  await tx.$executeRaw`CREATE TABLE IF NOT EXISTS ot_push_identity(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), pub text NOT NULL,box bytea NOT NULL,iv bytea NOT NULL,tag bytea NOT NULL)`;
  const [stored] = await tx.$queryRaw<Row[]>`SELECT pub,box,iv,tag FROM ot_push_identity`;
  if (stored) {
    const cipher = createDecipheriv("aes-256-gcm", key, stored.iv);
    cipher.setAuthTag(stored.tag);
    const privateKey = Buffer.concat([cipher.update(stored.box), cipher.final()]).toString(
      "base64url"
    );
    validateVapid(stored.pub, privateKey);
    return { publicKey: stored.pub, privateKey };
  }
  const signer = createECDH("prime256v1");
  const publicKey = signer.generateKeys().toString("base64url");
  const bytes = Buffer.alloc(32),
    raw = signer.getPrivateKey();
  raw.copy(bytes, 32 - raw.length);
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key, iv);
  const box = Buffer.concat([cipher.update(bytes), cipher.final()]);
  await tx.$executeRaw`INSERT INTO ot_push_identity(pub,box,iv,tag) VALUES(${publicKey},${box},${iv},${cipher.getAuthTag()})`;
  return { publicKey, privateKey: bytes.toString("base64url") };
}
export async function configurePush(db: PrismaClient) {
  const env = process.env;
  const subject = env.VAPID_SUBJECT || "https://oddly-snowy.vercel.app/";
  if (!/^(mailto:|https:\/\/)/.test(subject)) throw Error("Invalid push contact");
  if (env.VAPID_PUBLIC_KEY || env.VAPID_PRIVATE_KEY) {
    validateVapid(env.VAPID_PUBLIC_KEY || "", env.VAPID_PRIVATE_KEY || "");
  } else {
    const keys = await provision(db, env.VAPID_WRAP_SECRET || env.JWT_ACCESS_SECRET || "");
    env.VAPID_PRIVATE_KEY = keys.privateKey;
    env.VAPID_PUBLIC_KEY = keys.publicKey;
  }
  env.VAPID_SUBJECT = subject;
}
