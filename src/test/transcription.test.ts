import { afterEach, describe, expect, it, vi } from "vitest";
import { transcriptionInput } from "@/lib/transcription-input";
import { transcribeRecording } from "@/lib/transcription-service.server";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("ElevenLabs transcription", () => {
  it("sends Georgian recordings to Scribe with the Georgian language code", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "test-key");
    const request = vi.fn(async (_url: string, init: RequestInit) => {
      const body = init.body;
      if (!(body instanceof FormData)) throw new Error("Missing audio form");
      expect(body.get("model_id")).toBe("scribe_v2");
      expect(body.get("language_code")).toBe("kat");
      expect(body.get("file")).toBeInstanceOf(Blob);
      return Response.json({ text: "  როდის მთავრდება საუზმე?  " });
    });
    vi.stubGlobal("fetch", request);
    expect(
      await transcribeRecording({ audio: "YWJj", mimeType: "audio/webm", language: "ka" }),
    ).toEqual({ text: "როდის მთავრდება საუზმე?" });
    expect(request).toHaveBeenCalledOnce();
  });
  it("supports English through the same service", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "test-key");
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      if (!(init.body instanceof FormData)) throw new Error("Missing audio form");
      expect(init.body.get("language_code")).toBe("eng");
      return Response.json({ text: "When is breakfast?" });
    });
    expect(
      await transcribeRecording({ audio: "YWJj", mimeType: "audio/mp4", language: "en" }),
    ).toEqual({ text: "When is breakfast?" });
  });
  it("reports a refusing service as unavailable without passing on provider text", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "test-key");
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      async () => new Response("quota_exceeded for key sk_secret", { status: 429 }),
    );
    await expect(
      transcribeRecording({ audio: "YWJj", mimeType: "audio/webm", language: "ka" }),
    ).rejects.toThrow(/^TRANSCRIPTION_UNAVAILABLE$/);
    expect(JSON.stringify(logged.mock.calls)).not.toMatch(/quota_exceeded|sk_secret|YWJj|test-key/);
    logged.mockRestore();
  });
  it("tells a rejected recording apart from an unavailable service", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "test-key");
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal("fetch", async () => new Response("bad audio", { status: 422 }));
    await expect(
      transcribeRecording({ audio: "YWJj", mimeType: "audio/webm", language: "ka" }),
    ).rejects.toThrow(/^TRANSCRIPTION_FAILED$/);
    vi.restoreAllMocks();
  });
  it("rejects invalid audio and unsupported languages before calling ElevenLabs", () => {
    expect(
      transcriptionInput.safeParse({ audio: "not audio!", mimeType: "audio/webm", language: "ka" })
        .success,
    ).toBe(false);
    expect(
      transcriptionInput.safeParse({ audio: "YWJj", mimeType: "text/html", language: "ka" })
        .success,
    ).toBe(false);
    expect(
      transcriptionInput.safeParse({ audio: "YWJj", mimeType: "audio/webm", language: "fr" })
        .success,
    ).toBe(false);
  });
});
