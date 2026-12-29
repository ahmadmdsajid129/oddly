import { afterEach, describe, expect, it, vi } from "vitest";
import { localBlueprintExample, validateProject } from "@oddly/shared/engine";
import {
  generateLocalDraft,
  localStudioRequest,
  OLLAMA_MODEL,
  OLLAMA_ORIGIN,
  STUDIO_LOCAL_ORIGIN,
} from "./studio-local";

afterEach(() => vi.unstubAllEnvs());
describe("local CPU Studio", () => {
  it("rejects deployed, cross-origin and disabled access", () => {
    vi.stubEnv("STUDIO_LOCAL_OLLAMA", "1");
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("RENDER", "");
    expect(localStudioRequest("127.0.0.1:3138", STUDIO_LOCAL_ORIGIN, "POST")).toBe(true);
    expect(localStudioRequest("127.0.0.1:3138", "https://unexpected.test", "POST")).toBe(false);
    expect(localStudioRequest("deployed.vercel.app", STUDIO_LOCAL_ORIGIN, "POST")).toBe(false);
    vi.stubEnv("VERCEL", "1");
    expect(localStudioRequest("127.0.0.1:3138", STUDIO_LOCAL_ORIGIN, "GET")).toBe(false);
  });
  it("calls the pinned loopback model in CPU mode and only returns validated drafts", async () => {
    const fetcher = vi.fn(async (_url: RequestInfo | URL, _options?: RequestInit) =>
      Response.json({
        done: true,
        done_reason: "stop",
        response: JSON.stringify(localBlueprintExample),
      })
    );
    const result = await generateLocalDraft("Make a paper maze and memory puzzle", fetcher);
    expect(validateProject(result.document, result.proofs).errors).toEqual([]);
    expect(fetcher.mock.calls[0]?.[0]).toBe(OLLAMA_ORIGIN + "/api/generate");
    expect(JSON.parse(fetcher.mock.calls[0]?.[1]?.body as string)).toMatchObject({
      model: OLLAMA_MODEL,
      options: { num_gpu: 0 },
      stream: false,
    });
  });
  it("makes one correction attempt when output fails validation", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ done: true, response: '{"script":"unsupported"}' }))
      .mockResolvedValueOnce(
        Response.json({ done: true, response: JSON.stringify(localBlueprintExample) })
      );
    expect((await generateLocalDraft("Make a courier maze", fetcher)).document.name).toBe(
      "Cloud courier"
    );
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
