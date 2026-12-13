/**
 * @file drop-importer.test.ts
 * @package @oddly/shared
 *
 * Unit tests for Phase D2 (D2.01) Drop Schedule Importer (CSV/JSON, format & forbidden-topics validation).
 */

import { describe, expect, it } from "vitest";
import { parseDropCsv, validateDropSchedule, type DropScheduleInput } from "./drop-importer.js";

function make5Questions(lane: string) {
  return [
    {
      position: 1,
      format: "pick1" as const,
      prompt: "Morning drink of choice?",
      options: [
        { value: "tea", label: "Masala Chai" },
        { value: "coffee", label: "Filter Coffee" },
      ],
      tags: ["food-style"],
      render_variant: lane === "memes" ? ("meme" as const) : ("standard" as const),
      template_key: lane === "memes" ? "snooze-battle" : undefined,
    },
    {
      position: 2,
      format: "slider7" as const,
      prompt: "How early do you wake up on Sunday?",
      options: [],
      tags: ["sleep-and-time"],
      render_variant: lane === "memes" ? ("meme" as const) : ("standard" as const),
      template_key: lane === "memes" ? "snooze-battle" : undefined,
    },
    {
      position: 3,
      format: "pick2of6" as const,
      prompt: "Pick two desk essentials:",
      options: [
        { value: "a", label: "Mug" },
        { value: "b", label: "Notebook" },
        { value: "c", label: "Lamp" },
        { value: "d", label: "Plant" },
        { value: "e", label: "Pen" },
        { value: "f", label: "Sticky notes" },
      ],
      tags: ["daily-habits"],
      render_variant: lane === "memes" ? ("meme" as const) : ("standard" as const),
      template_key: lane === "memes" ? "snooze-battle" : undefined,
    },
    {
      position: 4,
      format: "rank3" as const,
      prompt: "Rank these weekend snacks:",
      options: [
        { value: "x", label: "Samosa" },
        { value: "y", label: "Popcorn" },
        { value: "z", label: "Roasted peanuts" },
      ],
      tags: ["food-style"],
      render_variant: lane === "memes" ? ("meme" as const) : ("standard" as const),
      template_key: lane === "memes" ? "snooze-battle" : undefined,
    },
    {
      position: 5,
      format: "pick1" as const,
      prompt: "Window seat or aisle seat?",
      options: [
        { value: "window", label: "Window" },
        { value: "aisle", label: "Aisle" },
      ],
      tags: ["quirks"],
      render_variant: lane === "memes" ? ("meme" as const) : ("standard" as const),
      template_key: lane === "memes" ? "snooze-battle" : undefined,
    },
  ];
}

describe("Phase D2 (D2.01): Drop Schedule Importer", () => {
  it("validates a 14-day Everyday + Memes schedule (28 Drops, 140 questions)", () => {
    const drops: DropScheduleInput["drops"] = [];
    for (let day = 1; day <= 14; day++) {
      const dd = String(day).padStart(2, "0");
      drops.push({
        lane: "everyday",
        drop_date: `2027-01-${dd}`,
        questions: make5Questions("everyday"),
      });
      drops.push({
        lane: "memes",
        drop_date: `2027-01-${dd}`,
        questions: make5Questions("memes"),
      });
    }

    const res = validateDropSchedule({ drops });
    expect(res.valid).toBe(true);
    expect(res.errors).toEqual([]);
    expect(res.totalDrops).toBe(28);
    expect(res.totalQuestions).toBe(140);
  });

  it("parses CSV rows into grouped Drops and validates them", () => {
    const csv = [
      "lane,drop_date,position,format,prompt,options,tags,render_variant,template_key",
      "everyday,2027-02-01,1,pick1,Tea or coffee?,tea:Tea|coffee:Coffee,food-style,,",
      "everyday,2027-02-01,2,slider7,Sunday alarm mood?,,sleep-and-time,,",
      "everyday,2027-02-01,3,pick2of6,Pick two snacks,a:One|b:Two|c:Three|d:Four|e:Five|f:Six,food-style,,",
      "everyday,2027-02-01,4,rank3,Rank weather,sun:Sunny|rain:Rainy|wind:Windy,quirks,,",
      "everyday,2027-02-01,5,pick1,Early bird or night owl?,early:Early|night:Night,sleep-and-time,,",
    ].join("\n");

    const parsed = parseDropCsv(csv);
    expect(parsed.drops).toHaveLength(1);
    expect(parsed.drops[0]!.questions).toHaveLength(5);
    const res = validateDropSchedule(parsed);
    expect(res.valid).toBe(true);
  });

  it("rejects forbidden-topic prompts, options, and tags", () => {
    const badPrompt: DropScheduleInput = {
      drops: [
        {
          lane: "everyday",
          drop_date: "2027-02-02",
          questions: make5Questions("everyday").map((q, idx) =>
            idx === 0 ? { ...q, prompt: "Which election party wins?" } : q
          ),
        },
      ],
    };
    const res = validateDropSchedule(badPrompt);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes("forbidden-topics"))).toBe(true);
  });

  it("rejects meme render_variant outside memes lane (D3 isolation)", () => {
    const badLane: DropScheduleInput = {
      drops: [
        {
          lane: "everyday",
          drop_date: "2027-02-03",
          questions: make5Questions("everyday").map((q, idx) =>
            idx === 0 ? { ...q, render_variant: "meme" } : q
          ),
        },
      ],
    };
    const res = validateDropSchedule(badLane);
    expect(res.valid).toBe(false);
    expect(res.errors.some((e) => e.includes("memes"))).toBe(true);
  });
});

