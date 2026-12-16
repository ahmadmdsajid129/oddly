/**
 * @file importer-validator.ts
 * @package @oddly/admin
 *
 * Stage A4: Client/Worker Drop batch validation (2 MB limit, grouped errors, idempotency hash).
 */

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB default

export interface ImportValidationIssue {
  rule: string;
  message: string;
  dropIndex?: number;
}

export interface ImportValidationResult {
  ok: boolean;
  dropsCount: number;
  questionsCount: number;
  dates: string[];
  issues: ImportValidationIssue[];
  contentHash: string;
}

export function simpleContentHash(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

export function validateImportJsonText(rawText: string): ImportValidationResult {
  const byteLen = new TextEncoder().encode(rawText).length;
  const contentHash = simpleContentHash(rawText);

  if (byteLen > MAX_IMPORT_BYTES) {
    return {
      ok: false,
      dropsCount: 0,
      questionsCount: 0,
      dates: [],
      contentHash,
      issues: [
        {
          rule: "SIZE_LIMIT",
          message: `File size ${(byteLen / (1024 * 1024)).toFixed(2)} MB exceeds 2 MB limit.`,
        },
      ],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    return {
      ok: false,
      dropsCount: 0,
      questionsCount: 0,
      dates: [],
      contentHash,
      issues: [
        {
          rule: "INVALID_JSON",
          message: err instanceof Error ? err.message : "Malformed JSON",
        },
      ],
    };
  }

  const drops = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { drops?: unknown[] }).drops)
    ? (parsed as { drops: unknown[] }).drops
    : null;

  if (!drops) {
    return {
      ok: false,
      dropsCount: 0,
      questionsCount: 0,
      dates: [],
      contentHash,
      issues: [
        {
          rule: "SCHEMA_ROOT",
          message: "Root must be an array of drops or { drops: [...] }.",
        },
      ],
    };
  }

  const issues: ImportValidationIssue[] = [];
  const dates: string[] = [];
  let questionsCount = 0;

  drops.forEach((d, idx) => {
    if (!d || typeof d !== "object") {
      issues.push({ rule: "DROP_SHAPE", message: `Drop #${idx + 1} is not an object.`, dropIndex: idx });
      return;
    }
    const obj = d as { drop_date?: unknown; questions?: unknown };
    if (typeof obj.drop_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(obj.drop_date)) {
      issues.push({ rule: "DROP_DATE", message: `Drop #${idx + 1} missing YYYY-MM-DD drop_date.`, dropIndex: idx });
    } else {
      dates.push(obj.drop_date);
    }
    if (!Array.isArray(obj.questions) || obj.questions.length !== 5) {
      issues.push({
        rule: "QUESTION_COUNT",
        message: `Drop #${idx + 1} must have exactly 5 questions.`,
        dropIndex: idx,
      });
    } else {
      questionsCount += obj.questions.length;
    }
  });

  return {
    ok: issues.length === 0,
    dropsCount: drops.length,
    questionsCount,
    dates,
    issues,
    contentHash,
  };
}

