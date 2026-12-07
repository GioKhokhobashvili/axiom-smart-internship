import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, Download, MessageSquare, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { useWorkspace } from "@/components/app/workspace-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/components/language-provider";
import { deleteConversation, getConversations } from "@/lib/analytics.functions";
import { listAssistants } from "@/lib/assistant.functions";
import type { TranslationKey } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const channels = ["playground", "robot", "widget", "api"] as const;

/** Names of the sources saved with a reply. */
function sourceNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item: unknown) =>
    item && typeof item === "object" && "name" in item && typeof item.name === "string"
      ? [item.name]
      : [],
  );
}

export const Route = createFileRoute("/_authenticated/conversations")({
  head: () => ({
    meta: [
      { title: "საუბრები — Axiom AI Studio" },
      {
        name: "description",
        content: "მოძებნე წინა საუბარი და ნახე კითხვები, პასუხები და მითითებული წყაროები.",
      },
      { property: "og:title", content: "საუბრები — Axiom AI Studio" },
      { property: "og:description", content: "სატესტო ჩატში და რობოტთან გამართული საუბრები." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ConversationsPage,
});

function ConversationsPage() {
  const { t } = useLanguage();
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [assistantId, setAssistantId] = useState("");
  const [channel, setChannel] = useState<"" | "playground" | "robot" | "widget" | "api">("");
  const [openId, setOpenId] = useState<string | null>(null);
  const { data: assistants } = useQuery({
    queryKey: ["assistants", workspace.id],
    queryFn: () => listAssistants({ data: { workspaceId: workspace.id } }),
  });
  const { data: conversations } = useQuery({
    queryKey: ["conversations", workspace.id, search, assistantId, channel],
    queryFn: () =>
      getConversations({
        data: {
          workspaceId: workspace.id,
          search: search || undefined,
          assistantId: assistantId || undefined,
          channel: channel || undefined,
        },
      }),
  });

  function exportCsv() {
    const rows = [["Conversation", "Channel", "Role", "Message", "Created at"]];
    for (const conversation of conversations ?? [])
      for (const message of conversation.messages)
        rows.push([
          conversation.title,
          conversation.channel,
          message.role,
          message.content,
          message.created_at,
        ]);
    const csv = rows
      .map((row) => row.map((cell) => `"${cell.replaceAll('"', '""')}"`).join(","))
      .join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "axiom-conversations.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <>
      <PageHeader
        title={t("conversations.title")}
        subtitle={t("conversations.subtitle")}
        actions={
          <Button variant="outline" onClick={exportCsv} disabled={!conversations?.length}>
            <Download />
            {t("conversations.export")}
          </Button>
        }
      />
      <div className="mb-5 grid gap-2 rounded-xl border border-border bg-card p-3 sm:grid-cols-[1fr_200px_180px]">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("conversations.search")}
            aria-label={t("common.search")}
            className="pl-9"
          />
        </div>
        <select
          value={assistantId}
          onChange={(event) => setAssistantId(event.target.value)}
          aria-label={t("conversations.assistant")}
          className="h-9 rounded-lg border border-input bg-background px-3 text-xs"
        >
          <option value="">{t("conversations.allAssistants")}</option>
          {assistants?.map((assistant) => (
            <option key={assistant.id} value={assistant.id}>
              {assistant.name}
            </option>
          ))}
        </select>
        <select
          value={channel}
          onChange={(event) => setChannel(event.target.value as typeof channel)}
          aria-label={t("conversations.channel")}
          className="h-9 rounded-lg border border-input bg-background px-3 text-xs"
        >
          <option value="">{t("conversations.allChannels")}</option>
          {channels.map((item) => (
            <option key={item} value={item}>
              {t(`channel.${item}`)}
            </option>
          ))}
        </select>
      </div>
      {!conversations?.length ? (
        <EmptyState
          icon={MessageSquare}
          title={t("conversations.empty")}
          text={t("conversations.emptyText")}
        />
      ) : (
        <div className="space-y-3">
          {conversations.map((conversation) => (
            <article
              key={conversation.id}
              className="overflow-hidden rounded-xl border border-border bg-card"
            >
              <div className="flex items-center gap-3 p-4">
                <button
                  type="button"
                  onClick={() =>
                    setOpenId((current) => (current === conversation.id ? null : conversation.id))
                  }
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                    <MessageSquare className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{conversation.title}</p>
                    <p className="mt-1 text-[10px] text-muted-foreground">
                      {assistants?.find((item) => item.id === conversation.assistant_id)?.name ??
                        t("conversations.assistant")}{" "}
                      ·{" "}
                      {channels.some((item) => item === conversation.channel)
                        ? t(`channel.${conversation.channel}` as TranslationKey)
                        : conversation.channel}{" "}
                      · {conversation.messages.length} {t("conversations.messages")} ·{" "}
                      {new Date(conversation.started_at).toLocaleString()}
                    </p>
                  </div>
                  <ChevronDown
                    className={cn(
                      "size-4 text-muted-foreground transition-transform",
                      openId === conversation.id && "rotate-180",
                    )}
                  />
                </button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-destructive"
                  onClick={() => {
                    if (window.confirm(t("conversations.deleteConfirm")))
                      void deleteConversation({ data: { conversationId: conversation.id } }).then(
                        () => {
                          toast.success(t("conversations.deleted"));
                          return queryClient.invalidateQueries({
                            queryKey: ["conversations", workspace.id],
                          });
                        },
                      );
                  }}
                  title={t("common.delete")}
                  aria-label={t("common.delete")}
                >
                  <Trash2 />
                </Button>
              </div>
              {openId === conversation.id && (
                <div className="space-y-4 border-t border-border bg-panel/50 p-5">
                  {conversation.messages.map((message) => (
                    <div
                      key={message.id}
                      className={cn(
                        "max-w-3xl rounded-xl border border-border bg-card p-4",
                        message.role === "user" && "ml-auto border-primary/20",
                      )}
                    >
                      <p className="text-[10px] font-semibold text-primary">
                        {message.role === "user"
                          ? t("conversations.roleUser")
                          : t("conversations.assistant")}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-xs leading-6">
                        {message.content}
                      </p>
                      {sourceNames(message.sources).length > 0 && (
                        <p className="mt-2 text-[10px] leading-5 text-muted-foreground">
                          {t("common.sources")}: {sourceNames(message.sources).join(", ")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
