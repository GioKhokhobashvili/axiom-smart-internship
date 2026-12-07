import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bot, Plus } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { PlaygroundChat } from "@/components/playground/playground-chat";
import { useWorkspace } from "@/components/app/workspace-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/components/language-provider";
import { listAssistants } from "@/lib/assistant.functions";

export const Route = createFileRoute("/_authenticated/playground")({
  validateSearch: z.object({ assistant: z.string().uuid().optional() }),
  head: () => ({
    meta: [
      { title: "სატესტო ჩატი — Axiom AI Studio" },
      {
        name: "description",
        content: "აირჩიე ასისტენტი და შეამოწმე, როგორ პასუხობს შენი წყაროების მიხედვით.",
      },
      { property: "og:title", content: "სატესტო ჩატი — Axiom AI Studio" },
      {
        property: "og:description",
        content: "ასისტენტის პასუხები და ძიებისას ნაპოვნი ამონარიდები.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PlaygroundPage,
});

function PlaygroundPage() {
  const { t } = useLanguage();
  const { workspace } = useWorkspace();
  const search = Route.useSearch();
  const { data, isLoading } = useQuery({
    queryKey: ["assistants", workspace.id],
    queryFn: () => listAssistants({ data: { workspaceId: workspace.id } }),
  });
  return (
    <>
      <PageHeader title={t("playground.title")} subtitle={t("playground.subtitle")} />
      {isLoading ? (
        <Skeleton className="h-[650px]" />
      ) : !data?.length ? (
        <EmptyState
          icon={Bot}
          title={t("playground.empty")}
          text={t("playground.emptyText")}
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
        <PlaygroundChat
          assistants={data}
          {...(search.assistant ? { initialAssistantId: search.assistant } : {})}
        />
      )}
    </>
  );
}
