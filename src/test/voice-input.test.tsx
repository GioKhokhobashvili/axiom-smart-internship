import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useVoiceInput } from "@/components/robot/use-voice-input";

class Recorder {
  static isTypeSupported() {
    return true;
  }
  static current: Recorder | null = null;
  state = "inactive";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    Recorder.current = this;
  }
  start() {
    this.state = "recording";
  }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["audio"], { type: "audio/webm" }) });
    this.onstop?.();
  }
}

function setup(transcribe = vi.fn(async () => ({ text: "როდის მთავრდება საუზმე?" }))) {
  const stop = vi.fn();
  const media = { getTracks: () => [{ stop }] };
  vi.stubGlobal("MediaRecorder", Recorder);
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn(async () => media) },
  });
  const onText = vi.fn();
  const onError = vi.fn();
  const hook = renderHook(
    ({ scope }) => useVoiceInput({ scope, language: "ka", transcribe, onText, onError }),
    { initialProps: { scope: "first" } },
  );
  return { ...hook, stop, onText, onError, transcribe };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Recorder.current = null;
});

describe("microphone input", () => {
  it("returns editable Georgian text after stopping and releases the microphone", async () => {
    const { result, stop, onText, transcribe } = setup();
    await act(async () => {
      await result.current.toggle();
    });
    expect(result.current.phase).toBe("recording");
    expect(onText).not.toHaveBeenCalled();
    await act(async () => {
      await result.current.toggle();
    });
    await waitFor(() => expect(result.current.phase).toBe("idle"));
    expect(onText).toHaveBeenCalledWith("როდის მთავრდება საუზმე?", "manual");
    expect(transcribe).toHaveBeenCalledWith({
      audio: "YXVkaW8=",
      language: "ka",
      mimeType: "audio/webm",
    });
    expect(stop).toHaveBeenCalledOnce();
  });
  it("does not transcribe a cancelled recording", async () => {
    const { result, stop, onText, transcribe } = setup();
    await act(async () => {
      await result.current.toggle();
    });
    act(() => result.current.cancel());
    expect(result.current.phase).toBe("idle");
    expect(stop).toHaveBeenCalledOnce();
    expect(onText).not.toHaveBeenCalled();
    expect(transcribe).not.toHaveBeenCalled();
  });
  it("discards a transcription that arrives after the conversation changes", async () => {
    let finish: ((value: { text: string }) => void) | undefined;
    const transcribe = vi.fn(
      () =>
        new Promise<{ text: string }>((resolve) => {
          finish = resolve;
        }),
    );
    const { result, rerender, onText } = setup(transcribe);
    await act(async () => {
      await result.current.toggle();
      await result.current.toggle();
    });
    await waitFor(() => expect(transcribe).toHaveBeenCalledOnce());
    rerender({ scope: "second" });
    await act(async () => {
      finish?.({ text: "ძველი ჩანაწერი" });
    });
    expect(onText).not.toHaveBeenCalled();
    expect(result.current.phase).toBe("idle");
  });
  it("reports microphone permission denial separately from browser support", async () => {
    const { result, onError } = setup();
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => {
          throw new DOMException("Denied", "NotAllowedError");
        }),
      },
    });
    await act(async () => {
      await result.current.toggle();
    });
    expect(onError).toHaveBeenCalledWith("MIC_DENIED", "manual");
    expect(result.current.phase).toBe("idle");
  });
});
