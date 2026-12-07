import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Database,
  FlaskConical,
  Loader2,
  Save,
  Settings2,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/components/language-provider";
import { useWorkspace } from "@/components/app/workspace-provider";
import {
  KnowledgePanel,
  useKnowledgeSources,
  type SourceEditRequest,
} from "@/components/knowledge/knowledge-panel";
import { RobotStudio, type RobotSendInput } from "@/components/robot/robot-studio";
import { createAssistant, updateAssistant } from "@/lib/assistant.functions";
import {
  getSessionTranscript,
  sendWorkspaceMessage,
  submitMessageFeedback,
} from "@/lib/chat.functions";
import { summarizeSources } from "@/lib/knowledge-status";
import {
  fill,
  languageNames,
  languages,
  normalizeLanguage,
  type Language,
  type TranslationKey,
} from "@/lib/i18n";
import { cn } from "@/lib/utils";

type ExistingAssistant = {
  id: string;
  name: string;
  description: string;
  industry: string;
  purpose: string;
  tone: string;
  default_language: string;
  supported_languages: string[];
  response_length: string;
  welcome_message: string;
  system_instructions: string;
  boundaries: string;
  avoid_topics: string;
  escalation_rules: string;
  max_tokens: number;
  memory_turns: number;
  retrieval_enabled: boolean;
  fallback_behavior: string;
  status: string;
  avatar_url: string | null;
  temperature: number;
};

const steps = [
  { key: "builder.basic", icon: Bot },
  { key: "builder.personality", icon: Sparkles },
  { key: "builder.knowledge", icon: Database },
  { key: "builder.configuration", icon: Settings2 },
  { key: "builder.publish", icon: FlaskConical },
] satisfies { key: TranslationKey; icon: typeof Bot }[];

const KNOWLEDGE_STEP = 2;

export function AssistantBuilder({
  existing,
  initialStep = 0,
}: {
  existing?: ExistingAssistant;
  initialStep?: number;
}) {
  const { t, language } = useLanguage();
  const { workspace } = useWorkspace();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(initialStep);
  const [saving, setSaving] = useState(false);
  // What the robot test runs against: the assistant as it was last saved.
  const [saved, setSaved] = useState(
    existing
      ? { name: existing.name, welcome_message: existing.welcome_message, status: existing.status }
      : null,
  );
  const [testing, setTesting] = useState(false);
  const [robotOpened, setRobotOpened] = useState(false);
  const [editRequest, setEditRequest] = useState<SourceEditRequest | null>(null);
  const { data: sources } = useKnowledgeSources(workspace.id, existing?.id ?? "");
  const knowledge = summarizeSources(sources ?? []);
  const [form, setForm] = useState({
    name: existing?.name ?? "",
    description: existing?.description ?? "",
    industry: existing?.industry ?? workspace.industry,
    purpose: existing?.purpose ?? "",
    tone: existing?.tone ?? "professional",
    defaultLanguage: existing?.default_language ?? language,
    supportedLanguages: existing?.supported_languages ?? [...languages],
    responseLength: existing?.response_length ?? "balanced",
    welcomeMessage: existing?.welcome_message ?? "",
    systemInstructions: existing?.system_instructions ?? "",
    boundaries: existing?.boundaries ?? "",
    avoidTopics: existing?.avoid_topics ?? "",
    escalationRules: existing?.escalation_rules ?? "",
    maxTokens: existing?.max_tokens ?? 700,
    memoryTurns: existing?.memory_turns ?? 6,
    retrievalEnabled: existing?.retrieval_enabled ?? true,
    fallbackBehavior: existing?.fallback_behavior ?? t("builder.defaultFallback"),
    avatarUrl: existing?.avatar_url ?? "",
    temperature: existing?.temperature ?? 0.3,
  });

  const [savedForm, setSavedForm] = useState(() => JSON.stringify(form));
  const dirty = JSON.stringify(form) !== savedForm;

  function update<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function nextStep() {
    if (step === 0 && form.name.trim().length < 2) {
      toast.error(t("builder.nameRequired"));
      return;
    }
    setStep((current) => Math.min(4, current + 1));
  }

  function payload(status: "draft" | "active" | "inactive") {
    return {
      workspaceId: workspace.id,
      name: form.name,
      description: form.description,
      industry: form.industry as
        "hotel" | "restaurant" | "retail" | "healthcare" | "education" | "office" | "other",
      purpose: form.purpose,
      tone: form.tone as "friendly" | "professional" | "formal" | "casual",
      defaultLanguage: normalizeLanguage(form.defaultLanguage),
      supportedLanguages: form.supportedLanguages.filter((item): item is Language =>
        languages.some((value) => value === item),
      ),
      responseLength: form.responseLength as "concise" | "balanced" | "detailed",
      welcomeMessage: form.welcomeMessage,
      systemInstructions: form.systemInstructions,
      boundaries: form.boundaries,
      avoidTopics: form.avoidTopics,
      escalationRules: form.escalationRules,
      maxTokens: Number(form.maxTokens),
      memoryTurns: Number(form.memoryTurns),
      retrievalEnabled: form.retrievalEnabled,
      fallbackBehavior: form.fallbackBehavior,
      status,
      avatarUrl: form.avatarUrl || "",
      temperature: Number(form.temperature),
    };
  }

  async function save(status: "draft" | "active" | "inactive") {
    if (form.name.trim().length < 2) {
      setStep(0);
      toast.error(t("builder.nameRequired"));
      return;
    }
    setSaving(true);
    try {
      const assistant = existing
        ? await updateAssistant({ data: { ...payload(status), assistantId: existing.id } })
        : await createAssistant({ data: payload(status) });
      await queryClient.invalidateQueries({ queryKey: ["assistants", workspace.id] });
      toast.success(
        t(
          status === "active"
            ? "builder.activated"
            : existing
              ? "builder.saved"
              : "builder.created",
        ),
      );
      if (existing) await navigate({ to: "/assistants" });
      else await navigate({ to: "/knowledge", search: { assistant: assistant.id } });
    } catch {
      toast.error(t("error.generic"));
    } finally {
      setSaving(false);
    }
  }

  /** Saves a new assistant as a draft and reopens it on the Knowledge step, where sources can be attached to it. */
  async function saveDraftForKnowledge() {
    if (form.name.trim().length < 2) {
      setStep(0);
      toast.error(t("builder.nameRequired"));
      return;
    }
    setSaving(true);
    try {
      const assistant = await createAssistant({ data: payload("draft") });
      await queryClient.invalidateQueries({ queryKey: ["assistants", workspace.id] });
      toast.success(t("builder.draftSaved"));
      await navigate({
        to: "/assistants/$assistantId/edit",
        params: { assistantId: assistant.id },
        search: { step: "knowledge" },
      });
    } catch {
      toast.error(t("error.generic"));
    } finally {
      setSaving(false);
    }
  }

  /** Opens the robot on this assistant. A draft is saved first so the test reflects what is on screen. */
  async function openRobotTest() {
    if (!existing || !saved) return;
    if (dirty && saved.status === "draft" && form.name.trim().length >= 2) {
      setSaving(true);
      try {
        const assistant = await updateAssistant({
          data: { ...payload("draft"), assistantId: existing.id },
        });
        setSaved({
          name: assistant.name,
          welcome_message: assistant.welcome_message,
          status: assistant.status,
        });
        setSavedForm(JSON.stringify(form));
        await queryClient.invalidateQueries({ queryKey: ["assistants", workspace.id] });
      } catch {
        toast.error(t("error.generic"));
        return;
      } finally {
        setSaving(false);
      }
    }
    setRobotOpened(true);
    setTesting(true);
  }

  async function sendToRobot(input: RobotSendInput) {
    if (!input.assistantId) throw new Error("Assistant required");
    return sendWorkspaceMessage({
      data: {
        assistantId: input.assistantId,
        message: input.message,
        sessionId: input.sessionId,
        channel: "robot",
      },
    });
  }

  function editCitedSource(sourceId: string) {
    setTesting(false);
    setEditRequest((current) => ({ sourceId, nonce: (current?.nonce ?? 0) + 1 }));
  }

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 grid grid-cols-5 gap-2 lg:mb-8">
        {steps.map((item, index) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setStep(index)}
            className={cn(
              "flex min-w-0 items-center justify-center gap-3 rounded-xl border p-2 text-left transition-all sm:p-3 lg:justify-start",
              step === index
                ? "border-primary/50 bg-primary/5"
                : index < step
                  ? "border-border bg-card"
                  : "border-border/60 bg-panel/50 opacity-60",
            )}
          >
            <span
              className={cn(
                "grid size-8 shrink-0 place-items-center rounded-lg",
                step === index
                  ? "bg-primary text-primary-foreground"
                  : "bg-secondary text-secondary-foreground",
              )}
            >
              {index < step ? <Check className="size-4" /> : <item.icon className="size-4" />}
            </span>
            <span className="hidden min-w-0 text-[11px] font-medium lg:block">
              <span className="block text-[9px] text-muted-foreground">0{index + 1}</span>
              {t(item.key)}
            </span>
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-border bg-card">
        <div className="border-b border-border px-4 py-5 sm:px-8">
          <p className="text-[10px] font-medium text-primary">
            {fill(t("builder.step"), { n: step + 1 })}
          </p>
          <h2 className="mt-1 text-lg font-semibold">{t(steps[step]?.key ?? "builder.basic")}</h2>
        </div>
        <div className="p-4 sm:p-8">
          {step === 0 && (
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="assistant-name">{t("builder.name")} *</Label>
                <Input
                  id="assistant-name"
                  value={form.name}
                  onChange={(event) => update("name", event.target.value)}
                  placeholder={t("builder.namePlaceholder")}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("workspace.industry")}</Label>
                <select
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  value={form.industry}
                  onChange={(event) => update("industry", event.target.value)}
                >
                  {(
                    [
                      "hotel",
                      "restaurant",
                      "retail",
                      "healthcare",
                      "education",
                      "office",
                      "other",
                    ] as const
                  ).map((item) => (
                    <option key={item} value={item}>
                      {t(`workspace.${item}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="assistant-description">{t("builder.description")}</Label>
                <Textarea
                  id="assistant-description"
                  value={form.description}
                  onChange={(event) => update("description", event.target.value)}
                  placeholder={t("builder.descriptionPlaceholder")}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="assistant-purpose">{t("builder.purpose")}</Label>
                <Textarea
                  id="assistant-purpose"
                  value={form.purpose}
                  onChange={(event) => update("purpose", event.target.value)}
                  placeholder={t("builder.purposePlaceholder")}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>
                  {t("builder.avatar")}{" "}
                  <span className="font-normal text-muted-foreground">
                    ({t("common.optional")})
                  </span>
                </Label>
                <Input
                  type="url"
                  value={form.avatarUrl}
                  onChange={(event) => update("avatarUrl", event.target.value)}
                  placeholder="https://…"
                />
              </div>
            </div>
          )}
          {step === 1 && (
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("builder.tone")}</Label>
                <select
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  value={form.tone}
                  onChange={(event) => update("tone", event.target.value)}
                >
                  {(["friendly", "professional", "formal", "casual"] as const).map((item) => (
                    <option key={item} value={item}>
                      {t(`builder.${item}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>{t("builder.defaultLanguage")}</Label>
                <select
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  value={form.defaultLanguage}
                  onChange={(event) => update("defaultLanguage", event.target.value)}
                >
                  {languages.map((item) => (
                    <option key={item} value={item}>
                      {languageNames[item]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2">
                <Label>{t("builder.supportedLanguages")}</Label>
                <div className="flex flex-wrap gap-2">
                  {languages.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() =>
                        update(
                          "supportedLanguages",
                          form.supportedLanguages.includes(item)
                            ? form.supportedLanguages.length === 1
                              ? form.supportedLanguages
                              : form.supportedLanguages.filter((value) => value !== item)
                            : [...form.supportedLanguages, item],
                        )
                      }
                      className={cn(
                        "rounded-lg border px-4 py-2 text-xs",
                        form.supportedLanguages.includes(item)
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border text-muted-foreground",
                      )}
                    >
                      {languageNames[item]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label>{t("builder.responseLength")}</Label>
                <select
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                  value={form.responseLength}
                  onChange={(event) => update("responseLength", event.target.value)}
                >
                  {(["concise", "balanced", "detailed"] as const).map((item) => (
                    <option key={item} value={item}>
                      {t(`builder.${item}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("builder.welcome")}</Label>
                <Textarea
                  value={form.welcomeMessage}
                  onChange={(event) => update("welcomeMessage", event.target.value)}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("builder.instructions")}</Label>
                <p className="text-[11px] text-muted-foreground">{t("builder.instructionsHint")}</p>
                <Textarea
                  className="min-h-28"
                  value={form.systemInstructions}
                  onChange={(event) => update("systemInstructions", event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("builder.boundaries")}</Label>
                <Textarea
                  value={form.boundaries}
                  onChange={(event) => update("boundaries", event.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("builder.avoidTopics")}</Label>
                <Textarea
                  value={form.avoidTopics}
                  onChange={(event) => update("avoidTopics", event.target.value)}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("builder.escalation")}</Label>
                <Textarea
                  value={form.escalationRules}
                  onChange={(event) => update("escalationRules", event.target.value)}
                />
              </div>
            </div>
          )}
          {step === KNOWLEDGE_STEP && !existing && (
            <div className="flex min-h-64 flex-col items-center justify-center text-center">
              <span className="grid size-14 place-items-center rounded-2xl bg-primary/10 text-primary">
                <Database />
              </span>
              <p className="mt-5 max-w-md text-sm leading-6 text-foreground">
                {t("builder.knowledgeDraftText")}
              </p>
              <Button
                className="mt-6 h-auto min-h-9 max-w-full whitespace-normal py-2"
                onClick={() => void saveDraftForKnowledge()}
                disabled={saving}
              >
                {saving ? <Loader2 className="animate-spin" /> : <Save />}
                {t("builder.saveDraftContinue")}
              </Button>
            </div>
          )}
          {step === KNOWLEDGE_STEP && existing && saved && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-panel p-4">
                <div className="min-w-0 space-y-2">
                  <div
                    className="flex flex-wrap gap-2 text-[10px]"
                    role="status"
                    aria-label={t("common.status")}
                  >
                    <span className="inline-flex items-center gap-1 rounded-full bg-success/10 px-2 py-1 text-success">
                      <CheckCircle2 className="size-3" />
                      {knowledge.ready} {t("common.ready")}
                    </span>
                    {knowledge.processing > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-warning/10 px-2 py-1 text-warning">
                        <Loader2 className="size-3 animate-spin" />
                        {knowledge.processing} {t("common.processing")}
                      </span>
                    )}
                    {knowledge.attention > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2 py-1 text-destructive">
                        <AlertTriangle className="size-3" />
                        {knowledge.attention} {t("knowledge.needsAttention")}
                      </span>
                    )}
                  </div>
                  <p className="text-xs leading-5 text-muted-foreground">
                    {testing
                      ? t("builder.testNote")
                      : knowledge.canTest
                        ? t("builder.testReadyText")
                        : t("builder.testHint")}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {testing ? (
                    <>
                      <Button variant="outline" onClick={() => setTesting(false)}>
                        <ArrowLeft />
                        {t("builder.backToSources")}
                      </Button>
                      {saved.status !== "active" && (
                        <Button onClick={() => void save("active")} disabled={saving}>
                          <Sparkles />
                          {t("builder.activate")}
                        </Button>
                      )}
                    </>
                  ) : (
                    knowledge.canTest && (
                      <Button onClick={() => void openRobotTest()} disabled={saving}>
                        {saving ? <Loader2 className="animate-spin" /> : <Bot />}
                        {t("builder.testRobot")}
                      </Button>
                    )
                  )}
                </div>
              </div>
              <div className={cn(testing && "hidden")}>
                <KnowledgePanel
                  workspaceId={workspace.id}
                  assistantId={existing.id}
                  editRequest={editRequest}
                />
              </div>
              {robotOpened && (
                <div className={cn(!testing && "hidden")}>
                  <RobotStudio
                    assistants={[
                      { id: existing.id, name: saved.name, welcome_message: saved.welcome_message },
                    ]}
                    defaultAssistantId={existing.id}
                    persistSession
                    onSend={sendToRobot}
                    onLoadTranscript={(input) => getSessionTranscript({ data: input })}
                    onFeedback={async (messageId, rating) => {
                      await submitMessageFeedback({ data: { messageId, rating } });
                    }}
                    onEditSource={editCitedSource}
                  />
                </div>
              )}
            </div>
          )}
          {step === 3 && (
            <div className="grid gap-6 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>{t("builder.model")}</Label>
                <select className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm">
                  <option value="openai/gpt-6-astra">GPT-6 Astra</option>
                </select>
              </div>
              <div className="space-y-2">
                <Label>{t("builder.temperature")}</Label>
                <Input
                  type="number"
                  min="0"
                  max="2"
                  step="0.1"
                  value={form.temperature}
                  onChange={(event) => update("temperature", Number(event.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("builder.maxTokens")}</Label>
                <Input
                  type="number"
                  min="128"
                  max="4000"
                  value={form.maxTokens}
                  onChange={(event) => update("maxTokens", Number(event.target.value))}
                />
              </div>
              <div className="space-y-2">
                <Label>{t("builder.memory")}</Label>
                <Input
                  type="number"
                  min="0"
                  max="20"
                  value={form.memoryTurns}
                  onChange={(event) => update("memoryTurns", Number(event.target.value))}
                />
              </div>
              <label className="flex items-center justify-between rounded-xl border border-border p-4 sm:col-span-2">
                <span className="text-sm font-medium">{t("builder.retrieval")}</span>
                <input
                  type="checkbox"
                  checked={form.retrievalEnabled}
                  onChange={(event) => update("retrievalEnabled", event.target.checked)}
                  className="size-4 accent-primary"
                />
              </label>
              <div className="space-y-2 sm:col-span-2">
                <Label>{t("builder.fallback")}</Label>
                <Textarea
                  value={form.fallbackBehavior}
                  onChange={(event) => update("fallbackBehavior", event.target.value)}
                />
              </div>
            </div>
          )}
          {step === 4 && (
            <div className="grid gap-5 sm:grid-cols-3">
              {[
                { label: t("builder.name"), value: form.name || "—" },
                { label: t("builder.tone"), value: t(`builder.${form.tone}` as TranslationKey) },
                {
                  label: t("builder.defaultLanguage"),
                  value: languageNames[normalizeLanguage(form.defaultLanguage)],
                },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-border bg-panel p-5">
                  <p className="text-[10px] text-muted-foreground">{item.label}</p>
                  <p className="mt-2 truncate text-sm font-semibold">{item.value}</p>
                </div>
              ))}
              <div className="rounded-xl border border-primary/25 bg-primary/5 p-5 sm:col-span-3">
                <div className="flex gap-3">
                  <Sparkles className="mt-0.5 size-5 shrink-0 text-primary" />
                  <p className="text-sm leading-6 text-muted-foreground">
                    {t("builder.knowledgeText")}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
        <div className="flex flex-col-reverse gap-3 border-t border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <Button
            variant="ghost"
            className="w-full sm:w-auto"
            onClick={() => setStep((current) => Math.max(0, current - 1))}
            disabled={step === 0}
          >
            <ArrowLeft />
            {t("common.back")}
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            {step === 4 && (
              <Button
                variant="outline"
                className="w-full sm:w-auto"
                onClick={() => void save("draft")}
                disabled={saving}
              >
                <Save />
                {t("builder.saveDraft")}
              </Button>
            )}
            {step < 4 ? (
              <Button className="w-full sm:w-auto" onClick={nextStep}>
                {t("common.next")}
                <ArrowRight />
              </Button>
            ) : (
              <Button
                className="w-full sm:w-auto"
                onClick={() => void save("active")}
                disabled={saving}
              >
                {saving ? t("common.loading") : t("builder.activate")}
                <Sparkles />
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
