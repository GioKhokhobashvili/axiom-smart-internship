import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import {
  Bot,
  ChevronDown,
  Copy,
  Pencil,
  Expand,
  Languages,
  Mic,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Volume2,
} from "lucide-react";
import { toast } from "sonner";
import { RobotFace, type RobotState } from "@/components/robot/robot-face";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/components/language-provider";
import type { SourceReference } from "@/lib/ai-service";
import { splitCitations } from "@/lib/citations";
import { fill, formatSeconds, languageNames, type TranslationKey } from "@/lib/i18n";
import { speakWorkspaceReply, transcribeWorkspaceAudio } from "@/lib/speech.functions";
import { useVoiceInput } from "@/components/robot/use-voice-input";
import { cn } from "@/lib/utils";

export type RobotMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceReference[];
  responseTimeMs?: number;
  tokens?: number;
};

export type RobotSendInput = { message: string; sessionId: string; assistantId?: string };
export type RobotSendResult = {
  id: string;
  content: string;
  sources: SourceReference[];
  responseTimeMs: number;
  tokens: number;
};

type AssistantOption = { id: string; name: string; welcome_message?: string };

type RobotStudioProps = {
  demo?: boolean;
  publicChat?: { token: string };
  assistants?: AssistantOption[];
  defaultAssistantId?: string;
  onSend: (input: RobotSendInput) => Promise<RobotSendResult>;
  onFeedback?: (messageId: string, rating: 1 | -1) => Promise<void>;
  /** Keeps one conversation per assistant for this browser tab, so it survives leaving and returning. */
  persistSession?: boolean;
  /** Loads the saved turns of a kept conversation. */
  onLoadTranscript?: (input: { assistantId: string; sessionId: string }) => Promise<RobotMessage[]>;
  /** Lets a manager jump from a cited passage to editing its source. */
  onEditSource?: (sourceId: string) => void;
};

const passageId = (messageId: string, index: number) => `passage-${messageId}-${index}`;
const sessionStorageKey = (assistantId: string) => `axiom.robot-session.${assistantId}`;
const conversationKey = (assistantId: string | undefined, sessionId: string) =>
  `${assistantId ?? ""}:${sessionId}`;

type SpeechOutcome = "ended" | "stopped" | "blocked" | "limited" | "failed" | "skipped";
type VoiceNotice = { key: TranslationKey; replay?: { messageId: string; session: string } };

function voiceErrorKey(code: string): TranslationKey {
  switch (code) {
    case "MIC_DENIED":
      return "demo.micDenied";
    case "MIC_MISSING":
      return "demo.micMissing";
    case "MIC_UNSUPPORTED":
      return "demo.micUnsupported";
    case "MIC_FAILED":
      return "demo.micFailed";
    case "NO_SIGNAL":
      return "voice.noSignal";
    case "INVALID_AUDIO":
      return "demo.recordingLimit";
    case "DEMO_RATE_LIMIT":
      return "demo.voiceRateLimited";
    case "TRANSCRIPTION_UNAVAILABLE":
      return "voice.unavailable";
    default:
      return "demo.transcriptionFailed";
  }
}

const BAR_SHAPE = [0.5, 0.75, 0.9, 1, 0.9, 0.75, 0.5];

/** While listening, the bars follow the real microphone level; while the robot speaks, they animate. */
function LevelBars({
  listening,
  speaking,
  read,
  label,
  compact = false,
}: {
  listening: boolean;
  speaking: boolean;
  read: () => number;
  label?: string;
  compact?: boolean;
}) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (!listening) {
      setLevel(0);
      return;
    }
    const timer = setInterval(() => setLevel(read()), 80);
    return () => clearInterval(timer);
  }, [listening, read]);
  const meter =
    listening && label
      ? {
          role: "meter",
          "aria-label": label,
          "aria-valuemin": 0,
          "aria-valuemax": 100,
          "aria-valuenow": Math.round(level * 100),
        }
      : { "aria-hidden": true };
  return (
    <div
      className={cn("flex h-5 items-center justify-center", compact ? "gap-0.5" : "mt-3 gap-1")}
      {...meter}
    >
      {BAR_SHAPE.map((shape, bar) => (
        <span
          key={bar}
          className={cn(
            "w-0.5 rounded-full transition-all",
            compact ? "bg-current" : "bg-primary/60",
            speaking && !listening ? "sound-bar h-5" : "h-1",
          )}
          style={
            listening
              ? { height: `${4 + shape * level * 16}px` }
              : { animationDelay: `${bar * 75}ms` }
          }
        />
      ))}
    </div>
  );
}

export function RobotStudio({
  demo = false,
  publicChat,
  assistants = [],
  defaultAssistantId,
  onSend,
  onFeedback,
  persistSession = false,
  onLoadTranscript,
  onEditSource,
}: RobotStudioProps) {
  const { language, t } = useLanguage();
  const [assistantId, setAssistantId] = useState(defaultAssistantId ?? assistants[0]?.id);
  const [sessionId, setSessionId] = useState("");
  // The conversation on screen right now. A reply or its audio is used only if it was asked in this one.
  const activeConversation = useRef("");
  const [input, setInput] = useState("");
  const [state, setState] = useState<RobotState>("idle");
  const [messages, setMessages] = useState<RobotMessage[]>([]);
  const [restoring, setRestoring] = useState(false);
  const loadTranscriptRef = useRef(onLoadTranscript);
  loadTranscriptRef.current = onLoadTranscript;
  const [voiceLoading, setVoiceLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speechEpoch = useRef(0);
  const audioCache = useRef(new Map<string, Promise<string>>());
  const workspaceSpeech = useServerFn(speakWorkspaceReply);
  const workspaceTranscribe = useServerFn(transcribeWorkspaceAudio);
  const [sourcesOpen, setSourcesOpen] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<{ messageId: string; index: number } | null>(
    null,
  );
  const [feedback, setFeedback] = useState<Record<string, 1 | -1>>({});
  // Shown after a recording becomes text, until the visitor sends or clears it.
  const [reviewHint, setReviewHint] = useState(false);
  // Hands-free voice conversation: on only after an explicit click. The token outlives nothing: ending bumps it, so late results are dropped.
  const [handsFree, setHandsFree] = useState(false);
  const handsFreeRef = useRef(false);
  const voiceSession = useRef(0);
  const emptyTurns = useRef(0);
  const [voiceNotice, setVoiceNotice] = useState<VoiceNotice | null>(null);
  const speechDone = useRef<(() => void) | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const voice = useVoiceInput({
    language,
    scope: `${assistantId ?? "demo"}:${sessionId}`,
    transcribe: async (data) => {
      if (!demo && !publicChat) {
        const result = await workspaceTranscribe({ data });
        if (result.error) throw new Error(result.error);
        return { text: result.text };
      }
      const response = await fetch(
        publicChat ? "/api/public/customer-chat" : "/api/public/demo-chat",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...data,
            action: "transcribe",
            sessionId,
            ...(publicChat ? { token: publicChat.token } : {}),
          }),
        },
      );
      const result: unknown = await response.json();
      if (response.status === 429) throw new Error("DEMO_RATE_LIMIT");
      if (!response.ok)
        throw new Error(
          result &&
            typeof result === "object" &&
            "error" in result &&
            result.error === "TRANSCRIPTION_UNAVAILABLE"
            ? "TRANSCRIPTION_UNAVAILABLE"
            : "TRANSCRIPTION_FAILED",
        );
      if (
        !result ||
        typeof result !== "object" ||
        !("text" in result) ||
        typeof result.text !== "string"
      )
        throw new Error("TRANSCRIPTION_FAILED");
      return { text: result.text };
    },
    onText: (text, mode) => {
      if (mode === "auto") {
        emptyTurns.current = 0;
        if (handsFreeRef.current) void sendQuestion(text, voiceSession.current);
        return;
      }
      setInput((current) => `${current.trim()}${current.trim() ? " " : ""}${text}`);
      setReviewHint(true);
      requestAnimationFrame(() => composerRef.current?.focus());
    },
    onError: (code, mode) => {
      if (mode !== "auto") {
        toast.error(t(voiceErrorKey(code)));
        return;
      }
      if (!handsFreeRef.current) return;
      // One unclear sound is not a reason to stop; a second in a row is.
      if (code === "NO_SPEECH" && ++emptyTurns.current < 2) {
        void voice.start("auto");
        return;
      }
      pauseVoiceConversation(voiceErrorKey(code));
    },
  });
  const listening = voice.phase === "recording";
  const voiceBusy = voice.phase !== "idle";
  const currentAssistant = assistants.find((assistant) => assistant.id === assistantId);

  const robotName = demo
    ? t("landing.robotName")
    : (currentAssistant?.name ?? t("conversations.assistant"));
  const fallbackWelcome = fill(t("robot.welcome"), {
    name: currentAssistant?.name ?? t("conversations.assistant"),
  });
  const welcome = demo ? t("demo.welcome") : currentAssistant?.welcome_message || fallbackWelcome;
  // The greeting is shown, never stored: changing language or the greeting text keeps the conversation.
  const transcript: RobotMessage[] = [
    { id: "welcome", role: "assistant", content: welcome },
    ...messages,
  ];

  useEffect(() => {
    handsFreeRef.current = false;
    voiceSession.current += 1;
    setHandsFree(false);
    setVoiceNotice(null);
    stopSpeech();
    return () => {
      handsFreeRef.current = false;
      voiceSession.current += 1;
      speechEpoch.current += 1;
      audioRef.current?.pause();
    };
  }, [assistantId, language]);

  useEffect(() => {
    transcriptRef.current?.scrollTo({
      top: transcriptRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, state]);

  // A conversation belongs to one assistant. A kept conversation is reopened from its saved turns.
  useEffect(() => {
    setMessages([]);
    setFeedback({});
    if (!persistSession || !assistantId) {
      const fresh = crypto.randomUUID();
      activeConversation.current = conversationKey(assistantId, fresh);
      setSessionId(fresh);
      return;
    }
    const stored = window.sessionStorage.getItem(sessionStorageKey(assistantId));
    const session = stored ?? crypto.randomUUID();
    if (!stored) window.sessionStorage.setItem(sessionStorageKey(assistantId), session);
    activeConversation.current = conversationKey(assistantId, session);
    setSessionId(session);
    const load = loadTranscriptRef.current;
    if (!stored || !load) return;
    let cancelled = false;
    setRestoring(true);
    load({ assistantId, sessionId: session })
      .then((saved) => {
        // "New conversation" may have replaced this session while its history was loading.
        if (!cancelled && activeConversation.current === conversationKey(assistantId, session))
          setMessages(saved);
      })
      .catch(() => {
        if (!cancelled) toast.error(t("demo.failed"));
      })
      .finally(() => {
        if (!cancelled) setRestoring(false);
      });
    return () => {
      cancelled = true;
      setRestoring(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assistantId, persistSession]);

  // Opening a citation reveals that reply's passages and brings the cited one into view.
  useEffect(() => {
    if (!activeCitation) return;
    const passage = document.getElementById(
      passageId(activeCitation.messageId, activeCitation.index),
    );
    passage?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    passage?.focus({ preventScroll: true });
  }, [activeCitation]);

  function openCitation(messageId: string, index: number) {
    setSourcesOpen(messageId);
    setActiveCitation({ messageId, index });
  }

  const stateLabel =
    state === "listening"
      ? t("demo.listening")
      : state === "thinking"
        ? t("demo.thinking")
        : state === "speaking"
          ? t("demo.speaking")
          : state === "error"
            ? t("demo.error")
            : t("demo.idle");

  const statusText =
    voice.phase === "starting"
      ? t("demo.micStarting")
      : voice.phase === "transcribing"
        ? t("demo.transcribing")
        : listening
          ? t("demo.listening")
          : handsFree && (state === "thinking" || voiceLoading)
            ? fill(t("voice.preparing"), { name: robotName })
            : handsFree && state === "speaking"
              ? fill(t("voice.answering"), { name: robotName })
              : voiceLoading
                ? t("demo.voiceLoading")
                : stateLabel;

  function stopSpeech() {
    speechEpoch.current += 1;
    audioRef.current?.pause();
    audioRef.current = null;
    speechDone.current?.();
    speechDone.current = null;
    setVoiceLoading(false);
    setState((current) => (current === "speaking" ? "idle" : current));
  }

  /** Resolves when playback is over. `quiet` leaves reporting to the caller. */
  async function speakText(
    messageId: string,
    activeSession = sessionId,
    explicit = false,
    quiet = false,
  ): Promise<SpeechOutcome> {
    if (!explicit) return "skipped";
    const conversation = conversationKey(assistantId, activeSession);
    if (activeConversation.current !== conversation) return "stopped";
    stopSpeech();
    const epoch = speechEpoch.current;
    const cacheKey = `${activeSession}:${messageId}`;
    setVoiceLoading(true);
    try {
      let pending = audioCache.current.get(cacheKey);
      if (!pending) {
        pending =
          demo || publicChat
            ? fetch(publicChat ? "/api/public/customer-chat" : "/api/public/demo-chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "speech",
                  messageId,
                  sessionId: activeSession,
                  ...(publicChat ? { token: publicChat.token } : {}),
                }),
              }).then(async (response) => {
                if (!response.ok)
                  throw new Error(response.status === 429 ? "DEMO_RATE_LIMIT" : "SPEECH_FAILED");
                const data: unknown = await response.json();
                if (
                  !data ||
                  typeof data !== "object" ||
                  !("audio" in data) ||
                  typeof data.audio !== "string"
                )
                  throw new Error("SPEECH_FAILED");
                return data.audio;
              })
            : workspaceSpeech({ data: { messageId } }).then((data) => data.audio);
        audioCache.current.set(cacheKey, pending);
        void pending.catch(() => audioCache.current.delete(cacheKey));
      }
      const source = await pending;
      if (epoch !== speechEpoch.current || activeConversation.current !== conversation)
        return "stopped";
      const audio = new Audio(source);
      audioRef.current = audio;
      const finished = new Promise<SpeechOutcome>((resolve) => {
        audio.onended = () => resolve("ended");
        audio.onerror = () => resolve("failed");
        speechDone.current = () => resolve("stopped");
      });
      try {
        await audio.play();
      } catch (error) {
        if (epoch !== speechEpoch.current) return "stopped";
        setState("idle");
        if (!quiet) toast.error(t("demo.voiceFailed"));
        return error instanceof DOMException && error.name === "NotAllowedError"
          ? "blocked"
          : "failed";
      }
      if (epoch !== speechEpoch.current) return "stopped";
      setVoiceLoading(false);
      setState("speaking");
      const outcome = await finished;
      if (epoch !== speechEpoch.current) return "stopped";
      setState("idle");
      if (outcome === "failed" && !quiet) toast.error(t("demo.voiceFailed"));
      return outcome;
    } catch (error) {
      if (epoch !== speechEpoch.current) return "stopped";
      setState("idle");
      const limited = error instanceof Error && error.message === "DEMO_RATE_LIMIT";
      if (!quiet) toast.error(limited ? t("demo.voiceRateLimited") : t("demo.voiceFailed"));
      return limited ? "limited" : "failed";
    } finally {
      if (epoch === speechEpoch.current) setVoiceLoading(false);
    }
  }

  const voiceLive = (token: number) => handsFreeRef.current && voiceSession.current === token;

  function startVoiceConversation() {
    stopSpeech();
    voice.cancel();
    setVoiceNotice(null);
    setReviewHint(false);
    emptyTurns.current = 0;
    handsFreeRef.current = true;
    voiceSession.current += 1;
    setHandsFree(true);
    void voice.start("auto");
  }

  /** Turns the microphone and audio off at once; anything still on its way is dropped by the token. */
  function endVoiceConversation() {
    handsFreeRef.current = false;
    voiceSession.current += 1;
    setHandsFree(false);
    setVoiceNotice(null);
    voice.cancel();
    stopSpeech();
  }

  /** Stops the automatic loop and says why, with a retry. */
  function pauseVoiceConversation(key: TranslationKey) {
    endVoiceConversation();
    setVoiceNotice({ key });
  }

  /** Reads the reply aloud with the microphone off, then listens again if the same voice conversation is still on. */
  async function speakThenListen(messageId: string, activeSession: string, token: number) {
    const outcome = await speakText(messageId, activeSession, true, true);
    if (!voiceLive(token)) return;
    if (outcome === "ended") void voice.start("auto");
    else if (outcome === "blocked")
      setVoiceNotice({
        key: "voice.playbackBlocked",
        replay: { messageId, session: activeSession },
      });
    else if (outcome === "limited") pauseVoiceConversation("demo.voiceRateLimited");
    else if (outcome === "failed") pauseVoiceConversation("demo.voiceFailed");
  }

  /** `voiceToken` marks a question spoken in hands-free mode: it is sent without a click and answered aloud. */
  async function sendQuestion(rawQuestion: string, voiceToken?: number) {
    const question = rawQuestion.trim();
    const spoken = voiceToken !== undefined;
    if (spoken && question.length > (demo ? 500 : 2000)) {
      pauseVoiceConversation("demo.recordingLimit");
      return;
    }
    if (
      question.length > (demo ? 500 : 2000) ||
      !question ||
      restoring ||
      state === "thinking" ||
      (!spoken && voiceBusy)
    )
      return;
    stopSpeech();
    const activeSession = sessionId || crypto.randomUUID();
    const conversation = conversationKey(assistantId, activeSession);
    if (!sessionId) {
      activeConversation.current = conversation;
      setSessionId(activeSession);
    }
    setInput("");
    setReviewHint(false);
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: "user", content: question },
    ]);
    setState("thinking");
    try {
      const result = await onSend({
        message: question,
        sessionId: activeSession,
        ...(assistantId ? { assistantId } : {}),
      });
      // The visitor reset the conversation or switched assistant while waiting: this reply belongs to neither.
      if (activeConversation.current !== conversation) return;
      const assistantMessage: RobotMessage = {
        id: result.id,
        role: "assistant",
        content: result.content,
        sources: result.sources,
        responseTimeMs: result.responseTimeMs,
        tokens: result.tokens,
      };
      setMessages((current) => [...current, assistantMessage]);
      setState("idle");
      // A spoken question whose voice conversation has ended is shown, never read aloud.
      if (spoken && voiceLive(voiceToken))
        void speakThenListen(result.id, activeSession, voiceToken);
    } catch (error) {
      if (activeConversation.current !== conversation) return;
      const key =
        error instanceof Error && error.message === "DEMO_RATE_LIMIT"
          ? "demo.rateLimited"
          : "demo.failed";
      setState("error");
      setInput(question);
      if (spoken && voiceLive(voiceToken)) pauseVoiceConversation(key);
      else toast.error(t(key));
    }
  }

  function resetConversation() {
    endVoiceConversation();
    audioCache.current.clear();
    setMessages([]);
    const session = crypto.randomUUID();
    if (persistSession && assistantId)
      window.sessionStorage.setItem(sessionStorageKey(assistantId), session);
    activeConversation.current = conversationKey(assistantId, session);
    setSessionId(session);
    setInput("");
    setReviewHint(false);
    setState("idle");
    setFeedback({});
    setRestoring(false);
  }

  async function copyMessage(content: string) {
    await navigator.clipboard.writeText(content);
    toast.success(t("common.copied"));
  }

  async function toggleFullscreen() {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await containerRef.current?.requestFullscreen();
  }

  return (
    <div
      ref={containerRef}
      className={cn(
        "overflow-hidden rounded-2xl border border-border bg-background shadow-2xl shadow-primary/5",
        publicChat && "customer-studio",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-panel px-4 py-3 sm:px-5">
        <div className="flex items-center gap-3">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-50" />
            <span className="relative inline-flex size-2 rounded-full bg-success" />
          </span>
          <div>
            <p className="text-xs font-semibold tracking-wide text-foreground">
              {demo ? t("landing.robotName") : (currentAssistant?.name ?? t("robot.title"))}
            </p>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              {demo ? t("demo.virtual") : t("robot.device")}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          {assistants.length > 1 && (
            <select
              value={assistantId}
              onChange={(event) => {
                activeConversation.current = "";
                endVoiceConversation();
                setInput("");
                setReviewHint(false);
                setState("idle");
                setAssistantId(event.target.value);
              }}
              className="mr-1 h-8 max-w-40 rounded-lg border border-border bg-background px-2 text-xs text-foreground"
              aria-label={t("playground.select")}
            >
              {assistants.map((assistant) => (
                <option key={assistant.id} value={assistant.id}>
                  {assistant.name}
                </option>
              ))}
            </select>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => void toggleFullscreen()}
            aria-label={t("demo.fullscreen")}
            title={t("demo.fullscreen")}
          >
            <Expand />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={resetConversation}
            aria-label={t("demo.new")}
            title={t("demo.new")}
          >
            <RotateCcw />
          </Button>
        </div>
      </div>

      <div className="studio-layout grid min-h-[590px] lg:grid-cols-[0.9fr_1.1fr]">
        <section className="studio-robot surface-grid relative flex min-h-[380px] min-w-0 flex-col items-center justify-center overflow-hidden border-b border-border p-6 lg:border-b-0 lg:border-r">
          {demo && (
            <div className="absolute left-5 top-5 flex items-center gap-2 text-[10px] font-medium text-muted-foreground">
              <Bot className="size-3.5 text-primary" /> Grand Hotel
            </div>
          )}
          <RobotFace state={listening ? "listening" : state} compact />
          <div className="studio-status relative mt-1 text-center">
            <p
              role="status"
              className={cn(
                "text-sm font-medium transition-colors",
                state === "error" ? "text-destructive" : "text-foreground",
              )}
            >
              {statusText}
            </p>
            <LevelBars
              listening={listening}
              speaking={state === "speaking"}
              read={voice.readLevel}
              label={t("voice.level")}
            />
          </div>
          <div className="studio-voice relative mt-5 flex w-full max-w-xs flex-col items-center gap-2.5">
            {(handsFree || voiceBusy) &&
              voice.deviceLabel &&
              (voice.devices.length > 1 ? (
                <select
                  value={voice.activeDeviceId}
                  onChange={(event) => voice.selectDevice(event.target.value)}
                  aria-label={t("voice.microphone")}
                  className="h-8 w-full rounded-lg border border-border bg-background px-2 text-[11px] text-foreground"
                >
                  {!voice.activeDeviceId && <option value="">{voice.deviceLabel}</option>}
                  {voice.devices.map((device) => (
                    <option key={device.id} value={device.id}>
                      {device.label}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="flex max-w-full items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Mic className="size-3 shrink-0" />
                  <span className="truncate">{voice.deviceLabel}</span>
                </p>
              ))}
            {voiceNotice && (
              <div
                role="alert"
                className="w-full rounded-lg border border-warning/30 bg-warning/5 px-3 py-2 text-center text-[11px] leading-5 text-foreground"
              >
                <p>{t(voiceNotice.key)}</p>
                {voiceNotice.replay && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2 h-7 text-[11px]"
                    onClick={() => {
                      const { replay } = voiceNotice;
                      if (!replay) return;
                      setVoiceNotice(null);
                      void speakThenListen(replay.messageId, replay.session, voiceSession.current);
                    }}
                  >
                    <Volume2 />
                    {t("demo.speak")}
                  </Button>
                )}
              </div>
            )}
            {handsFree ? (
              <Button variant="outline" className="w-full" onClick={endVoiceConversation}>
                <Square />
                {t("voice.end")}
              </Button>
            ) : (
              <Button
                className="w-full"
                disabled={restoring || !sessionId || state === "thinking" || voiceBusy}
                onClick={startVoiceConversation}
              >
                {voiceNotice ? <RotateCcw /> : <Mic />}
                {voiceNotice ? t("common.retry") : t("voice.start")}
              </Button>
            )}
            {!handsFree && !voiceNotice && (
              <p className="text-center text-[11px] leading-5 text-muted-foreground">
                {fill(t("voice.intro"), { name: robotName })}
              </p>
            )}
          </div>
        </section>

        <section className="studio-chat flex min-h-[480px] min-w-0 flex-col bg-panel/50">
          <div className="flex items-center justify-between border-b border-border px-5 py-3">
            <p className="text-xs font-medium text-muted-foreground">{t("demo.transcript")}</p>
            <span className="rounded-md bg-secondary px-2 py-1 text-[10px] text-secondary-foreground">
              {transcript.length}
            </span>
          </div>
          <div
            ref={transcriptRef}
            className="studio-transcript max-h-[390px] flex-1 space-y-5 overflow-y-auto p-5"
          >
            {restoring && (
              <p role="status" className="text-xs text-muted-foreground">
                {t("robot.restoring")}
              </p>
            )}
            {transcript.map((message) => (
              <div
                key={message.id}
                data-role={message.role}
                className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}
              >
                <div className={cn("max-w-[92%]", message.role === "user" && "text-right")}>
                  <div
                    className={cn(
                      "inline-block rounded-2xl px-4 py-3 text-left text-sm leading-6",
                      message.role === "user"
                        ? "rounded-br-md bg-primary text-primary-foreground"
                        : "rounded-bl-md border border-border bg-card text-card-foreground",
                    )}
                  >
                    <p className="whitespace-pre-wrap">
                      {message.role === "user"
                        ? message.content
                        : splitCitations(
                            message.content.replaceAll("**", ""),
                            message.sources?.length ?? 0,
                          ).map((segment, position) => {
                            if (segment.type === "text") return segment.text;
                            const cited =
                              activeCitation?.messageId === message.id &&
                              activeCitation.index === segment.index &&
                              sourcesOpen === message.id;
                            return (
                              <button
                                key={position}
                                type="button"
                                data-citation={segment.index + 1}
                                aria-controls={passageId(message.id, segment.index)}
                                aria-expanded={cited}
                                aria-label={fill(t("robot.openCitation"), { n: segment.index + 1 })}
                                title={fill(t("robot.openCitation"), { n: segment.index + 1 })}
                                onClick={() => openCitation(message.id, segment.index)}
                                className={cn(
                                  "mx-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-md border px-1 align-baseline font-mono text-[10px] font-semibold leading-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                                  cited
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20",
                                )}
                              >
                                {segment.index + 1}
                              </button>
                            );
                          })}
                    </p>
                  </div>
                  {message.role === "assistant" && message.id !== "welcome" && (
                    <div className="mt-2 flex flex-wrap items-center gap-1 text-muted-foreground">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        onClick={() => void copyMessage(message.content)}
                        aria-label={t("common.copy")}
                        title={t("common.copy")}
                      >
                        <Copy className="size-3" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 gap-1.5 border-primary/30 bg-primary/10 px-2 text-[11px] text-primary hover:bg-primary/20 hover:text-primary"
                        disabled={voiceLoading || state === "thinking"}
                        onClick={() => {
                          if (state === "speaking") {
                            stopSpeech();
                            if (handsFree) void voice.start("auto");
                            return;
                          }
                          voice.cancel();
                          setVoiceNotice(null);
                          if (handsFree)
                            void speakThenListen(message.id, sessionId, voiceSession.current);
                          else void speakText(message.id, sessionId, true);
                        }}
                        aria-label={state === "speaking" ? t("demo.stopSpeaking") : t("demo.speak")}
                        title={state === "speaking" ? t("demo.stopSpeaking") : t("demo.speak")}
                      >
                        {state === "speaking" ? (
                          <Square className="size-3" />
                        ) : (
                          <Volume2 className="size-3" />
                        )}
                        {state === "speaking" ? t("demo.stopSpeaking") : t("demo.speak")}
                      </Button>
                      {onFeedback && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon"
                            className={cn("size-7", feedback[message.id] === 1 && "text-success")}
                            onClick={() => {
                              setFeedback((current) => ({ ...current, [message.id]: 1 }));
                              void onFeedback(message.id, 1).then(() =>
                                toast.success(t("playground.feedbackSaved")),
                              );
                            }}
                            aria-label={t("playground.good")}
                            title={t("playground.good")}
                          >
                            <ThumbsUp className="size-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className={cn(
                              "size-7",
                              feedback[message.id] === -1 && "text-destructive",
                            )}
                            onClick={() => {
                              setFeedback((current) => ({ ...current, [message.id]: -1 }));
                              void onFeedback(message.id, -1).then(() =>
                                toast.success(t("playground.feedbackSaved")),
                              );
                            }}
                            aria-label={t("playground.bad")}
                            title={t("playground.bad")}
                          >
                            <ThumbsDown className="size-3" />
                          </Button>
                        </>
                      )}
                      {message.sources && message.sources.length > 0 && (
                        <button
                          type="button"
                          aria-expanded={sourcesOpen === message.id}
                          onClick={() => {
                            setActiveCitation(null);
                            setSourcesOpen((current) =>
                              current === message.id ? null : message.id,
                            );
                          }}
                          className="ml-1 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10px] text-primary transition-colors hover:bg-accent"
                        >
                          {t("common.sources")} ({message.sources.length}){" "}
                          <ChevronDown
                            className={cn(
                              "size-3 transition-transform",
                              sourcesOpen === message.id && "rotate-180",
                            )}
                          />
                        </button>
                      )}
                      {message.responseTimeMs && (
                        <span className="ml-auto text-[9px] tabular-nums">
                          {formatSeconds(language, message.responseTimeMs)} · {message.tokens}{" "}
                          {t("playground.tokens")}
                        </span>
                      )}
                    </div>
                  )}
                  {sourcesOpen === message.id && message.sources && (
                    <div className="mt-2 space-y-2 text-left">
                      {message.sources.map((source, index) => {
                        const cited =
                          activeCitation?.messageId === message.id &&
                          activeCitation.index === index;
                        return (
                          <div
                            key={source.id}
                            id={passageId(message.id, index)}
                            tabIndex={-1}
                            data-cited={cited || undefined}
                            aria-label={`${t("robot.citedPassage")} ${index + 1}: ${source.name}`}
                            className={cn(
                              "scroll-mt-4 rounded-lg border bg-background p-3 outline-hidden transition-colors",
                              cited ? "border-primary ring-3 ring-primary/20" : "border-border",
                            )}
                          >
                            <p className="text-[10px] font-semibold text-primary">
                              [{index + 1}] {source.name}
                              {cited && (
                                <span className="ml-2 font-normal text-muted-foreground">
                                  · {t("robot.citedPassage")}
                                </span>
                              )}
                            </p>
                            <p
                              data-passage
                              className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap text-[10px] leading-4 text-muted-foreground"
                            >
                              {source.content}
                            </p>
                            {onEditSource && (
                              <button
                                type="button"
                                onClick={() => onEditSource(source.sourceId)}
                                className="mt-2 inline-flex items-center gap-1 rounded-md text-[10px] font-medium text-primary hover:underline"
                              >
                                <Pencil className="size-3" />
                                {t("robot.editSource")}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {state === "thinking" && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Sparkles className="size-3.5 text-primary status-pulse" />
                {t("demo.thinking")}
              </div>
            )}
          </div>

          <div className="border-t border-border p-4">
            {demo && messages.length === 0 && (
              <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
                {(["demo.suggestion1", "demo.suggestion2", "demo.suggestion3"] as const).map(
                  (key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => void sendQuestion(t(key))}
                      className="shrink-0 rounded-full border border-border bg-background px-3 py-1.5 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                    >
                      {t(key)}
                    </button>
                  ),
                )}
              </div>
            )}
            <div className="flex items-end gap-2">
              <div className="relative min-w-0 flex-1">
                <Textarea
                  ref={composerRef}
                  readOnly={voiceBusy}
                  value={input}
                  onChange={(event) => {
                    setInput(event.target.value);
                    if (!event.target.value.trim()) setReviewHint(false);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void sendQuestion(input);
                    }
                  }}
                  placeholder={demo ? t("demo.placeholder") : t("playground.placeholder")}
                  className="min-h-11 max-h-28 resize-none bg-background py-3 pr-3 text-base sm:text-sm"
                  maxLength={demo ? 500 : 2000}
                  aria-label={demo ? t("demo.placeholder") : t("playground.placeholder")}
                />
              </div>
              <Button
                variant="outline"
                size="icon"
                className={cn(
                  "h-11 shrink-0",
                  listening
                    ? "w-auto gap-2 border-destructive/50 bg-destructive/10 px-3 text-destructive hover:bg-destructive/15 hover:text-destructive"
                    : "w-11",
                )}
                disabled={
                  handsFree ||
                  restoring ||
                  !sessionId ||
                  state === "thinking" ||
                  voice.phase === "starting" ||
                  voice.phase === "transcribing"
                }
                onClick={() => {
                  stopSpeech();
                  void voice.toggle();
                }}
                aria-label={listening ? t("demo.stopMic") : t("demo.mic")}
                title={listening ? t("demo.stopMic") : t("demo.mic")}
              >
                {listening ? (
                  <>
                    <LevelBars compact listening speaking={false} read={voice.readLevel} />
                    <Square className="fill-current" />
                  </>
                ) : (
                  <Mic />
                )}
              </Button>
              <Button
                size="icon"
                className="size-11 shrink-0"
                onClick={() => void sendQuestion(input)}
                disabled={
                  !input.trim() ||
                  input.length > (demo ? 500 : 2000) ||
                  voiceBusy ||
                  restoring ||
                  state === "thinking"
                }
                aria-label={t("demo.send")}
                title={t("demo.send")}
              >
                <Send />
              </Button>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3 text-[10px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Languages className="size-3" />
                {languageNames[language]}
              </span>
              <span role="status" className={cn(reviewHint && "font-medium text-primary")}>
                {reviewHint ? t("demo.reviewHint") : demo ? t("demo.limitNote") : ""}
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
