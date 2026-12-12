/**
 * @file purge-text-lifecycle.job.ts
 * @package @oddly/worker
 *
 * Step 7 Automated Lifecycle Purge Job for Say It free-text answers (Stage L6 / P10Q.06):
 * 1. Nullifies raw_text after 7 days (purge_raw_at <= now)
 * 2. Hard-deletes embedding rows after 28 days (purge_all_at <= now)
 * 3. Instant account purge on DPDP erasure request
 */

import { prisma } from "../db.js";

export interface PurgeTextLifecycleResult {
  rawTextsCleared: number;
  rowsDeleted: number;
}

export class PurgeTextLifecycleJob {
  static async runNightlyPurge(now: Date = new Date()): Promise<PurgeTextLifecycleResult> {
    const rawCleared = await prisma.answerText.updateMany({
      where: {
        raw_text: { not: null },
        purge_raw_at: { lte: now },
      },
      data: { raw_text: null },
    });

    const rowsDeleted = await prisma.answerText.deleteMany({
      where: {
        purge_all_at: { lte: now },
      },
    });

    return {
      rawTextsCleared: rawCleared.count,
      rowsDeleted: rowsDeleted.count,
    };
  }

  static async purgePlayerText(playerId: string): Promise<{ answerTexts: number; strikes: number }> {
    const [texts, strikes] = await Promise.all([
      prisma.answerText.deleteMany({ where: { player_id: playerId } }),
      prisma.textModerationStrike.deleteMany({ where: { player_id: playerId } }),
    ]);

    return {
      answerTexts: texts.count,
      strikes: strikes.count,
    };
  }
}

