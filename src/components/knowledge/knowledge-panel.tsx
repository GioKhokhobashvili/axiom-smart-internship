import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BookOpen,
  FileText,
  Globe2,
  Link2,
  Loader2,
  Pencil,
  RefreshCw,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/app/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/components/language-provider";
import {
  addTextKnowledge,
  addUrlKnowledge,
  deleteKnowledgeSource,
  getKnowledgeSourceContent,
  listKnowledgeSources,
  reprocessKnowledgeSource,
  setKnowledgeGuestVisibility,
  updateTextKnowledge,
  uploadKnowledgeFile,
  type IngestionResponse,
} from "@/lib/knowledge.functions";
import { sourceDisplayStatus } from "@/lib/knowledge-status";
import { cn } from "@/lib/utils";
import type { TranslationKey } from "@/lib/i18n";

export type KnowledgeSource = Awaited<ReturnType<typeof listKnowledgeSources>>[number];
/** Asks the panel to open one source for editing; a new nonce repeats the request. */
export type SourceEditRequest = { sourceId: string; nonce: number };
type Translate = (key: TranslationKey) => string;

const errorKeys: Record<string, TranslationKey> = {
  document_too_large: "knowledge.errTooLarge",
  no_readable_text: "knowledge.errNoText",
  embedding_failed: "knowledge.errEmbedding",
  storage_failed: "knowledge.errStorage",
  source_unavailable: "knowledge.errSource",
};

function errorText(t: Translate, code: string | null): string {
  return t((code ? errorKeys[code] : undefined) ?? "knowledge.errUnknown");
}

/** Tells the manager what happened to their request: live, kept the previous version, or never became searchable. */
function reportResult(t: Translate, result: IngestionResponse, successKey: TranslationKey): void {
  if (result.status === "activated") toast.success(t(successKey));
  else if (result.status === "superseded") toast.info(t("knowledge.superseded"));
  else
    toast.error(
      t(result.previousVersionKept ? "knowledge.updateFailed" : "knowledge.firstFailed"),
      {
        description: `${errorText(t, result.code)} ${t(result.previousVersionKept ? "knowledge.updateFailedText" : "knowledge.firstFailedText")}`,
      },
    );
}

/** The sources of one assistant; refreshes on its own while `polling` or while any source is still being prepared. */
export function useKnowledgeSources(workspaceId: string, assistantId: string, polling = false) {
  return useQuery({
    queryKey: ["knowledge", workspaceId, assistantId],
    queryFn: () => listKnowledgeSources({ data: { workspaceId, assistantId } }),
    enabled: Boolean(assistantId),
    refetchInterval: (query) =>
      polling || query.state.data?.some((source) => sourceDisplayStatus(source) === "processing")
        ? 1500
        : false,
  });
}

/** Add, update, retry and remove the knowledge of one assistant. Shared by the knowledge page and the assistant builder. */
export function KnowledgePanel({
  workspaceId,
  assistantId,
  editRequest,
}: {
  workspaceId: string;
  assistantId: string;
  editRequest?: SourceEditRequest | null;
}) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"text" | "file" | "url">("text");
  const [name, setName] = useState("");
  const [content, setContent] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [activeJobs, setActiveJobs] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const { data: sources, isLoading } = useKnowledgeSources(
    workspaceId,
    assistantId,
    processing || activeJobs > 0,
  );

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["knowledge", workspaceId] }),
      queryClient.invalidateQueries({ queryKey: ["assistants", workspaceId] }),
    ]);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!assistantId) return;
    setProcessing(true);
    try {
      let result: IngestionResponse;
      if (tab === "text")
        result = await addTextKnowledge({
          data: { assistantId, name, content, sourceType: "text" },
        });
      else if (tab === "url") result = await addUrlKnowledge({ data: { assistantId, name, url } });
      else {
        if (!file) return;
        const formData = new FormData();
        formData.set("assistantId", assistantId);
        formData.set("file", file);
        result = await uploadKnowledgeFile({ data: formData });
      }
      reportResult(t, result, "knowledge.success");
      if (result.ok) {
        setName("");
        setContent("");
        setUrl("");
        setFile(null);
      }
    } catch {
      toast.error(t("knowledge.error"));
    } finally {
      await refresh();
      setProcessing(false);
    }
  }

  async function remove(sourceId: string) {
    if (!window.confirm(t("knowledge.deleteConfirm"))) return;
    await deleteKnowledgeSource({ data: { sourceId } });
    await refresh();
    toast.success(t("knowledge.deleted"));
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
      <form onSubmit={submit} className="h-fit rounded-2xl border border-border bg-card">
        <div className="grid grid-cols-3 gap-1 border-b border-border p-2">
          {(["text", "file", "url"] as const).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              className={cn(
                "rounded-lg px-3 py-2 text-xs font-medium",
                tab === item ? "bg-secondary text-foreground" : "text-muted-foreground",
              )}
            >
              {item === "text"
                ? t("knowledge.textTab")
                : item === "file"
                  ? t("knowledge.fileTab")
                  : t("knowledge.urlTab")}
            </button>
          ))}
        </div>
        <div className="space-y-5 p-5 sm:p-6">
          {tab !== "file" && (
            <div className="space-y-2">
              <Label htmlFor="source-name">{t("knowledge.sourceName")}</Label>
              <Input
                id="source-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
                minLength={2}
                maxLength={160}
                placeholder={t("knowledge.sourceNamePlaceholder")}
              />
            </div>
          )}
          {tab === "text" && (
            <div className="space-y-2">
              <Label htmlFor="source-content">{t("knowledge.content")}</Label>
              <Textarea
                id="source-content"
                value={content}
                onChange={(event) => setContent(event.target.value)}
                required
                minLength={10}
                className="min-h-56"
                placeholder={t("knowledge.contentPlaceholder")}
              />
            </div>
          )}
          {tab === "url" && (
            <div className="space-y-2">
              <Label htmlFor="source-url">{t("knowledge.url")}</Label>
              <Input
                id="source-url"
                type="url"
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                required
                placeholder="https://example.com/public-info"
              />
              <p className="flex items-start gap-2 text-[10px] leading-5 text-muted-foreground">
                <Link2 className="mt-1 size-3 shrink-0" />
                {t("knowledge.urlHint")}
              </p>
            </div>
          )}
          {tab === "file" && (
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === "Enter") fileRef.current?.click();
              }}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                setFile(event.dataTransfer.files[0] ?? null);
              }}
              className={cn(
                "flex min-h-56 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center transition-colors",
                dragging
                  ? "border-primary bg-primary/10"
                  : "border-input bg-panel hover:border-primary/50",
              )}
            >
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.txt,.csv"
                className="hidden"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              />
              {file ? (
                <>
                  <FileText className="size-8 text-primary" />
                  <p className="mt-4 max-w-full truncate text-sm font-medium">{file.name}</p>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    {(file.size / 1024).toFixed(0)} KB
                  </p>
                </>
              ) : (
                <>
                  <UploadCloud className="size-8 text-primary" />
                  <p className="mt-4 text-sm font-medium">{t("knowledge.drop")}</p>
                  <p className="mt-2 text-[10px] text-muted-foreground">{t("knowledge.browse")}</p>
                </>
              )}
            </div>
          )}
          <Button className="w-full" disabled={processing || (tab === "file" ? !file : false)}>
            {processing && <Loader2 className="animate-spin" />}
            {processing ? t("knowledge.processingText") : t("knowledge.add")}
          </Button>
        </div>
      </form>
      <div className="space-y-3">
        {!sources?.length && !isLoading && !processing ? (
          <EmptyState
            icon={BookOpen}
            title={t("knowledge.empty")}
            text={t("knowledge.emptyText")}
          />
        ) : (
          sources?.map((source) => (
            <SourceCard
              key={source.id}
              source={source}
              disabled={processing}
              editRequest={editRequest?.sourceId === source.id ? editRequest : null}
              onBusy={(busy) => setActiveJobs((current) => Math.max(0, current + (busy ? 1 : -1)))}
              onChanged={refresh}
              onRemove={remove}
            />
          ))
        )}
        {processing && !sources?.some((source) => sourceDisplayStatus(source) === "processing") && (
          <p
            role="status"
            className="flex items-center gap-2 rounded-xl border border-border bg-card p-5 text-[11px] text-muted-foreground"
          >
            <Loader2 className="size-3.5 animate-spin text-warning" />
            {t("knowledge.processingText")}
          </p>
        )}
      </div>
    </div>
  );
}

function SourceCard({
  source,
  disabled,
  editRequest,
  onBusy,
  onChanged,
  onRemove,
}: {
  source: KnowledgeSource;
  disabled: boolean;
  editRequest: SourceEditRequest | null;
  onBusy: (busy: boolean) => void;
  onChanged: () => Promise<void>;
  onRemove: (sourceId: string) => Promise<void>;
}) {
  const { t } = useLanguage();
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editContent, setEditContent] = useState("");
  const cardRef = useRef<HTMLElement>(null);
  const live = source.status === "ready";
  const display = sourceDisplayStatus(source);
  const updateFailed = live && source.update_status === "failed";
  const updating = live && source.update_status === "processing";
  const firstFailed = source.status === "failed";
  const firstProcessing = !live && !firstFailed;
  const editable = ["text", "faq", "catalog", "service"].includes(source.source_type);
  const [guestVisible, setGuestVisible] = useState(source.guest_visible);
  const [savingGuest, setSavingGuest] = useState(false);
  useEffect(() => setGuestVisible(source.guest_visible), [source.guest_visible]);

  async function changeGuestVisibility(next: boolean) {
    setSavingGuest(true);
    setGuestVisible(next);
    try {
      await setKnowledgeGuestVisibility({ data: { sourceId: source.id, guestVisible: next } });
      await onChanged();
      toast.success(t("knowledge.guestSaved"));
    } catch {
      setGuestVisible(!next);
      toast.error(t("error.generic"));
    } finally {
      setSavingGuest(false);
    }
  }

  async function run(action: () => Promise<IngestionResponse>, successKey: TranslationKey) {
    setBusy(true);
    onBusy(true);
    try {
      const result = await action();
      reportResult(t, result, successKey);
      return result;
    } catch {
      toast.error(t("knowledge.error"));
      return null;
    } finally {
      await onChanged();
      setBusy(false);
      onBusy(false);
    }
  }

  async function startEditing() {
    setBusy(true);
    try {
      const current = await getKnowledgeSourceContent({ data: { sourceId: source.id } });
      setEditName(current.name);
      setEditContent(current.content);
      setEditing(true);
    } catch {
      toast.error(t("error.generic"));
    } finally {
      setBusy(false);
    }
  }

  const requestNonce = editRequest?.nonce;
  useEffect(() => {
    if (requestNonce === undefined) return;
    cardRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    if (editable) void startEditing();
    // Opens the editor once per request from a cited passage.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestNonce]);

  async function saveEdit(event: React.FormEvent) {
    event.preventDefault();
    const result = await run(
      () =>
        updateTextKnowledge({
          data: { sourceId: source.id, name: editName, content: editContent },
        }),
      "knowledge.updateSuccess",
    );
    if (result?.ok) setEditing(false);
  }

  return (
    <article
      ref={cardRef}
      data-source-status={display}
      className="rounded-xl border border-border bg-card p-5"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
          {source.source_type === "url" ? (
            <Globe2 className="size-4" />
          ) : (
            <FileText className="size-4" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-semibold">{source.name}</h3>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px]",
                live
                  ? "bg-success/10 text-success"
                  : firstFailed
                    ? "bg-destructive/10 text-destructive"
                    : "bg-warning/10 text-warning",
              )}
            >
              {firstProcessing && <Loader2 className="size-2.5 animate-spin" />}
              {live
                ? t("common.ready")
                : firstFailed
                  ? t("knowledge.needsAttention")
                  : t("common.processing")}
            </span>
            {updating && (
              <span className="rounded-full bg-warning/10 px-2 py-0.5 text-[9px] text-warning">
                {t("knowledge.updating")}
              </span>
            )}
            {updateFailed && (
              <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-[9px] text-destructive">
                {t("knowledge.needsAttention")}
              </span>
            )}
          </div>
          <p className="mt-2 line-clamp-2 text-[11px] leading-5 text-muted-foreground">
            {source.preview || source.original_url || source.storage_path}
          </p>
          <p className="mt-2 text-[9px] text-muted-foreground">
            {source.chunkCount} {t("knowledge.chunks")} · {source.source_type.toUpperCase()}
          </p>
          {updating && (
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-warning/10 p-3 text-[11px] leading-5 text-warning">
              <Loader2 className="mt-0.5 size-3.5 shrink-0 animate-spin" />
              {t("knowledge.updatingText")}
            </p>
          )}
          {updateFailed && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-[11px] leading-5 text-destructive"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <p>
                <span className="font-semibold">{t("knowledge.updateFailed")}.</span>{" "}
                {errorText(t, source.update_error)} {t("knowledge.updateFailedText")}
              </p>
            </div>
          )}
          {firstFailed && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-[11px] leading-5 text-destructive"
            >
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <p>
                <span className="font-semibold">{t("knowledge.firstFailed")}.</span>{" "}
                {errorText(t, source.error_message)} {t("knowledge.firstFailedText")}
              </p>
            </div>
          )}
        </div>
      </div>
      {editing && (
        <form onSubmit={saveEdit} className="mt-4 space-y-3 border-t border-border pt-4">
          <div className="space-y-2">
            <Label htmlFor={`edit-name-${source.id}`}>{t("knowledge.sourceName")}</Label>
            <Input
              id={`edit-name-${source.id}`}
              value={editName}
              onChange={(event) => setEditName(event.target.value)}
              required
              minLength={2}
              maxLength={160}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`edit-content-${source.id}`}>{t("knowledge.content")}</Label>
            <Textarea
              id={`edit-content-${source.id}`}
              value={editContent}
              onChange={(event) => setEditContent(event.target.value)}
              required
              minLength={10}
              className="min-h-40"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setEditing(false)}
              disabled={busy}
            >
              {t("common.cancel")}
            </Button>
            <Button size="sm" disabled={busy}>
              {busy ? t("common.processing") : t("knowledge.saveUpdate")}
            </Button>
          </div>
        </form>
      )}
      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-border bg-panel p-3">
        <Label htmlFor={`guest-${source.id}`} className="min-w-0 cursor-pointer">
          <span className="block text-xs font-medium">{t("knowledge.guestShare")}</span>
          <span
            className={cn(
              "mt-1 block text-[11px] font-normal",
              guestVisible ? "text-success" : "text-muted-foreground",
            )}
          >
            {guestVisible ? t("knowledge.guestOn") : t("knowledge.guestOff")}
          </span>
        </Label>
        <Switch
          id={`guest-${source.id}`}
          checked={guestVisible}
          disabled={savingGuest}
          onCheckedChange={(next) => void changeGuestVisibility(next)}
        />
      </div>
      <div className="mt-3 flex flex-wrap justify-end gap-1 border-t border-border pt-3">
        {editable && !editing && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void startEditing()}
            disabled={busy || disabled}
          >
            <Pencil />
            {t("knowledge.editContent")}
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            void run(
              () => reprocessKnowledgeSource({ data: { sourceId: source.id } }),
              live ? "knowledge.updateSuccess" : "knowledge.success",
            )
          }
          disabled={busy || disabled}
        >
          <RefreshCw className={cn(busy && "animate-spin")} />
          {updateFailed || firstFailed ? t("common.retry") : t("knowledge.reprocess")}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive"
          onClick={() => void onRemove(source.id)}
          disabled={busy}
        >
          <Trash2 />
          {t("common.delete")}
        </Button>
      </div>
    </article>
  );
}
