"use client";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { DailyGame } from "@/components/games/DailyGame";
export default function GamePage({params}:{params:{game:string}}){if(params.game!=="ghost-twin"&&params.game!=="twin-perception")notFound();return <Suspense fallback={<p className="p-5">Opening your game…</p>}><DailyGame game={params.game==="ghost-twin"?"ghost":"perception"}/></Suspense>}
