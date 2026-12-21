import type { Prisma } from "@oddly/shared";
import { screenSayItText } from "@oddly/shared";
import { z } from "zod";

const contact =
  /\b(?:snapchat|whatsapp|telegram|instagram|insta|discord|signal|wechat|facebook|onlyfans|username|social handle|phone number|mobile number|number bhej|number de|id bhej|follow me|dm me|my handle|otp|upi|paytm)\b/i;
const abuse =
  /\b(?:nudes?|naked|sext(?:ing)?|sex|sexual|porn|doxx?|kill|rape|suicide|chutiya|chutiye|madarchod|bhenchod|behenchod|bhosdike|gandu|randi|harami|kutti|fuck|fucker|bitch|asshole|idiot)\b|चूतिया|मादरचोद|बहनचोद|गांडू|रंडी|हरामी/iu;
const canonical = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\p{Cf}\p{Cc}]/gu, "")
    .replace(/[аɑα]/gu, "a")
    .replace(/[еε]/gu, "e")
    .replace(/[оο]/gu, "o")
    .replace(/[іι]/gu, "i")
    .replace(/[сϲ]/gu, "c")
    .replace(/[рρ]/gu, "p")
    .replace(/[хχ]/gu, "x")
    .replace(/[٠-٩۰-۹०-९]/gu, (c) => {
      const code = c.codePointAt(0)!;
      const start = [0x660, 0x6f0, 0x966].find((base) => code >= base && code < base + 10)!;
      return String(code - start);
    });
const compact = (s: string) => canonical(s).replace(/[\s\p{P}\p{S}]+/gu, "");
const spelledDigits =
  /\b(?:zero|oh|one|two|three|four|five|six|seven|eight|nine|ek|do|teen|char|panch|paanch|chhe|saat|aath|nau|shunya)\b/gi;

export function chatViolation(value: string, context: string[] = []): string | null {
  const text = canonical(value);
  const joined = [...context, value].map(canonical).join(" ");
  const packed = compact(joined);
  const leet = compact(text)
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t");
  if (
    !screenSayItText(value).allowed ||
    abuse.test(text) ||
    /(?:fuckyou|chutiya|madarchod|behenchod|bhenchod|bhosdike|gandu)/i.test(leet)
  )
    return "unsafe_text";
  if (
    contact.test(text) ||
    /@|https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|in)\b/.test(joined) ||
    /(?:whatsapp|instagram|snapchat|telegram|discord|gmail|followme|phonenumber|mobilenumber|numberbhej)/.test(
      packed
    )
  )
    return "contact_attempt";
  if (
    /[0-9]{7,}/.test(joined.replace(/[^0-9]/g, "")) ||
    (joined.match(spelledDigits)?.length ?? 0) >= 7 ||
    /\b(?:at|@)\s*(?:gmail|yahoo|outlook)\b|\b(?:dot)\s*(?:com|net|org)\b/.test(joined)
  )
    return "contact_attempt";
  return null;
}

// Optional self-hosted multilingual classifier. Only loopback is permitted so
// raw conversation text cannot leave the API host through this integration.
export async function contextualReview(
  text: string,
  context: string[]
): Promise<"clear" | "review" | "unavailable"> {
  const endpoint = process.env.CHAT_MODERATION_URL;
  if (!endpoint) return process.env.CHAT_MODERATION_REQUIRED === "true" ? "unavailable" : "clear";
  try {
    const url = new URL(endpoint);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
      url.username ||
      url.password
    )
      return "unavailable";
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(1500),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, context: context.slice(-6) }),
    });
    if (!response.ok) return "unavailable";
    const result = z
      .object({ category: z.string().max(80), risk: z.number().min(0).max(1) })
      .safeParse(await response.json());
    if (!result.success) return "unavailable";
    return result.data.risk >= 0.65 ? "review" : "clear";
  } catch {
    return "unavailable";
  }
}

export async function restrictAccount(
  db: Prisma.TransactionClient,
  account: string,
  requestId: string,
  orbitId: string | null,
  category: string,
  evidence?: { text: string; context: string[] }
) {
  await db.$queryRaw`SELECT id FROM accounts WHERE id=${account} FOR UPDATE`;
  const inserted =
    await db.$executeRaw`INSERT INTO account_chat_violations(account_id,request_id,orbit_id,category,evidence,review_status) VALUES(${account},${requestId},${orbitId},${category},${evidence ? JSON.stringify(evidence) : null}::jsonb,'confirmed') ON CONFLICT(account_id,request_id) DO UPDATE SET review_status='confirmed',reviewed_at=now() WHERE account_chat_violations.review_status='pending'`;
  if (!inserted) return;
  await db.$executeRaw`INSERT INTO account_chat_sanctions(account_id,strikes,muted_until) VALUES(${account},1,now()+interval '24 hours') ON CONFLICT(account_id) DO UPDATE SET strikes=account_chat_sanctions.strikes+1,muted_until=CASE WHEN account_chat_sanctions.strikes=0 THEN now()+interval '24 hours' WHEN account_chat_sanctions.strikes=1 THEN now()+interval '7 days' ELSE NULL END,banned=account_chat_sanctions.banned OR account_chat_sanctions.strikes>=2`;
}

export async function holdForReview(
  db: Prisma.TransactionClient,
  account: string,
  requestId: string,
  orbitId: string,
  category: string,
  evidence: { text: string; context: string[] }
) {
  await db.$executeRaw`INSERT INTO account_chat_violations(account_id,request_id,orbit_id,category,evidence,review_status) VALUES(${account},${requestId},${orbitId},${category},${JSON.stringify(evidence)}::jsonb,'pending') ON CONFLICT DO NOTHING`;
}

export async function reverseViolation(
  db: Prisma.TransactionClient,
  account: string,
  requestId: string
) {
  await db.$queryRaw`SELECT id FROM accounts WHERE id=${account} FOR UPDATE`;
  const [entry] = await db.$queryRaw<
    { review_status: string }[]
  >`SELECT review_status FROM account_chat_violations WHERE account_id=${account} AND request_id=${requestId} FOR UPDATE`;
  if (!entry || entry.review_status === "reversed") return false;
  await db.$executeRaw`UPDATE account_chat_violations SET review_status='reversed',reviewed_at=now() WHERE account_id=${account} AND request_id=${requestId}`;
  if (entry.review_status === "confirmed") {
    await db.$executeRaw`UPDATE account_chat_sanctions SET strikes=GREATEST(strikes-1,0),banned=strikes-1>=3,muted_until=CASE WHEN strikes<=1 THEN NULL WHEN strikes=2 THEN COALESCE((SELECT max(created_at)+interval '24 hours' FROM account_chat_violations WHERE account_id=${account} AND review_status='confirmed'),muted_until) WHEN strikes=3 THEN COALESCE((SELECT max(created_at)+interval '7 days' FROM account_chat_violations WHERE account_id=${account} AND review_status='confirmed'),muted_until) ELSE muted_until END WHERE account_id=${account}`;
  }
  return true;
}

export async function accountRestriction(db: Prisma.TransactionClient, account: string) {
  const [state] = await db.$queryRaw<
    { strikes: number; muted_until: Date | null; banned: boolean }[]
  >`SELECT strikes,muted_until,banned FROM account_chat_sanctions WHERE account_id=${account}`;
  return state ?? null;
}
