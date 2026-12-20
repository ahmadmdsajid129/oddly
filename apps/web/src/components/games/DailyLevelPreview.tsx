"use client";
import { useState } from "react";
import { GhostRunner } from "./GhostRunner";
import { PerceptionGame } from "./PerceptionGame";
import { deskAction } from "@/components/ui/DeskSketch";
import { perceptionBoard, perceptionScores, type DailyLevel } from "@oddly/shared/daily-games";
export function DailyLevelPreview({ level }: { level: DailyLevel }) {
  const [run, setRun] = useState(false),
    [score, setScore] = useState<number | null>(null),
    [phone, setPhone] = useState(false);
  const start = () => {
    setScore(null);
    setRun(true);
  };
  return (
    <main className={`mx-auto p-3 space-y-4 text-ink ${phone ? "max-w-[320px]" : "max-w-xl"}`}>
      <header className="space-y-2">
        <p className="font-bold text-sm">Studio preview · Unranked</p>
        <h1 className="font-display text-2xl font-extrabold">{level.title}</h1>
        <div className="flex gap-2 flex-wrap">
          <button className={deskAction} onClick={() => setPhone((v) => !v)}>
            {phone ? "Desktop" : "Mobile"} preview
          </button>
          {!run && (
            <button className={deskAction + " !bg-mint"} onClick={start}>
              {score === null ? "Play level" : "Play again"}
            </button>
          )}
        </div>
      </header>
      {run ? (
        level.game === "ghost" ? (
          <GhostRunner
            seed={0}
            level={level}
            onFinish={(_trace, ticks) => {
              setScore(ticks / 60);
              setRun(false);
            }}
            onInterrupt={() => setRun(false)}
          />
        ) : (
          <PerceptionGame
            seed={0}
            hard={level.hard}
            level={level}
            onFinish={(answers) => {
              setScore(
                perceptionScores(
                  perceptionBoard(0, level.hard, level),
                  answers.map((a) => a.values)
                ).score
              );
              setRun(false);
            }}
            onExit={() => setRun(false)}
          />
        )
      ) : score !== null ? (
        <p
          role="status"
          className="border-2 border-ink rounded-l bg-paper p-4 font-display font-extrabold text-3xl"
        >
          Preview score · {level.game === "ghost" ? `${score.toFixed(1)}s` : `${score}%`}
        </p>
      ) : (
        <p>Playtest the exact authored course. Your result stays in this browser.</p>
      )}
    </main>
  );
}
