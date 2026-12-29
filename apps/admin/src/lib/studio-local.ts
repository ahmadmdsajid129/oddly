import {
  compileLocalBlueprint,
  localBlueprintExample,
  localBlueprintFormat,
} from "@oddly/shared/engine";

export const STUDIO_LOCAL_ORIGIN = "http://127.0.0.1:3138";
export const OLLAMA_ORIGIN = "http://127.0.0.1:11435";
export const OLLAMA_MODEL = "qwen2.5-coder:1.5b";

export function localStudioRequest(host: string | null, origin: string | null, method: string) {
  return (
    process.env.STUDIO_LOCAL_OLLAMA === "1" &&
    !process.env.VERCEL &&
    !process.env.RENDER &&
    host === "127.0.0.1:3138" &&
    (method === "GET" || origin === STUDIO_LOCAL_ORIGIN)
  );
}

export async function localOllamaReady(fetcher: typeof fetch = fetch) {
  try {
    const response = await fetcher(OLLAMA_ORIGIN + "/api/tags", {
      cache: "no-store",
      signal: AbortSignal.timeout(1800),
    });
    if (!response.ok) return false;
    const body = (await response.json()) as { models?: { name: string }[] };
    return body.models?.some((model) => model.name === OLLAMA_MODEL) === true;
  } catch {
    return false;
  }
}

export async function generateLocalDraft(prompt: string, fetcher: typeof fetch = fetch) {
  const system = [
    "Return a small JSON blueprint for an original short solo puzzle. Match the user's theme and mechanics when possible.",
    "Use one to three rounds. Kinds are choice, sequence, memory, and maze.",
    "Choices use 2 to 5 distinct short options. Answer is a list of zero-based option indices; choice needs one answer. Sequence needs a clear instruction explaining the order. Memory displays the target sequence before play.",
    "For a maze use exactly 3 rows of 3 characters, with S start, T target, . open and # wall. Open cells connect orthogonally. Maze options and answer are empty. For other rounds grid is empty.",
    "Use short titles and avoid claims about unsupported features. Produce only JSON.",
    "Example: " + JSON.stringify(localBlueprintExample),
  ].join("\n");
  let correction = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    let response: Response;
    try {
      response = await fetcher(OLLAMA_ORIGIN + "/api/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          model: OLLAMA_MODEL,
          system,
          prompt: prompt + correction,
          format: localBlueprintFormat,
          stream: false,
          keep_alive: "2m",
          options: { num_gpu: 0, num_ctx: 3072, num_predict: 850, temperature: 0.15, seed: 42 },
        }),
        signal: AbortSignal.timeout(150000),
      });
    } catch {
      throw new Error(
        "The local model did not respond. Check that Ollama is running and try a shorter description."
      );
    }
    if (!response.ok)
      throw new Error(
        "Ollama could not load the local model. Run the local Studio launcher again."
      );
    try {
      const result = (await response.json()) as {
        response?: string;
        done?: boolean;
        done_reason?: string;
      };
      if (
        !result.done ||
        result.done_reason === "length" ||
        !result.response ||
        result.response.length > 20000
      )
        throw new Error("The blueprint was incomplete. Use a simpler two-round idea.");
      return compileLocalBlueprint(JSON.parse(result.response));
    } catch (e) {
      correction =
        "\nYour previous draft could not be played. Simplify it, use one round and verify the answer and all indices. " +
        (e instanceof Error ? e.message.slice(0, 120) : "");
    }
  }
  throw new Error(
    "The local model could not make a playable draft. Try describing one short puzzle with a clear goal."
  );
}
