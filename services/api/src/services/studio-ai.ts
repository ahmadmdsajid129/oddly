import {
  compileProject,
  delayedMirror,
  visualChoice,
  visualRotation,
  projectSchema,
  type EngineProject,
} from "@oddly/shared/engine";

export function studioAiConfigured() {
  return (
    process.env.STUDIO_AI_ENABLED === "true" &&
    !!process.env.STUDIO_AI_MODEL &&
    !!process.env.OPENAI_API_KEY
  );
}

/** Only the owner's game description goes to the configured provider. Model output is untrusted data. */
export async function generateStudioDraft(
  prompt: string,
  fetcher: typeof fetch = fetch
): Promise<EngineProject> {
  if (!studioAiConfigured()) throw new Error("AI generation is not configured.");
  const examples = [delayedMirror(), visualChoice(), visualRotation()];
  const instructions = [
    "You design original short 2D puzzle games for OmeTwin. Return exactly one JSON object representing an editable project, no prose or markdown.",
    "Build new mechanics using the supplied examples as schema references, not game-specific executable code. Use only supported structures. No URLs, uploaded asset data, scripts, contact information, or personal information.",
    "800x500 logical board; 20 ticks/sec; up to 1200 ticks, 8 scenes, 48 objects/scene, 64 rules/scene, 24 integer variables. Every reference must point to an existing ID. Include a clear winning finish and a player-visible instruction. Use role input 0/1 for live cooperative controls. For live, mode duo and live true. Use tap, press, drag, release, left/right/up/down, wait, tick, hold, swipe, pinch (input dx specifies distance change) or enter events. Use math value/add/subtract/multiply/divide/modulo/min/max/reflect/random. Conditions compare, overlap or contact. Actions set, scene, finish, sound. Use only token colors from examples. Keep the puzzle solvable and short.",
    "Exact example project documents: " + JSON.stringify(examples),
  ].join("\n");
  const response = await fetcher("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.OPENAI_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: process.env.STUDIO_AI_MODEL,
      instructions,
      input: prompt,
      store: false,
      max_output_tokens: 6500,
      text: { format: { type: "json_object" } },
    }),
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error("AI provider could not generate a draft.");
  const data = (await response.json()) as {
    status?: string;
    output?: { content?: { type?: string; text?: string }[] }[];
  };
  if (data.status !== "completed") throw new Error("AI draft generation did not complete.");
  const text =
    data.output
      ?.flatMap((o) => o.content ?? [])
      .filter((c) => c.type === "output_text")
      .map((c) => c.text)
      .join("") ?? "";
  if (!text || text.length > 200_000) throw new Error("AI output was too large or empty.");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("AI returned malformed game data.");
  }
  const safe = projectSchema.safeParse(parsed);
  if (!safe.success || safe.data.assets.some((a) => a.kind === "image"))
    throw new Error("AI returned an unsupported game document.");
  const compiled = compileProject(safe.data);
  if (!compiled.project)
    throw new Error("AI draft did not pass validation: " + compiled.errors.join(" ").slice(0, 350));
  return compiled.project;
}
