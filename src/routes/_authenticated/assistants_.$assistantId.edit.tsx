import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { PageHeader } from "@/components/app/page-header";
import { AssistantBuilder } from "@/components/assistants/assistant-builder";
import { useWorkspace } from "@/components/app/workspace-provider";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/components/language-provider";
import { listAssistants } from "@/lib/assistant.functions";

export const Route = createFileRoute("/_authenticated/assistants_/$assistantId/edit")({
  validateSearch: z.object({ step: z.string().optional() }),
  head: () => ({
    meta: [
      { title: "ასისტენტის რედაქტირება — Axiom AI Studio" },
      {
        name: "description",
        content: "განაახლე ასისტენტის როლი, საუბრის სტილი, წყაროები და პასუხის პარამეტრები.",
      },
      { property: "og:title", content: "ასისტენტის რედაქტირება — Axiom AI Studio" },
      { property: "og:description", content: "ასისტენტის ყველა შენახული პარამეტრის რედაქტირება." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: EditAssistantPage,
});

function EditAssistantPage() {
  const { t } = useLanguage();
  const { assistantId } = Route.useParams();
  const search = Route.useSearch();
  const { workspace } = useWorkspace();
  const { data, isLoading } = useQuery({
    queryKey: ["assistants", workspace.id],
    queryFn: () => listAssistants({ data: { workspaceId: workspace.id } }),
  });
  const assistant = data?.find((item) => item.id === assistantId);
  return (
    <>
      <PageHeader title={assistant?.name ?? t("common.edit")} subtitle={t("builder.subtitle")} />
      {isLoading ? (
        <Skeleton className="h-[560px]" />
      ) : assistant ? (
        <AssistantBuilder
          key={assistant.id}
          existing={assistant}
          initialStep={search.step === "knowledge" ? 2 : 0}
        />
      ) : (
        <p className="text-sm text-muted-foreground">{t("error.notFound")}</p>
      )}
    </>
  );
}
