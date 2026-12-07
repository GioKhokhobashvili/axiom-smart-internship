import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { Bot } from "lucide-react";
import { LanguageToggle } from "@/components/language-toggle";
import { useLanguage } from "@/components/language-provider";
import { RobotStudio, type RobotSendResult } from "@/components/robot/robot-studio";
import { getCustomerAssistant } from "@/lib/customer-chat.functions";

const assistantQuery = (token: string) =>
  queryOptions({
    queryKey: ["customer-assistant", token],
    queryFn: () => getCustomerAssistant({ data: { token } }),
    staleTime: 0,
  });
export const Route = createFileRoute("/chat/$token")({
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(assistantQuery(params.token)),
  head: ({ loaderData }) => {
    const title = `${loaderData?.name ?? "ასისტენტთან საუბარი"} — Axiom Smart Internship`;
    const description =
      "ესაუბრე ბიზნესის ასისტენტს ქართულად, ინგლისურად ან რუსულად, ტექსტით ან ხმით — რეგისტრაციის გარეშე.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "robots", content: "noindex" },
      ],
    };
  },
  component: CustomerChat,
});

function CustomerChat() {
  const { token } = Route.useParams();
  const { data: assistant } = useSuspenseQuery(assistantQuery(token));
  const { t } = useLanguage();
  return (
    <div className="customer-page min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Bot className="size-6 shrink-0 text-primary" />
            <span className="truncate font-semibold">{assistant?.name ?? t("share.chat")}</span>
          </div>
          <LanguageToggle compact />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-3 py-3 sm:px-8 sm:py-6">
        {assistant ? (
          <RobotStudio
            key={token}
            assistants={[assistant]}
            defaultAssistantId={assistant.id}
            publicChat={{ token }}
            onSend={async (input): Promise<RobotSendResult> => {
              const response = await fetch("/api/public/customer-chat", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token, message: input.message, sessionId: input.sessionId }),
              });
              const result = (await response.json()) as {
                error?: string;
                message?: { id: string; content: string };
                sources?: RobotSendResult["sources"];
                tokens?: number;
                responseTimeMs?: number;
              };
              if (!response.ok || !result.message)
                throw new Error(result.error ?? "AI_UNAVAILABLE");
              return {
                ...result.message,
                sources: result.sources ?? [],
                tokens: result.tokens ?? 0,
                responseTimeMs: result.responseTimeMs ?? 0,
              };
            }}
          />
        ) : (
          <div className="py-20 text-center">
            <Bot className="mx-auto mb-5 size-12 text-muted-foreground" />
            <h1 className="text-2xl font-semibold">{t("share.unavailable")}</h1>
            <p className="mt-3 text-sm text-muted-foreground">{t("share.unavailableText")}</p>
          </div>
        )}
        {assistant && (
          <p className="mt-4 text-center text-xs text-muted-foreground">
            {t("share.customerNotice")}
          </p>
        )}
      </main>
    </div>
  );
}
