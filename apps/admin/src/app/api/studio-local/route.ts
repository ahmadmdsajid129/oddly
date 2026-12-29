import { NextRequest, NextResponse } from "next/server";
import {
  generateLocalDraft,
  localOllamaReady,
  localStudioRequest,
  OLLAMA_MODEL,
} from "@/lib/studio-local";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
let generating = false;
function allowed(req: NextRequest) {
  return localStudioRequest(req.headers.get("host"), req.headers.get("origin"), req.method);
}
export async function GET(req: NextRequest) {
  if (!allowed(req)) return new NextResponse(null, { status: 404 });
  return NextResponse.json(
    { local: true, ready: await localOllamaReady(), model: OLLAMA_MODEL },
    { headers: { "Cache-Control": "no-store" } }
  );
}
export async function POST(req: NextRequest) {
  if (!allowed(req)) return new NextResponse(null, { status: 404 });
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return NextResponse.json({ message: "Expected a JSON game description." }, { status: 415 });
  const length = Number(req.headers.get("content-length") ?? "0");
  if (length > 8000)
    return NextResponse.json({ message: "Game description is too long." }, { status: 413 });
  const raw = await req.text().catch(() => "");
  if (raw.length > 8000)
    return NextResponse.json({ message: "Game description is too long." }, { status: 413 });
  let prompt = "";
  try {
    const data = JSON.parse(raw);
    if (typeof data.prompt === "string") prompt = data.prompt.trim();
  } catch {}
  if (prompt.length < 5 || prompt.length > 1500)
    return NextResponse.json(
      { message: "Describe a game in 5 to 1,500 characters." },
      { status: 400 }
    );
  if (generating)
    return NextResponse.json(
      { message: "A local draft is already being generated." },
      { status: 429 }
    );
  generating = true;
  try {
    return NextResponse.json(await generateLocalDraft(prompt), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return NextResponse.json(
      { message: e instanceof Error ? e.message : "Local draft unavailable." },
      { status: 422 }
    );
  } finally {
    generating = false;
  }
}
