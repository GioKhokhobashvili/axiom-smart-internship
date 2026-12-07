import { createFileRoute } from "@tanstack/react-router";
import { PublicHeader } from "@/components/public-header";
import {
  RobotStudio,
  type RobotSendInput,
  type RobotSendResult,
} from "@/components/robot/robot-studio";
import { useLanguage } from "@/components/language-provider";

export const Route = createFileRoute("/demo")({
  head: () => ({
    meta: [
      { title: "ჰკითხე ნინოს — Axiom AI Studio" },
      {
        name: "description",
        content:
          "ჰკითხე ნინოს, გამოგონილი Grand Hotel-ის ვირტუალურ კონსიერჟს, ქართულად, ინგლისურად ან რუსულად — რეგისტრაციის გარეშე.",
      },
      { property: "og:title", content: "ჰკითხე ნინოს — Axiom AI Studio" },
      {
        property: "og:description",
        content:
          "დაწერე კითხვა ან ჩაწერე ხმით და ნახე, სასტუმროს გზამკვლევის რომელ მონაკვეთს ეყრდნობა პასუხი.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DemoPage,
});

async function sendDemoMessage(input: RobotSendInput): Promise<RobotSendResult> {
  const response = await fetch("/api/public/demo-chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: input.message, sessionId: input.sessionId }),
  });
  const data = (await response.json()) as {
    error?: string;
    message?: { id: string; content: string };
    sources?: RobotSendResult["sources"];
    responseTimeMs?: number;
    tokens?: number;
  };
  if (!response.ok || !data.message) throw new Error(data.error ?? "AI_UNAVAILABLE");
  return {
    id: data.message.id,
    content: data.message.content,
    sources: data.sources ?? [],
    responseTimeMs: data.responseTimeMs ?? 0,
    tokens: data.tokens ?? 0,
  };
}

function DemoPage() {
  const { t } = useLanguage();
  return (
    <div className="min-h-screen bg-background pt-18">
      <PublicHeader />
      <main className="mx-auto max-w-[1320px] px-4 py-8 sm:px-8 sm:py-12">
        <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">
              {t("demo.title")}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
              {t("demo.intro")}
            </p>
          </div>
          <span className="w-fit rounded-full border border-border bg-panel px-3 py-1.5 text-[10px] text-muted-foreground">
            {t("common.demoLabel")}
          </span>
        </div>
        <RobotStudio demo onSend={sendDemoMessage} />
        <p className="mx-auto mt-6 max-w-3xl text-center text-[10px] leading-5 text-muted-foreground">
          {t("common.independent")}
        </p>
      </main>
    </div>
  );
}
