/**
 * @file drop-importer.ts
 * @package @oddly/shared
 *
 * Phase D2 (D2.01): Drop Schedule Importer (CSV & JSON) with format, lane-isolation,
 * and forbidden-topics validation. Idempotent upserts by (lane_id, drop_date) and (drop_id, position).
 */

import { FORBIDDEN_TOPIC_TERMS, isForbiddenTag } from "./taxonomy.js";
import { dropOpensAt, dropClosesAt } from "./dates.js";
import type { PrismaClient, Prisma, QuestionType } from "./db.js";

export type DropQuestionFormat =
  | "pick1"
  | "pick2of6"
  | "rank3"
  | "slider7"
  | "scene"
  | "text"
  | "number"
  | "colour"
  | "word";

export const ALLOWED_DROP_FORMATS: ReadonlySet<string> = new Set([
  "pick1",
  "pick2of6",
  "rank3",
  "slider7",
  "scene",
  "text",
  "number",
  "colour",
  "word",
]);

export interface DropOptionDraft {
  value: string;
  label: string;
  display_order?: number;
}

export interface DropQuestionDraft {
  position: number;
  format: DropQuestionFormat;
  prompt: string;
  options?: DropOptionDraft[];
  tags?: string[];
  render_variant?: "standard" | "meme";
  template_key?: string;
  payload?: Record<string, unknown>;
}

export interface DropDraft {
  lane: string;
  drop_date: string; // YYYY-MM-DD
  questions: DropQuestionDraft[];
}

export interface DropScheduleInput {
  drops: DropDraft[];
}

export interface DropValidationResult {
  valid: boolean;
  errors: string[];
  totalDrops: number;
  totalQuestions: number;
}

export interface DropImportResult {
  ok: boolean;
  dryRun: boolean;
  importedDrops: number;
  importedQuestions: number;
  errors: string[];
}

const FORBIDDEN_WORD_REGEXES = FORBIDDEN_TOPIC_TERMS.map((term) => {
  const escaped = term.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&").replace(/-/g, "[-\\s]?");
  return { term, regex: new RegExp(`\\b${escaped}\\b`, "i") };
});

/**
 * Checks whether free text (prompt or option label) contains any Section 9.1 forbidden topic word.
 */
export function findForbiddenTopicInText(text: string): string | null {
  for (const { term, regex } of FORBIDDEN_WORD_REGEXES) {
    if (regex.test(text)) return term;
  }
  return null;
}

function mapFormatToQuestionType(format: DropQuestionFormat): QuestionType {
  if (format === "number") return "number";
  if (format === "colour") return "colour";
  if (format === "word") return "word";
  return "text";
}

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      fields.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

/**
 * Parses a CSV string with columns:
 * lane,drop_date,position,format,prompt,options,tags,render_variant,template_key
 */
export function parseDropCsv(csvText: string, defaultLane?: string): DropScheduleInput {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));

  if (lines.length < 2) {
    return { drops: [] };
  }

  const headers = parseCsvLine(lines[0]!).map((h) => h.toLowerCase());
  const idx = (name: string) => headers.indexOf(name);

  const grouped = new Map<string, DropDraft>();

  for (let r = 1; r < lines.length; r++) {
    const cols = parseCsvLine(lines[r]!);
    const get = (name: string) => {
      const i = idx(name);
      return i >= 0 ? (cols[i] ?? "").trim() : "";
    };

    const lane = get("lane") || defaultLane || "";
    const drop_date = get("drop_date");
    const position = Number.parseInt(get("position"), 10);
    const format = (get("format") || "pick1") as DropQuestionFormat;
    const prompt = get("prompt");
    const rawOptions = get("options");
    const rawTags = get("tags");
    const render_variant = (get("render_variant") || undefined) as "standard" | "meme" | undefined;
    const template_key = get("template_key") || undefined;

    const options: DropOptionDraft[] = rawOptions
      ? rawOptions.split("|").map((item, oIdx) => {
          const trimmed = item.trim();
          const colonIdx = trimmed.indexOf(":");
          if (colonIdx > 0) {
            return {
              value: trimmed.slice(0, colonIdx).trim(),
              label: trimmed.slice(colonIdx + 1).trim(),
              display_order: oIdx + 1,
            };
          }
          return {
            value: `opt_${oIdx + 1}`,
            label: trimmed,
            display_order: oIdx + 1,
          };
        })
      : [];

    const tags = rawTags
      ? rawTags
          .split(/[;|]/)
          .map((t) => t.trim())
          .filter(Boolean)
      : [];

    const key = `${lane}::${drop_date}`;
    let drop = grouped.get(key);
    if (!drop) {
      drop = { lane, drop_date, questions: [] };
      grouped.set(key, drop);
    }

    drop.questions.push({
      position,
      format,
      prompt,
      options,
      tags,
      render_variant,
      template_key,
    });
  }

  for (const drop of grouped.values()) {
    drop.questions.sort((a, b) => a.position - b.position);
  }

  return { drops: Array.from(grouped.values()) };
}

/**
 * Validates a Drop schedule against format, lane-isolation, and forbidden-topic rules.
 */
export function validateDropSchedule(input: DropScheduleInput): DropValidationResult {
  const errors: string[] = [];
  let totalQuestions = 0;

  if (!Array.isArray(input.drops) || input.drops.length === 0) {
    return {
      valid: false,
      errors: ["Schedule must contain at least one Drop."],
      totalDrops: 0,
      totalQuestions: 0,
    };
  }

  for (let dIdx = 0; dIdx < input.drops.length; dIdx++) {
    const drop = input.drops[dIdx]!;
    const lane = (drop.lane || "").trim();
    const date = (drop.drop_date || "").trim();

    if (!lane) {
      errors.push(`Drop index ${dIdx}: missing lane slug.`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      errors.push(`Drop [${lane || "?"}] index ${dIdx}: invalid drop_date '${date}', expected YYYY-MM-DD.`);
    }
    if (!Array.isArray(drop.questions) || drop.questions.length !== 5) {
      errors.push(
        `Drop [${lane} ${date}]: must have exactly 5 questions (found ${drop.questions?.length ?? 0}).`
      );
      continue;
    }

    for (let qIdx = 0; qIdx < drop.questions.length; qIdx++) {
      totalQuestions++;
      const q = drop.questions[qIdx]!;
      const label = `Drop [${lane} ${date}] Q${qIdx + 1}`;

      if (q.position !== qIdx + 1) {
        errors.push(`${label}: position must be ${qIdx + 1} (got ${q.position}).`);
      }
      if (!ALLOWED_DROP_FORMATS.has(q.format)) {
        errors.push(`${label}: unsupported format '${q.format}'.`);
      }
      if (!q.prompt || q.prompt.trim().length < 3) {
        errors.push(`${label}: prompt must be at least 3 characters.`);
      } else {
        const forbiddenPrompt = findForbiddenTopicInText(q.prompt);
        if (forbiddenPrompt) {
          errors.push(`${label}: prompt violates forbidden-topics policy (matched '${forbiddenPrompt}').`);
        }
      }

      const opts = q.options ?? [];
      if (q.format === "pick2of6" && opts.length < 6) {
        errors.push(`${label}: format 'pick2of6' requires at least 6 options (got ${opts.length}).`);
      } else if (q.format === "rank3" && opts.length < 3) {
        errors.push(`${label}: format 'rank3' requires at least 3 options (got ${opts.length}).`);
      } else if ((q.format === "pick1" || q.format === "scene") && opts.length < 2) {
        errors.push(`${label}: format '${q.format}' requires at least 2 options (got ${opts.length}).`);
      }

      for (const opt of opts) {
        const forbiddenOpt = findForbiddenTopicInText(opt.label);
        if (forbiddenOpt) {
          errors.push(
            `${label}: option '${opt.label}' violates forbidden-topics policy (matched '${forbiddenOpt}').`
          );
        }
      }

      for (const tag of q.tags ?? []) {
        if (isForbiddenTag(tag)) {
          errors.push(`${label}: tag '${tag}' violates forbidden-topics policy.`);
        }
      }

      if (q.render_variant === "meme" && lane !== "memes") {
        errors.push(`${label}: render_variant 'meme' is only allowed in the 'memes' lane (D3).`);
      }
      if (lane === "memes" && (!q.tags || q.tags.length === 0)) {
        errors.push(`${label}: memes lane questions must carry at least 1 neutral tag.`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    totalDrops: input.drops.length,
    totalQuestions,
  };
}

/**
 * Validates and idempotently imports a Drop schedule into PostgreSQL.
 */
export async function importDropSchedule(
  prisma: PrismaClient,
  input: DropScheduleInput,
  options: { dryRun?: boolean; status?: "pending" | "live" } = {}
): Promise<DropImportResult> {
  const validation = validateDropSchedule(input);
  if (!validation.valid) {
    return {
      ok: false,
      dryRun: Boolean(options.dryRun),
      importedDrops: 0,
      importedQuestions: 0,
      errors: validation.errors,
    };
  }

  if (options.dryRun) {
    return {
      ok: true,
      dryRun: true,
      importedDrops: validation.totalDrops,
      importedQuestions: validation.totalQuestions,
      errors: [],
    };
  }

  const targetStatus = options.status ?? "pending";
  let importedDrops = 0;
  let importedQuestions = 0;

  for (const dropDraft of input.drops) {
    const lane = await prisma.lane.findUnique({ where: { slug: dropDraft.lane } });
    if (!lane) {
      return {
        ok: false,
        dryRun: false,
        importedDrops,
        importedQuestions,
        errors: [`Lane '${dropDraft.lane}' does not exist in database.`],
      };
    }

    const dropDate = new Date(`${dropDraft.drop_date}T00:00:00.000Z`);
    const drop = await prisma.drop.upsert({
      where: {
        lane_id_drop_date: {
          lane_id: lane.id,
          drop_date: dropDate,
        },
      },
      update: {
        opens_at: dropOpensAt(dropDraft.drop_date),
        closes_at: dropClosesAt(dropDraft.drop_date),
        status: targetStatus,
      },
      create: {
        lane_id: lane.id,
        drop_date: dropDate,
        opens_at: dropOpensAt(dropDraft.drop_date),
        closes_at: dropClosesAt(dropDraft.drop_date),
        status: targetStatus,
      },
    });
    importedDrops++;

    for (const qDraft of dropDraft.questions) {
      const qType = mapFormatToQuestionType(qDraft.format);
      const renderVariant = qDraft.render_variant ?? (dropDraft.lane === "memes" ? "meme" : "standard");
      const payload = {
        prompt: qDraft.prompt,
        ...(qDraft.template_key ? { template_key: qDraft.template_key } : {}),
        ...(qDraft.tags && qDraft.tags.length > 0 ? { subject_tags: qDraft.tags } : {}),
        ...(qDraft.format === "slider7" ? { min: 1, max: 7 } : {}),
        ...(qDraft.payload ?? {}),
      } as Prisma.InputJsonValue;

      const question = await prisma.question.upsert({
        where: {
          drop_id_position: {
            drop_id: drop.id,
            position: qDraft.position,
          },
        },
        update: {
          lane_id: lane.id,
          type: qType,
          format: qDraft.format,
          render_variant: renderVariant,
          payload,
        },
        create: {
          drop_id: drop.id,
          lane_id: lane.id,
          position: qDraft.position,
          type: qType,
          format: qDraft.format,
          render_variant: renderVariant,
          payload,
        },
      });
      importedQuestions++;

      await prisma.answerOption.deleteMany({ where: { question_id: question.id } });
      const opts = qDraft.options ?? [];
      for (let i = 0; i < opts.length; i++) {
        const opt = opts[i]!;
        await prisma.answerOption.create({
          data: {
            question_id: question.id,
            value: opt.value,
            label: opt.label,
            display_order: opt.display_order ?? i + 1,
          },
        });
      }
    }
  }

  return {
    ok: true,
    dryRun: false,
    importedDrops,
    importedQuestions,
    errors: [],
  };
}
