import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bot, Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { RobotStudio, type RobotSendInput } from "@/components/robot/robot-studio";
import { useWorkspace } from "@/components/app/workspace-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/components/language-provider";
import { listAssistants } from "@/lib/assistant.functions";
import { sendWorkspaceMessage, submitMessageFeedback } from "@/lib/chat.functions";

export const Route = createFileRoute("/_authenticated/robot")({
  head: () => ({
    meta: [
      { title: "რობოტის სიმულატორი — Axiom AI Studio" },
      {
        name: "description",
        content: "აირჩიე ასისტენტი და გაესაუბრე ვირტუალურ რობოტს ტექსტით ან ხმით.",
      },
      { property: "og:title", content: "რობოტის სიმულატორი — Axiom AI Studio" },
      {
        property: "og:description",
        content: "ვირტუალური რობოტი პასუხობს შენი ასისტენტის წყაროების მიხედვით.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: RobotPage,
});

function RobotPage() {
  const { t } = useLanguage();
  const { workspace } = useWorkspace();
  const { data, isLoading } = useQuery({
    queryKey: ["assistants", workspace.id],
    queryFn: () => listAssistants({ data: { workspaceId: workspace.id } }),
  });
  async function send(input: RobotSendInput) {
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
  return (
    <>
      <PageHeader title={t("robot.title")} subtitle={t("robot.subtitle")} />
      <p className="mb-5 rounded-lg border border-warning/20 bg-warning/5 px-4 py-3 text-[11px] leading-5 text-muted-foreground">
        {t("robot.notice")}
      </p>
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
        <RobotStudio
          assistants={data}
          onSend={send}
          onFeedback={async (messageId, rating) => {
            await submitMessageFeedback({ data: { messageId, rating } });
          }}
        />
      )}
    </>
  );
}
