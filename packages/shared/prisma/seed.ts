/**
 * @file seed.ts
 * @package @oddly/shared
 *
 * Authoritative dynamic database seed script for Oddly v1.
 * Loads:
 *   1. content.json -> app_content table (all UI copy, D-005)
 *   2. config.json -> app_config table (feature flags & runtime limits, D-005)
 *   3. tiers.json -> tier_definitions table (dynamic thresholds, D-005)
 *   4. batch_001.json -> drops, questions, answer_options tables (14 days of gameplay)
 *
 * Idempotent: can be executed repeatedly without duplication.
 */

import { PrismaClient, DropStatus, QuestionType, TierEnum } from "../generated/client/index.js";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { dropOpensAt, dropClosesAt, getTwinDay, offsetDate } from "../src/dates.js";
import { SEED_MEMES_LANE_DROPS } from "../src/seeds/memes-lane-drops.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const prisma = new PrismaClient();

async function main() {
  console.log("🌱 Starting Oddly database seed...");

  // 1. Seed app_content
  const contentPath = join(__dirname, "seed", "content.json");
  const contentData: Array<{ key: string; locale: string; value: string }> = JSON.parse(
    readFileSync(contentPath, "utf-8")
  );

  console.log(`  Seeding ${contentData.length} app_content strings...`);
  for (const item of contentData) {
    await prisma.appContent.upsert({
      where: {
        key_locale: {
          key: item.key,
          locale: item.locale,
        },
      },
      update: { value: item.value },
      create: {
        key: item.key,
        locale: item.locale,
        value: item.value,
      },
    });
  }

  // 2. Seed app_config
  const configPath = join(__dirname, "seed", "config.json");
  const configData: Array<{ key: string; value: any }> = JSON.parse(
    readFileSync(configPath, "utf-8")
  );

  console.log(`  Seeding ${configData.length} app_config items...`);
  for (const item of configData) {
    await prisma.appConfig.upsert({
      where: { key: item.key },
      update: { value: item.value },
      create: {
        key: item.key,
        value: item.value,
      },
    });
  }

  // 3. Seed tier_definitions
  const tiersPath = join(__dirname, "seed", "tiers.json");
  const tiersData: Array<{
    tier: "Common" | "Uncommon" | "Rare" | "Mythic";
    min_percentile: number;
    max_percentile: number;
    label: string;
    description: string;
    badge_color: string;
  }> = JSON.parse(readFileSync(tiersPath, "utf-8"));

  console.log(`  Seeding ${tiersData.length} tier definitions...`);
  for (const item of tiersData) {
    await prisma.tierDefinition.upsert({
      where: { tier: item.tier as TierEnum },
      update: {
        min_percentile: item.min_percentile,
        max_percentile: item.max_percentile,
        label: item.label,
        description: item.description,
        badge_color: item.badge_color,
      },
      create: {
        tier: item.tier as TierEnum,
        min_percentile: item.min_percentile,
        max_percentile: item.max_percentile,
        label: item.label,
        description: item.description,
        badge_color: item.badge_color,
      },
    });
  }

  // 3.5. Ensure core lanes exist before seeding Drops
  const defaultEverydayLane = await prisma.lane.upsert({
    where: { slug: "everyday" },
    update: {},
    create: {
      id: "00000000-0000-4000-a000-000000000001",
      slug: "everyday",
      name_key: "lane.everyday.name",
      description_key: "lane.everyday.desc",
      accent_token: "violet",
      icon_key: "sparkles",
      status: "open",
      sort_order: 1,
    },
  });
  await prisma.lane.upsert({
    where: { slug: "memes" },
    update: {},
    create: {
      id: "00000000-0000-4000-a000-000000000002",
      slug: "memes",
      name_key: "lane.memes.name",
      description_key: "lane.memes.desc",
      accent_token: "sun",
      icon_key: "smile",
      status: "open",
      sort_order: 2,
      memes_presentation: true,
    },
  });

  // 4. Seed 14-day question batch (batch_001.json)
  const batchPath = join(__dirname, "seed", "batch_001.json");
  const batchData = JSON.parse(readFileSync(batchPath, "utf-8"));
  const everydayLaneId = defaultEverydayLane.id;

  console.log(`  Seeding ${batchData.drops.length} drops from ${batchData.batch_id}...`);
  for (const dropItem of batchData.drops) {
    const dropDateStr = dropItem.drop_date; // YYYY-MM-DD
    const dropDateObj = new Date(`${dropDateStr}T00:00:00.000Z`);
    const opensAt = dropOpensAt(dropDateStr);
    const closesAt = dropClosesAt(dropDateStr);

    const drop = await prisma.drop.upsert({
      where: {
        lane_id_drop_date: {
          lane_id: everydayLaneId,
          drop_date: dropDateObj,
        },
      },
      update: {
        lane_id: everydayLaneId,
        opens_at: opensAt,
        closes_at: closesAt,
      },
      create: {
        lane_id: everydayLaneId,
        drop_date: dropDateObj,
        opens_at: opensAt,
        closes_at: closesAt,
        status: DropStatus.pending,
      },
    });

    for (const qItem of dropItem.questions) {
      const question = await prisma.question.upsert({
        where: {
          drop_id_position: {
            drop_id: drop.id,
            position: qItem.position,
          },
        },
        update: {
          lane_id: everydayLaneId,
          type: qItem.type as QuestionType,
          payload: qItem.payload,
        },
        create: {
          drop_id: drop.id,
          lane_id: everydayLaneId,
          position: qItem.position,
          type: qItem.type as QuestionType,
          payload: qItem.payload,
        },
      });

      // Insert or clean answer options for this question
      if (qItem.answer_options && qItem.answer_options.length > 0) {
        // Clear previous options to keep idempotent
        await prisma.answerOption.deleteMany({
          where: { question_id: question.id },
        });

        for (const opt of qItem.answer_options) {
          await prisma.answerOption.create({
            data: {
              question_id: question.id,
              label: opt.label,
              value: opt.value,
              display_order: opt.display_order,
              illustration_key: opt.illustration_key ?? null,
            },
          });
        }
      }
    }

    // Assign designated Telepathy question (P10C.01)
    const allQuestions = await prisma.question.findMany({
      where: { drop_id: drop.id },
      include: { answerOptions: true },
      orderBy: { position: "asc" },
    });
    const telepathyCandidate = allQuestions.find(
      (q) => (q.type === "text" || q.type === "image") && q.answerOptions.length >= 2 && q.answerOptions.length <= 4
    ) || allQuestions[0];
    if (telepathyCandidate) {
      await prisma.drop.update({
        where: { id: drop.id },
        data: { telepathy_question_id: telepathyCandidate.id },
      });
    }
  }

  // 5. Seed Memes Lane Runway Drops (P10V.23 / P10O.05)
  const todayStr = getTwinDay(new Date());
  console.log(`  Seeding ${SEED_MEMES_LANE_DROPS.length} Memes lane drops starting ${todayStr}...`);
  const memesLane = await prisma.lane.findUnique({ where: { slug: "memes" } });
  if (memesLane) {
    for (let idx = 0; idx < SEED_MEMES_LANE_DROPS.length; idx++) {
      const mDrop = SEED_MEMES_LANE_DROPS[idx];
      const dropDateStr = offsetDate(todayStr, idx);
      const dropDate = new Date(`${dropDateStr}T00:00:00.000Z`);
      const opensAt = dropOpensAt(dropDateStr);
      const closesAt = dropClosesAt(dropDateStr);
      const status = idx === 0 ? DropStatus.live : DropStatus.pending;
      const drop = await prisma.drop.upsert({
        where: {
          lane_id_drop_date: {
            lane_id: memesLane.id,
            drop_date: dropDate,
          },
        },
        update: {
          status,
          opens_at: opensAt,
          closes_at: closesAt,
        },
        create: {
          lane_id: memesLane.id,
          drop_date: dropDate,
          status,
          opens_at: opensAt,
          closes_at: closesAt,
        },
      });

      for (let i = 0; i < mDrop.questions.length; i++) {
        const qDraft = mDrop.questions[i];
        const question = await prisma.question.upsert({
          where: {
            drop_id_position: {
              drop_id: drop.id,
              position: qDraft.position,
            },
          },
          update: {
            type: "text",
            format: qDraft.format,
            lane_id: memesLane.id,
            render_variant: qDraft.render_variant,
            payload: {
              prompt: qDraft.prompt,
              template_key: qDraft.template_key,
              subject_tags: qDraft.subject_tags,
              ...qDraft.payload,
            },
          },
          create: {
            drop_id: drop.id,
            position: qDraft.position,
            type: "text",
            format: qDraft.format,
            lane_id: memesLane.id,
            render_variant: qDraft.render_variant,
            payload: {
              prompt: qDraft.prompt,
              template_key: qDraft.template_key,
              subject_tags: qDraft.subject_tags,
              ...qDraft.payload,
            },
          },
        });

        if (qDraft.answer_options && qDraft.answer_options.length > 0) {
          await prisma.answerOption.deleteMany({
            where: { question_id: question.id },
          });
          for (let j = 0; j < qDraft.answer_options.length; j++) {
            const opt = qDraft.answer_options[j];
            await prisma.answerOption.create({
              data: {
                question_id: question.id,
                label: opt.label,
                value: opt.value,
                display_order: j + 1,
                illustration_key: (opt as any).illustration_key ?? null,
              },
            });
          }
        }
      }

      // Assign designated Telepathy question for Memes lane (P10O.04)
      const memeQuestions = await prisma.question.findMany({
        where: { drop_id: drop.id },
        include: { answerOptions: true },
        orderBy: { position: "asc" },
      });
      const memeTelepathyCandidate =
        memeQuestions.find(
          (q) => q.format === "pick1" && q.answerOptions.length >= 2 && q.answerOptions.length <= 4 && q.position === 5
        ) ||
        memeQuestions.find(
          (q) => q.format === "pick1" && q.answerOptions.length >= 2 && q.answerOptions.length <= 4
        ) ||
        memeQuestions[0];
      if (memeTelepathyCandidate) {
        await prisma.drop.update({
          where: { id: drop.id },
          data: { telepathy_question_id: memeTelepathyCandidate.id },
        });
      }
    }
  }

  // 6. Ensure Everyday Lane has today's drop seeded
  const everydayLane = await prisma.lane.findUnique({ where: { slug: "everyday" } });
  if (everydayLane) {
    const todayDate = new Date(`${todayStr}T00:00:00.000Z`);
    const existingToday = await prisma.drop.findFirst({
      where: { lane_id: everydayLane.id, drop_date: todayDate },
      include: { questions: true },
    });
    if (!existingToday || existingToday.questions.length !== 5) {
      console.log(`  Seeding today's Everyday drop (${todayStr})...`);
      const sampleDrop = await prisma.drop.findFirst({
        where: { lane_id: everydayLane.id },
        include: { questions: { include: { answerOptions: true }, orderBy: { position: "asc" } } },
      });
      if (sampleDrop && sampleDrop.questions.length === 5) {
        const drop = await prisma.drop.upsert({
          where: {
            lane_id_drop_date: {
              lane_id: everydayLane.id,
              drop_date: todayDate,
            },
          },
          update: { status: DropStatus.live, opens_at: dropOpensAt(todayStr), closes_at: dropClosesAt(todayStr) },
          create: {
            lane_id: everydayLane.id,
            drop_date: todayDate,
            status: DropStatus.live,
            opens_at: dropOpensAt(todayStr),
            closes_at: dropClosesAt(todayStr),
          },
        });

        for (const sq of sampleDrop.questions) {
          const q = await prisma.question.upsert({
            where: { drop_id_position: { drop_id: drop.id, position: sq.position } },
            update: { type: sq.type, format: sq.format, payload: sq.payload as any, lane_id: everydayLane.id },
            create: { drop_id: drop.id, position: sq.position, type: sq.type, format: sq.format, payload: sq.payload as any, lane_id: everydayLane.id },
          });
          await prisma.answerOption.deleteMany({ where: { question_id: q.id } });
          for (const opt of sq.answerOptions) {
            await prisma.answerOption.create({
              data: {
                question_id: q.id,
                label: opt.label,
                value: opt.value,
                display_order: opt.display_order,
                illustration_key: opt.illustration_key,
              },
            });
          }
        }
      }
    }
  }

  console.log("✅ Seed completed successfully!");
}

main()
  .catch((e) => {
    console.error("❌ Seed failed with error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

