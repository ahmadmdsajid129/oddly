/**
 * @file text-embedding.worker.ts
 * @package @oddly/worker
 *
 * Step 3-4 BullMQ CPU worker for Say It free-text answers (Stage L6 / P10Q.03).
 * Runs 100% locally on CPU with zero cloud API calls.
 */

import {
  normalizeSayItText,
  screenSayItText,
  embedSayItTextCpu,
  quantizeEmbedding,
  buildArchetypeCentroids,
  tagSayItArchetype,
  SAY_IT_MIN_CONFIDENCE,
} from "@oddly/shared";
import { prisma } from "../db.js";

export interface TextEmbeddingJobPayload {
  submission_id: string;
  player_id: string;
  question_id: string;
  lane_id?: string | null;
  drop_date: string; // YYYY-MM-DD
  raw_text: string;
}

export interface TextEmbeddingResult {
  stored: boolean;
  archetype_key: string | null;
  confidence: number | null;
  latency_ms: number;
  rejected_reason?: string | null;
}

const ARCHETYPE_CENTROIDS = buildArchetypeCentroids();

export class TextEmbeddingWorker {
  static async processTextAnswer(
    payload: TextEmbeddingJobPayload
  ): Promise<TextEmbeddingResult> {
    const t0 = performance.now();
    const normalized = normalizeSayItText(payload.raw_text);
    const screening = screenSayItText(normalized);

    if (!screening.allowed) {
      return {
        stored: false,
        archetype_key: null,
        confidence: null,
        latency_ms: performance.now() - t0,
        rejected_reason: screening.reason,
      };
    }

    const vector = embedSayItTextCpu(normalized);
    const quantized = quantizeEmbedding(vector);
    const tag = tagSayItArchetype(vector, ARCHETYPE_CENTROIDS, SAY_IT_MIN_CONFIDENCE);

    const now = new Date();
    const purgeRawAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const purgeAllAt = new Date(now.getTime() + 28 * 24 * 60 * 60 * 1000);
    const dropDate = new Date(`${payload.drop_date}T00:00:00.000Z`);

    await prisma.answerText.upsert({
      where: {
        player_id_question_id_drop_date: {
          player_id: payload.player_id,
          question_id: payload.question_id,
          drop_date: dropDate,
        },
      },
      update: {
        submission_id: payload.submission_id,
        lane_id: payload.lane_id ?? null,
        raw_text: normalized,
        embedding: quantized,
        archetype_key: tag.archetype_key,
        confidence: tag.confidence,
        purge_raw_at: purgeRawAt,
        purge_all_at: purgeAllAt,
      },
      create: {
        submission_id: payload.submission_id,
        player_id: payload.player_id,
        question_id: payload.question_id,
        lane_id: payload.lane_id ?? null,
        drop_date: dropDate,
        raw_text: normalized,
        embedding: quantized,
        archetype_key: tag.archetype_key,
        confidence: tag.confidence,
        purge_raw_at: purgeRawAt,
        purge_all_at: purgeAllAt,
      },
    });

    return {
      stored: true,
      archetype_key: tag.archetype_key,
      confidence: tag.confidence,
      latency_ms: performance.now() - t0,
    };
  }
}

