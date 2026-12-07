import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LanguageProvider } from "@/components/language-provider";
import {
  RobotStudio,
  type RobotSendInput,
  type RobotSendResult,
} from "@/components/robot/robot-studio";

vi.mock("@tanstack/react-start", () => ({ useServerFn: () => vi.fn() }));
vi.mock("@/lib/speech.functions", () => ({
  speakWorkspaceReply: {},
  transcribeWorkspaceAudio: {},
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("robot conversation", () => {
  it("replays a saved reply while hands-free listening, pausing the microphone and resuming after playback", async () => {
    Element.prototype.scrollTo = () => {};
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue();
    const stop = vi.fn();
    const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop }] }));
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
    class Recorder {
      static isTypeSupported() {
        return true;
      }
      state = "inactive";
      start() {
        this.state = "recording";
      }
      stop() {
        this.state = "inactive";
      }
    }
    class Context {
      state = "running";
      createAnalyser() {
        return {
          fftSize: 1024,
          getFloatTimeDomainData: (samples: Float32Array) => samples.fill(0),
        };
      }
      createMediaStreamSource() {
        return { connect: vi.fn() };
      }
      async close() {}
    }
    vi.stubGlobal("MediaRecorder", Recorder);
    vi.stubGlobal("AudioContext", Context);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ audio: "data:audio/mpeg;base64,AA==" }))),
    );
    render(
      <LanguageProvider>
        <RobotStudio
          demo
          onSend={async () => ({
            id: "saved-reply",
            content: "საუზმე მთავრდება 11:00-ზე.",
            sources: [],
            responseTimeMs: 100,
            tokens: 1,
          })}
        />
      </LanguageProvider>,
    );
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "როდის მთავრდება საუზმე?" } });
    fireEvent.click(screen.getByRole("button", { name: "გაგზავნა" }));
    await screen.findByText("საუზმე მთავრდება 11:00-ზე.");
    fireEvent.click(screen.getByRole("button", { name: "ხმოვანი საუბრის დაწყება" }));
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(1));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "პასუხის მოსმენა" }));
    });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
    expect(getUserMedia).toHaveBeenCalledTimes(1);
    const audio = play.mock.instances[0];
    if (!(audio instanceof HTMLMediaElement))
      throw new Error("Playback did not create an audio element");
    await act(async () => {
      audio.dispatchEvent(new Event("ended"));
    });
    await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2));
  });

  it("drops a reply that arrives after the conversation was reset, without showing or speaking it", async () => {
    Element.prototype.scrollTo = () => {};
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue();
    const speech = vi.fn(
      async () => new Response(JSON.stringify({ audio: "data:audio/mpeg;base64,AA==" })),
    );
    vi.stubGlobal("fetch", speech);
    const pending: { input: RobotSendInput; resolve: (result: RobotSendResult) => void }[] = [];
    const onSend = (input: RobotSendInput) =>
      new Promise<RobotSendResult>((resolve) => {
        pending.push({ input, resolve });
      });
    render(
      <LanguageProvider>
        <RobotStudio demo onSend={onSend} />
      </LanguageProvider>,
    );

    const ask = (question: string) => {
      fireEvent.change(screen.getByRole("textbox"), { target: { value: question } });
      fireEvent.click(screen.getByRole("button", { name: "გაგზავნა" }));
    };
    const reply = (content: string) => ({
      id: content,
      content,
      sources: [],
      responseTimeMs: 100,
      tokens: 1,
    });

    ask("როდის მთავრდება საუზმე?");
    fireEvent.click(screen.getByRole("button", { name: "ახალი საუბარი" }));
    await act(async () => {
      pending[0]?.resolve(reply("ძველი პასუხი"));
    });

    expect(screen.queryByText("ძველი პასუხი")).not.toBeInTheDocument();
    expect(speech).not.toHaveBeenCalled();

    // The new conversation still works and uses its own session.
    ask("რა ღირს ტრანსფერი?");
    await act(async () => {
      pending[1]?.resolve(reply("ახალი პასუხი"));
    });

    expect(screen.getByText("ახალი პასუხი")).toBeInTheDocument();
    expect(screen.queryByText("ძველი პასუხი")).not.toBeInTheDocument();
    expect(pending[1]?.input.sessionId).not.toBe(pending[0]?.input.sessionId);
    expect(speech).not.toHaveBeenCalled();
  });

  it("does not bring back a saved conversation that was still loading when a new one was started", async () => {
    Element.prototype.scrollTo = () => {};
    window.sessionStorage.setItem(
      "axiom.robot-session.assistant-1",
      "11111111-1111-4111-8111-111111111111",
    );
    let finish: (messages: { id: string; role: "user"; content: string }[]) => void = () => {};
    const onLoadTranscript = vi.fn(
      () =>
        new Promise<{ id: string; role: "user"; content: string }[]>((resolve) => {
          finish = resolve;
        }),
    );
    render(
      <LanguageProvider>
        <RobotStudio
          assistants={[{ id: "assistant-1", name: "Nino", welcome_message: "" }]}
          defaultAssistantId="assistant-1"
          persistSession
          onSend={async () => ({ id: "r", content: "", sources: [], responseTimeMs: 1, tokens: 1 })}
          onLoadTranscript={onLoadTranscript}
        />
      </LanguageProvider>,
    );
    await waitFor(() => expect(onLoadTranscript).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "ახალი საუბარი" }));
    await act(async () => {
      finish([{ id: "old", role: "user", content: "ძველი მიმოწერა" }]);
    });
    expect(screen.queryByText("ძველი მიმოწერა")).not.toBeInTheDocument();
    window.sessionStorage.clear();
  });

  it("keeps typed replies silent until the visitor explicitly asks to listen", async () => {
    Element.prototype.scrollTo = () => {};
    const play = vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockReturnValue();
    const speech = vi.fn(
      async () => new Response(JSON.stringify({ audio: "data:audio/mpeg;base64,AA==" })),
    );
    vi.stubGlobal("fetch", speech);
    render(
      <LanguageProvider>
        <RobotStudio
          demo
          onSend={async () => ({
            id: "reply",
            content: "პასუხი",
            sources: [],
            responseTimeMs: 100,
            tokens: 1,
          })}
        />
      </LanguageProvider>,
    );
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "კითხვა" } });
    fireEvent.click(screen.getByRole("button", { name: "გაგზავნა" }));
    await screen.findByText("პასუხი");
    expect(speech).not.toHaveBeenCalled();
    expect(play).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "პასუხის მოსმენა" }));
    });
    expect(speech).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
  });
});
