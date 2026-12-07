import { useEffect, useRef, useState } from "react";
import { Copy, Mic, RotateCcw, Send, Sparkles, ThumbsDown, ThumbsUp, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { RobotMessage } from "@/components/robot/robot-studio";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/components/language-provider";
import { sendWorkspaceMessage, submitMessageFeedback } from "@/lib/chat.functions";
import type { SourceReference } from "@/lib/ai-service";
import { fill, formatSeconds, speechLocales } from "@/lib/i18n";
import { cn } from "@/lib/utils";

type Assistant = { id: string; name: string; welcome_message: string; default_language: string };

export function PlaygroundChat({
  assistants,
  initialAssistantId,
}: {
  assistants: Assistant[];
  initialAssistantId?: string;
}) {
  const { t, language } = useLanguage();
  const [assistantId, setAssistantId] = useState(initialAssistantId ?? assistants[0]?.id ?? "");
  const [sessionId, setSessionId] = useState("");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<RobotMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [debugSources, setDebugSources] = useState<SourceReference[]>([]);
  const [feedback, setFeedback] = useState<Record<string, 1 | -1>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const assistant = assistants.find((item) => item.id === assistantId) ?? assistants[0];

  useEffect(() => {
    setSessionId(crypto.randomUUID());
  }, []);
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  function reset() {
    setSessionId(crypto.randomUUID());
    setMessages([]);
    setDebugSources([]);
    setInput("");
  }

  async function send() {
    const question = input.trim();
    if (!question || !assistant || loading) return;
    const activeSession = sessionId || crypto.randomUUID();
    setSessionId(activeSession);
    setInput("");
    setLoading(true);
    setMessages((current) => [
      ...current,
      { id: crypto.randomUUID(), role: "user", content: question },
    ]);
    try {
      const result = await sendWorkspaceMessage({
        data: {
          assistantId: assistant.id,
          message: question,
          sessionId: activeSession,
          channel: "playground",
        },
      });
      setMessages((current) => [
        ...current,
        {
          id: result.id,
          role: "assistant",
          content: result.content,
          sources: result.sources,
          responseTimeMs: result.responseTimeMs,
          tokens: result.tokens,
        },
      ]);
      setDebugSources(result.sources);
    } catch {
      toast.error(t("demo.failed"));
      setInput(question);
    } finally {
      setLoading(false);
    }
  }

  function startListening() {
    const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Recognition) {
      toast.info(t("demo.noSpeech"));
      return;
    }
    const recognition = new Recognition();
    recognition.lang = speechLocales[language];
    recognition.interimResults = false;
    recognition.onresult = (event) => setInput(event.results[0]?.[0]?.transcript ?? "");
    recognition.onerror = () => toast.info(t("demo.noSpeech"));
    recognition.start();
  }

  function speak(text: string) {
    if (!("speechSynthesis" in window)) return;
    const utterance = new SpeechSynthesisUtterance(text.replace(/\[\d+\]/g, ""));
    utterance.lang = speechLocales[language];
    const voice = speechSynthesis
      .getVoices()
      .find((item) => item.lang.toLowerCase().startsWith(language));
    if (language === "ka" && !voice) {
      toast.info(t("demo.noGeorgianSpeech"));
      return;
    }
    if (voice) utterance.voice = voice;
    speechSynthesis.speak(utterance);
  }

  if (!assistant) return null;
  return (
    <div className="grid overflow-hidden rounded-2xl border border-border bg-card xl:grid-cols-[1fr_320px]">
      <section className="flex min-h-[650px] flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-panel px-4 py-3">
          <select
            value={assistant.id}
            onChange={(event) => {
              setAssistantId(event.target.value);
              reset();
            }}
            className="h-9 max-w-64 rounded-lg border border-border bg-background px-3 text-xs"
            aria-label={t("playground.select")}
          >
            {assistants.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <Button variant="ghost" size="sm" onClick={reset}>
            <RotateCcw />
            {t("playground.clear")}
          </Button>
        </div>
        <div ref={scrollRef} className="max-h-[500px] flex-1 space-y-6 overflow-y-auto p-5 sm:p-7">
          <div className="flex gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
              <Sparkles className="size-4" />
            </span>
            <div className="rounded-2xl rounded-tl-md border border-border bg-panel px-4 py-3 text-sm leading-6">
              {assistant.welcome_message || fill(t("robot.welcome"), { name: assistant.name })}
            </div>
          </div>
          {messages.map((message) => (
            <div
              key={message.id}
              className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}
            >
              <div className={cn("max-w-[88%]", message.role === "user" && "text-right")}>
                <div
                  className={cn(
                    "inline-block rounded-2xl px-4 py-3 text-left text-sm leading-6",
                    message.role === "user"
                      ? "rounded-br-md bg-primary text-primary-foreground"
                      : "rounded-bl-md border border-border bg-panel",
                  )}
                >
                  <p className="whitespace-pre-wrap">{message.content.replaceAll("**", "")}</p>
                </div>
                {message.role === "assistant" && (
                  <div className="mt-2 flex flex-wrap items-center gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      onClick={() => {
                        void navigator.clipboard.writeText(message.content);
                        toast.success(t("common.copied"));
                      }}
                      title={t("common.copy")}
                    >
                      <Copy className="size-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      onClick={() => speak(message.content)}
                      title={t("demo.speak")}
                    >
                      <Volume2 className="size-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn("size-7", feedback[message.id] === 1 && "text-success")}
                      onClick={() => {
                        setFeedback((current) => ({ ...current, [message.id]: 1 }));
                        void submitMessageFeedback({
                          data: { messageId: message.id, rating: 1 },
                        }).then(() => toast.success(t("playground.feedbackSaved")));
                      }}
                      title={t("playground.good")}
                    >
                      <ThumbsUp className="size-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn("size-7", feedback[message.id] === -1 && "text-destructive")}
                      onClick={() => {
                        setFeedback((current) => ({ ...current, [message.id]: -1 }));
                        void submitMessageFeedback({
                          data: { messageId: message.id, rating: -1 },
                        }).then(() => toast.success(t("playground.feedbackSaved")));
                      }}
                      title={t("playground.bad")}
                    >
                      <ThumbsDown className="size-3" />
                    </Button>
                    <span className="ml-2 text-[9px] text-muted-foreground">
                      {message.responseTimeMs
                        ? `${formatSeconds(language, message.responseTimeMs)} · ${message.tokens} ${t("playground.tokens")}`
                        : ""}
                    </span>
                  </div>
                )}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Sparkles className="size-4 text-primary status-pulse" />
              {t("demo.thinking")}
            </div>
          )}
        </div>
        <div className="border-t border-border p-4">
          <div className="flex items-end gap-2">
            <Textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send();
                }
              }}
              placeholder={t("playground.placeholder")}
              className="min-h-12 resize-none bg-background"
              maxLength={2000}
            />
            <Button
              variant="outline"
              size="icon"
              className="size-11"
              onClick={startListening}
              title={t("demo.mic")}
            >
              <Mic />
            </Button>
            <Button
              size="icon"
              className="size-11"
              onClick={() => void send()}
              disabled={!input.trim() || loading}
              title={t("demo.send")}
            >
              <Send />
            </Button>
          </div>
        </div>
      </section>
      <aside className="border-t border-border bg-panel/60 p-5 xl:border-l xl:border-t-0">
        <p className="text-xs font-semibold text-primary">{t("playground.debug")}</p>
        <div className="mt-5 space-y-3">
          {debugSources.length ? (
            debugSources.map((source, index) => (
              <div key={source.id} className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-[11px] font-semibold">
                    [{index + 1}] {source.name}
                  </p>
                  <span className="font-mono text-[9px] text-success">
                    {Math.round(source.similarity * 100)}%
                  </span>
                </div>
                <p className="mt-3 line-clamp-6 text-[10px] leading-5 text-muted-foreground">
                  {source.content}
                </p>
              </div>
            ))
          ) : (
            <div className="rounded-xl border border-dashed border-border p-5 text-center text-[11px] leading-5 text-muted-foreground">
              {t("playground.debugEmpty")}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
