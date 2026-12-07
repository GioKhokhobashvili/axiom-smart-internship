import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BookOpen } from "lucide-react";
import { z } from "zod";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { useWorkspace } from "@/components/app/workspace-provider";
import { KnowledgePanel } from "@/components/knowledge/knowledge-panel";
import { useLanguage } from "@/components/language-provider";
import { listAssistants } from "@/lib/assistant.functions";

export const Route = createFileRoute("/_authenticated/knowledge")({
  validateSearch: z.object({ assistant: z.string().uuid().optional() }),
  head: () => ({
    meta: [
      { title: "ცოდნის ბაზა — Axiom AI Studio" },
      {
        name: "description",
        content: "დაამატე ინფორმაცია, რომელსაც ასისტენტი პასუხის დროს დაეყრდნობა.",
      },
      { property: "og:title", content: "ცოდნის ბაზა — Axiom AI Studio" },
      {
        property: "og:description",
        content: "ატვირთე PDF, TXT ან CSV ფაილი, ჩაწერე ტექსტი ან მიუთითე საჯარო ვებგვერდი.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: KnowledgePage,
});

function KnowledgePage() {
  const { t } = useLanguage();
  const { workspace } = useWorkspace();
  const search = Route.useSearch();
  const { data: assistants } = useQuery({
    queryKey: ["assistants", workspace.id],
    queryFn: () => listAssistants({ data: { workspaceId: workspace.id } }),
  });
  const [selectedId, setSelectedId] = useState(search.assistant ?? "");
  const assistantId = selectedId || assistants?.[0]?.id || "";

  return (
    <>
      <PageHeader
        title={t("knowledge.title")}
        subtitle={t("knowledge.subtitle")}
        actions={
          assistants && assistants.length > 0 ? (
            <select
              value={assistantId}
              onChange={(event) => setSelectedId(event.target.value)}
              className="h-9 max-w-64 rounded-lg border border-input bg-card px-3 text-xs"
              aria-label={t("knowledge.assistant")}
            >
              {assistants.map((assistant) => (
                <option key={assistant.id} value={assistant.id}>
                  {assistant.name}
                </option>
              ))}
            </select>
          ) : undefined
        }
      />
      {!assistants?.length ? (
        <EmptyState
          icon={BookOpen}
          title={t("playground.empty")}
          text={t("playground.emptyText")}
        />
      ) : (
        <KnowledgePanel key={assistantId} workspaceId={workspace.id} assistantId={assistantId} />
      )}
    </>
  );
}
