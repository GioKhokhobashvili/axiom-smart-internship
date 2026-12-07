import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Braces, Copy, KeyRound, Plug, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
import { useWorkspace } from "@/components/app/workspace-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/components/language-provider";
import { createApiKey, listApiKeys, revokeApiKey } from "@/lib/integration.functions";
import { listAssistants } from "@/lib/assistant.functions";

export const Route = createFileRoute("/_authenticated/integrations")({
  head: () => ({
    meta: [
      { title: "ინტეგრაციები — Axiom AI Studio" },
      {
        name: "description",
        content: "მართე API გასაღებები და ნახე ვებსაიტის ჩატის კონფიგურაციის ნიმუში.",
      },
      { property: "og:title", content: "ინტეგრაციები — Axiom AI Studio" },
      { property: "og:description", content: "API გასაღებები და დაგეგმილი ინტეგრაციები." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: IntegrationsPage,
});

function IntegrationsPage() {
  const { t } = useLanguage();
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  const { data: keys } = useQuery({
    queryKey: ["api-keys", workspace.id],
    queryFn: () => listApiKeys({ data: { workspaceId: workspace.id } }),
  });
  const { data: assistants } = useQuery({
    queryKey: ["assistants", workspace.id],
    queryFn: () => listAssistants({ data: { workspaceId: workspace.id } }),
  });
  const [name, setName] = useState("");
  const [createdKey, setCreatedKey] = useState("");
  const [assistantId, setAssistantId] = useState("");
  const selected = assistants?.find((assistant) => assistant.id === assistantId) ?? assistants?.[0];
  const manifest = selected
    ? JSON.stringify(
        {
          product: "Axiom AI Studio",
          assistantId: selected.id,
          workspaceId: workspace.id,
          channels: ["website", "robot", "api"],
          status: "adapter-configuration",
        },
        null,
        2,
      )
    : "{}";
  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["api-keys", workspace.id] });
  }
  async function create() {
    try {
      const result = await createApiKey({ data: { workspaceId: workspace.id, name } });
      setCreatedKey(result.key);
      setName("");
      await refresh();
    } catch {
      toast.error(t("error.generic"));
    }
  }
  return (
    <>
      <PageHeader title={t("integrations.title")} subtitle={t("integrations.subtitle")} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 xl:grid-cols-2">
        <section className="rounded-xl border border-border min-w-0 bg-card p-4 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
              <Braces />
            </span>
            <div>
              <h2 className="text-sm font-semibold">{t("integrations.widget")}</h2>
              <p className="mt-1 text-[10px] text-muted-foreground">{t("integrations.future")}</p>
            </div>
          </div>
          <p className="mt-4 text-xs leading-6 text-muted-foreground">
            {t("integrations.widgetText")}
          </p>
          <select
            value={selected?.id ?? ""}
            onChange={(event) => setAssistantId(event.target.value)}
            aria-label={t("knowledge.assistant")}
            className="mt-5 h-9 w-full rounded-lg border border-input bg-background px-3 text-xs"
          >
            {assistants?.map((assistant) => (
              <option key={assistant.id} value={assistant.id}>
                {assistant.name}
              </option>
            ))}
          </select>
          <pre className="mt-4 max-h-56 overflow-auto rounded-xl bg-panel p-4 font-mono text-[10px] leading-5 text-muted-foreground">
            <code>{manifest}</code>
          </pre>
          <Button
            className="mt-4"
            variant="outline"
            disabled={!selected}
            onClick={() => {
              void navigator.clipboard.writeText(manifest);
              toast.success(t("common.copied"));
            }}
          >
            <Copy />
            {t("integrations.copyConfig")}
          </Button>
        </section>
        <section className="rounded-xl border border-border min-w-0 bg-card p-4 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
              <KeyRound />
            </span>
            <h2 className="text-sm font-semibold">{t("integrations.api")}</h2>
          </div>
          <div className="mt-5 flex gap-2">
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("integrations.keyName")}
              minLength={2}
            />
            <Button onClick={() => void create()} disabled={name.trim().length < 2}>
              <Plus />
              {t("common.create")}
            </Button>
          </div>
          {createdKey && (
            <div className="mt-4 rounded-lg border border-primary/30 bg-primary/5 p-4">
              <p className="text-[10px] text-primary">{t("integrations.keyCreated")}</p>
              <div className="mt-2 flex gap-2">
                <code className="min-w-0 flex-1 truncate rounded bg-background px-2 py-2 text-[10px]">
                  {createdKey}
                </code>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard.writeText(createdKey);
                    toast.success(t("common.copied"));
                  }}
                  aria-label={t("common.copy")}
                  title={t("common.copy")}
                >
                  <Copy />
                </Button>
              </div>
            </div>
          )}
          <div className="mt-5 space-y-2">
            {keys?.map((key) => (
              <div
                key={key.id}
                className="flex items-center gap-3 rounded-lg border border-border bg-panel p-3"
              >
                <KeyRound className="size-4 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium">{key.name}</p>
                  <p className="mt-1 font-mono text-[9px] text-muted-foreground">
                    {key.key_prefix}… {key.revoked_at ? `· ${t("common.revoked")}` : ""}
                  </p>
                </div>
                {!key.revoked_at && (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => void revokeApiKey({ data: { keyId: key.id } }).then(refresh)}
                    title={t("integrations.revoke")}
                    aria-label={t("integrations.revoke")}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
      <section className="mt-5 rounded-xl border border-dashed border-border bg-panel/50 p-6">
        <div className="flex items-center gap-3">
          <Plug className="size-5 text-muted-foreground" />
          <div>
            <h2 className="text-sm font-semibold">
              {t("integrations.webhooks")} · {t("integrations.future")}
            </h2>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {t("integrations.webhooksText")}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
