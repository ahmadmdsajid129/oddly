import { afterEach, describe, expect, it, vi } from "vitest";
import { visualRotation } from "@oddly/shared/engine";
import { generateStudioDraft } from "./studio-ai.js";

describe("Studio AI", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("uses a configured provider and verifies the returned editable draft", async () => {
    vi.stubEnv("STUDIO_AI_ENABLED", "true");
    vi.stubEnv("STUDIO_AI_MODEL", "test-model");
    vi.stubEnv("OPENAI_API_KEY", "test-only");
    const output = (value: unknown) =>
      new Response(
        JSON.stringify({
          status: "completed",
          output: [{ content: [{ type: "output_text", text: JSON.stringify(value) }] }],
        }),
        { status: 200 }
      );
    const f = vi.fn(async () => output(visualRotation()));
    const doc = await generateStudioDraft("Create a visual rotation puzzle", f);
    expect(doc.name).toBe(visualRotation().name);
    expect(f).toHaveBeenCalledTimes(1);
    await expect(
      generateStudioDraft("invalid", async () => output({ ...visualRotation(), entry: "missing" }))
    ).rejects.toThrow("validation");
    await expect(
      generateStudioDraft("invalid", async () => output({ script: "alert(1)" }))
    ).rejects.toThrow("unsupported");
  });
  it("does not call a provider unless explicitly enabled", async () => {
    vi.stubEnv("STUDIO_AI_ENABLED", "false");
    const f = vi.fn();
    await expect(generateStudioDraft("make something", f)).rejects.toThrow("not configured");
    expect(f).not.toHaveBeenCalled();
  });
});
