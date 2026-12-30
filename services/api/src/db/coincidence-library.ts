import { createHash } from "node:crypto";
import type { Prisma } from "@oddly/shared";

export type CoincidencePrompt = { id: string; prompt: string; option_a: string; option_b: string };

export function promptFingerprint(prompt: string) {
  const normalize = (value: string) =>
    value
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\p{P}\p{Cf}]/gu, "")
      .replace(/\s+/g, " ")
      .trim();
  return createHash("sha256").update(normalize(prompt)).digest("hex");
}

export async function assignCoincidence(
  db: Prisma.TransactionClient,
  orbitId: string,
  account: string,
  peer: string
) {
  let [question] = await db.$queryRaw<
    CoincidencePrompt[]
  >`SELECT q.id,q.prompt,q.option_a,q.option_b FROM coincidence_assignments a JOIN coincidence_questions q ON q.id=a.question_id WHERE a.orbit_id=${orbitId} FOR SHARE OF q`;
  if (!question) {
    // Serialize overlapping account reservations and recheck after acquiring locks.
    await db.$queryRaw`SELECT id FROM accounts WHERE id IN (${account},${peer}) ORDER BY id FOR UPDATE`;
    [question] = await db.$queryRaw<
      CoincidencePrompt[]
    >`SELECT q.id,q.prompt,q.option_a,q.option_b FROM coincidence_assignments a JOIN coincidence_questions q ON q.id=a.question_id WHERE a.orbit_id=${orbitId} FOR SHARE OF q`;
  }
  if (!question) {
    const preferences = await db.$queryRaw<
      { coincidence_language: string }[]
    >`SELECT coincidence_language FROM accounts WHERE id IN (${account},${peer}) AND deleted_at IS NULL`;
    const preferred =
      preferences.length === 2 &&
      preferences[0]!.coincidence_language === preferences[1]!.coincidence_language
        ? preferences[0]!.coincidence_language
        : "en";
    // Keep a deterministic exploration share and preserve language, reserve and unseen rules.
    const [forecast] = /^[0-9a-b]$/i.test(orbitId.slice(-1)) ? await db.$queryRaw<{ topic: string }[]>`
      SELECT candidate.value->>'family' AS topic
      FROM radar_policy policy JOIN radar_privacy p ON p.singleton
      JOIN radar_runs r ON r.epoch=p.epoch
      CROSS JOIN LATERAL jsonb_array_elements(r.report->'recommendations') candidate(value)
      WHERE policy.mode='model' AND r.version='radar-1'
        AND r.day>=((clock_timestamp() AT TIME ZONE 'Asia/Kolkata')-interval '7 hours')::date-2
        AND candidate.value->>'surface'='coincidence' AND jsonb_typeof(candidate.value->'shadowComplete')='number'
      ORDER BY r.day DESC,(candidate.value->>'shadowComplete')::numeric DESC,candidate.value->>'family' LIMIT 1 FOR SHARE OF policy,p` : [];
    const seek = async (language: string, reserve: boolean, after: boolean, topic?:string) => {
      const [candidate] = await db.$queryRaw<
        CoincidencePrompt[]
      >`SELECT q.id,q.prompt,q.option_a,q.option_b FROM coincidence_questions q WHERE q.status='approved' AND q.activated_at<=now() AND q.language=${language} AND q.reserve=${reserve} AND (${topic??null}::text IS NULL OR q.topic=${topic??null}) AND (CASE WHEN ${after} THEN q.id>=${orbitId} ELSE q.id<${orbitId} END) AND NOT EXISTS (SELECT 1 FROM coincidence_exposures e WHERE e.question_id=q.id AND e.account_id IN (${account},${peer})) ORDER BY q.id LIMIT 1 FOR SHARE OF q`;
      return candidate;
    };
    for (const language of new Set([preferred, "en"])) {
      question =
        (forecast ? (await seek(language, false, true, forecast.topic)) ?? (await seek(language, false, false, forecast.topic)) : null) ??
        (await seek(language, false, true)) ??
        (await seek(language, false, false)) ??
        (await seek(language, true, true)) ??
        (await seek(language, true, false));
      if (question) break;
    }
    if (!question) return null;
    await db.$executeRaw`INSERT INTO coincidence_assignments(orbit_id,question_id) VALUES(${orbitId},${question.id})`;
    await db.$executeRaw`INSERT INTO coincidence_exposures(account_id,question_id) VALUES(${account},${question.id}),(${peer},${question.id})`;
  }
  await db.$executeRaw`UPDATE coincidence_exposures SET seen_at=now() WHERE account_id=${account} AND question_id=${question.id} AND seen_at IS NULL`;
  return question;
}
