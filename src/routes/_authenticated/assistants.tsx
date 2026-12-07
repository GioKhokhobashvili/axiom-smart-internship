import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight, Bot, Database, Plus } from "lucide-react";
import { CustomerShare } from "@/components/assistants/customer-share";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { useWorkspace } from "@/components/app/workspace-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/components/language-provider";
import { listAssistants } from "@/lib/assistant.functions";
import { cn } from "@/lib/utils";
import type { TranslationKey } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/assistants")({
  head: () => ({
    meta: [
      { title: "AI ასისტენტები — Axiom AI Studio" },
      {
        name: "description",
        content: "მართე შენი ასისტენტები, მათი როლი, საუბრის სტილი და ცოდნის წყაროები.",
      },
      { property: "og:title", content: "AI ასისტენტები — Axiom AI Studio" },
      {
        property: "og:description",
        content: "თითოეულ ასისტენტს თავისი როლი, საუბრის სტილი და წყაროები აქვს.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AssistantsPage,
});

function AssistantsPage() {
  const { t } = useLanguage();
  const { workspace } = useWorkspace();
  const { data, isLoading } = useQuery({
    queryKey: ["assistants", workspace.id],
    queryFn: () => listAssistants({ data: { workspaceId: workspace.id } }),
  });
  return (
    <>
      <PageHeader
        title={t("assistants.title")}
        subtitle={t("assistants.subtitle")}
        actions={
          <Button asChild>
            <Link to="/assistants/new">
              <Plus />
              {t("assistants.new")}
            </Link>
          </Button>
        }
      />
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-64" />
          ))}
        </div>
      ) : !data?.length ? (
        <EmptyState
          icon={Bot}
          title={t("assistants.empty")}
          text={t("assistants.emptyText")}
          action={
            <Button asChild>
              <Link to="/assistants/new">
                <Plus />
                {t("assistants.new")}
              </Link>
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((assistant) => (
            <article
              key={assistant.id}
              className="group flex min-h-64 flex-col rounded-2xl border border-border bg-card p-6 transition-all hover:-translate-y-0.5 hover:border-primary/30"
            >
              <div className="flex items-start justify-between">
                <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Bot />
                </span>
                <span
                  className={cn(
                    "rounded-full border px-2 py-1 text-[9px] font-medium",
                    assistant.status === "active"
                      ? "border-success/25 bg-success/10 text-success"
                      : "border-border bg-secondary text-muted-foreground",
                  )}
                >
                  {t(`common.${assistant.status}` as TranslationKey)}
                </span>
              </div>
              <h2 className="mt-5 text-lg font-semibold tracking-tight">{assistant.name}</h2>
              <p className="mt-2 line-clamp-2 text-xs leading-5 text-muted-foreground">
                {assistant.description || assistant.purpose || "—"}
              </p>
              <div className="mt-4 flex items-center gap-4 text-[10px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Database className="size-3" />
                  {assistant.readySourceCount}/{assistant.sourceCount} {t("assistants.knowledge")}
                </span>
                <span>{assistant.supported_languages.join(" / ").toUpperCase()}</span>
              </div>
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-6">
                <Button asChild size="sm" variant="outline">
                  <Link to="/assistants/$assistantId/edit" params={{ assistantId: assistant.id }}>
                    {t("common.edit")}
                  </Link>
                </Button>
                <Button asChild size="sm" variant="ghost">
                  <Link to="/playground" search={{ assistant: assistant.id }}>
                    {t("assistants.open")}
                    <ArrowUpRight />
                  </Link>
                </Button>
                <CustomerShare assistantId={assistant.id} status={assistant.status} />
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
