/**
 * @file drop-import-cli.integration.test.ts
 * @package @oddly/api
 *
 * Integration test for Phase D2 (D2.01):
 *   - Imports a 14-day Everyday + Memes schedule idempotently into real PostgreSQL
 *   - Rejects a forbidden-topic row via the CLI (`tools/import-drops.mjs`)
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PrismaClient, type DropScheduleInput } from "@oddly/shared";

const execFileAsync = promisify(execFile);

const DATABASE_URL =
  process.env.DATABASE_URL || "postgresql://oddly:oddlypass@localhost:5432/oddly_test?schema=public";

function build5Questions(lane: string) {
  return [
    {
      position: 1,
      format: "pick1" as const,
      prompt: `D2.01 Q1 (${lane}): Window or aisle?`,
      options: [
        { value: "w", label: "Window" },
        { value: "a", label: "Aisle" },
      ],
      tags: ["quirks"],
      render_variant: lane === "memes" ? ("meme" as const) : ("standard" as const),
      template_key: lane === "memes" ? "snooze-battle" : undefined,
    },
    {
      position: 2,
      format: "slider7" as const,
      prompt: `D2.01 Q2 (${lane}): Sunday energy level?`,
      options: [],
      tags: ["sleep-and-time"],
      render_variant: lane === "memes" ? ("meme" as const) : ("standard" as const),
      template_key: lane === "memes" ? "snooze-battle" : undefined,
    },
    {
      position: 3,
      format: "pick2of6" as const,
      prompt: `D2.01 Q3 (${lane}): Pick two desk items`,
      options: [
        { value: "o1", label: "Mug" },
        { value: "o2", label: "Lamp" },
        { value: "o3", label: "Pen" },
        { value: "o4", label: "Pad" },
        { value: "o5", label: "Plant" },
        { value: "o6", label: "Clock" },
      ],
      tags: ["daily-habits"],
      render_variant: lane === "memes" ? ("meme" as const) : ("standard" as const),
      template_key: lane === "memes" ? "snooze-battle" : undefined,
    },
    {
      position: 4,
      format: "rank3" as const,
      prompt: `D2.01 Q4 (${lane}): Rank tea snacks`,
      options: [
        { value: "r1", label: "Biscuit" },
        { value: "r2", label: "Rusk" },
        { value: "r3", label: "Peanuts" },
      ],
      tags: ["food-style"],
      render_variant: lane === "memes" ? ("meme" as const) : ("standard" as const),
      template_key: lane === "memes" ? "snooze-battle" : undefined,
    },
    {
      position: 5,
      format: "pick1" as const,
      prompt: `D2.01 Q5 (${lane}): Rainy day soundtrack?`,
      options: [
        { value: "lofi", label: "Lo-fi" },
        { value: "rain", label: "Just rain" },
      ],
      tags: ["music-mood"],
      render_variant: lane === "memes" ? ("meme" as const) : ("standard" as const),
      template_key: lane === "memes" ? "snooze-battle" : undefined,
    },
  ];
}

describe("Phase D2 (D2.01): Drop Import CLI Integration [Real Postgres]", () => {
  let prisma: PrismaClient;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "oddly-d201-"));
  const scheduleFile = path.join(tmpDir, "schedule-14d.json");
  const badFile = path.join(tmpDir, "bad-forbidden.csv");
  const testDates: Date[] = [];

  beforeAll(async () => {
    prisma = new PrismaClient({ datasourceUrl: DATABASE_URL });
    await prisma.$connect();

    // Ensure everyday and memes lanes exist
    for (const slug of ["everyday", "memes"]) {
      await prisma.lane.upsert({
        where: { slug },
        update: {},
        create: {
          slug,
          name_key: `lane.${slug}.name`,
          description_key: `lane.${slug}.desc`,
          accent_token: slug === "memes" ? "sun" : "violet",
          icon_key: slug === "memes" ? "smile" : "sparkles",
          status: "open",
          sort_order: slug === "memes" ? 2 : 1,
        },
      });
    }

    const drops: DropScheduleInput["drops"] = [];
    for (let day = 1; day <= 14; day++) {
      const dateStr = `2031-03-${String(day).padStart(2, "0")}`;
      testDates.push(new Date(`${dateStr}T00:00:00.000Z`));
      drops.push({ lane: "everyday", drop_date: dateStr, questions: build5Questions("everyday") });
      drops.push({ lane: "memes", drop_date: dateStr, questions: build5Questions("memes") });
    }
    fs.writeFileSync(scheduleFile, JSON.stringify({ drops }), "utf8");

    fs.writeFileSync(
      badFile,
      [
        "lane,drop_date,position,format,prompt,options,tags,render_variant,template_key",
        "everyday,2031-04-01,1,pick1,Which election candidate is best?,a:Alpha|b:Beta,politics,,",
        "everyday,2031-04-01,2,slider7,Sunday mood?,,sleep-and-time,,",
        "everyday,2031-04-01,3,pick2of6,Pick two,a:1|b:2|c:3|d:4|e:5|f:6,quirks,,",
        "everyday,2031-04-01,4,rank3,Rank three,a:1|b:2|c:3,quirks,,",
        "everyday,2031-04-01,5,pick1,Tea or coffee?,t:Tea|c:Coffee,food-style,,",
      ].join("\n"),
      "utf8"
    );
  });

  afterAll(async () => {
    await prisma.answerOption.deleteMany({
      where: { question: { drop: { drop_date: { in: testDates } } } },
    });
    await prisma.question.deleteMany({
      where: { drop: { drop_date: { in: testDates } } },
    });
    await prisma.drop.deleteMany({
      where: { drop_date: { in: testDates } },
    });
    await prisma.$disconnect();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("imports a 14-day Everyday + Memes schedule idempotently via CLI", async () => {
    const cliPath = path.resolve(process.cwd(), "../../tools/import-drops.ts");
    const tsxBin = path.resolve(process.cwd(), "node_modules/.bin/tsx" + (process.platform === "win32" ? ".cmd" : ""));
    const env = { ...process.env, DATABASE_URL };

    const run1 = await execFileAsync(tsxBin, [cliPath, "--file", scheduleFile], { env, shell: process.platform === "win32" });
    const parsed1 = JSON.parse(run1.stdout);
    expect(parsed1.ok).toBe(true);
    expect(parsed1.importedDrops).toBe(28);
    expect(parsed1.importedQuestions).toBe(140);

    // Run a second time to verify idempotency
    const run2 = await execFileAsync(tsxBin, [cliPath, "--file", scheduleFile], { env, shell: process.platform === "win32" });
    const parsed2 = JSON.parse(run2.stdout);
    expect(parsed2.ok).toBe(true);
    expect(parsed2.importedDrops).toBe(28);

    const dbCount = await prisma.drop.count({ where: { drop_date: { in: testDates } } });
    expect(dbCount).toBe(28);
  }, 30000);

  it("rejects a forbidden-topic CSV row with non-zero exit code", async () => {
    const cliPath = path.resolve(process.cwd(), "../../tools/import-drops.ts");
    const tsxBin = path.resolve(process.cwd(), "node_modules/.bin/tsx" + (process.platform === "win32" ? ".cmd" : ""));
    const env = { ...process.env, DATABASE_URL };

    let failed = false;
    try {
      await execFileAsync(tsxBin, [cliPath, "--file", badFile], { env, shell: process.platform === "win32" });
    } catch (err: unknown) {
      failed = true;
      const e = err as { stdout?: string };
      expect(e.stdout).toContain("forbidden-topics");
    }
    expect(failed).toBe(true);
  });
});
