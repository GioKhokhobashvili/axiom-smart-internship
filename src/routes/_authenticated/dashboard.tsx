import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUpRight,
  Bot,
  Boxes,
  CircleDollarSign,
  Clock3,
  Coins,
  MessageSquare,
  Plus,
  Smile,
  UploadCloud,
} from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { useWorkspace } from "@/components/app/workspace-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/components/language-provider";
import { getDashboardAnalytics } from "@/lib/analytics.functions";
import { formatSeconds, type TranslationKey } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "მიმოხილვა — Axiom AI Studio" },
      {
        name: "description",
        content: "ასისტენტების საუბრების, პასუხის დროისა და ხშირი კითხვების მიმოხილვა.",
      },
      { property: "og:title", content: "მიმოხილვა — Axiom AI Studio" },
      {
        property: "og:description",
        content: "სამუშაო სივრცის საუბრები, პასუხის დრო და AI-ის ხარჯის შეფასება.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DashboardPage,
});

function DashboardPage() {
  const { t, language } = useLanguage();
  const { workspace } = useWorkspace();
  const { data, isLoading } = useQuery({
    queryKey: ["analytics", workspace.id],
    queryFn: () => getDashboardAnalytics({ data: { workspaceId: workspace.id } }),
  });
  const totals = data?.totals;
  const metrics: { label: TranslationKey; value: string; icon: typeof Bot; note?: string }[] = [
    { label: "overview.totalAssistants", value: String(totals?.assistants ?? 0), icon: Bot },
    { label: "overview.activeDevices", value: String(totals?.devices ?? 0), icon: Boxes },
    {
      label: "overview.totalConversations",
      value: String(totals?.conversations ?? 0),
      icon: MessageSquare,
    },
    {
      label: "overview.avgResponse",
      value: totals?.avgResponseMs ? formatSeconds(language, totals.avgResponseMs) : "—",
      icon: Clock3,
      note: t("analytics.range"),
    },
    {
      label: "overview.tokens",
      value: new Intl.NumberFormat().format(totals?.tokens ?? 0),
      icon: Coins,
      note: t("analytics.range"),
    },
    {
      label: "overview.cost",
      value: `$${(totals?.cost ?? 0).toFixed(4)}`,
      icon: CircleDollarSign,
      note: t("overview.costNote"),
    },
    {
      label: "overview.satisfaction",
      value: totals?.satisfaction ? `${totals.satisfaction}%` : "—",
      icon: Smile,
    },
  ];
  const quick = [
    { label: "overview.createAssistant" as TranslationKey, to: "/assistants/new", icon: Plus },
    { label: "overview.uploadKnowledge" as TranslationKey, to: "/knowledge", icon: UploadCloud },
    { label: "overview.testAssistant" as TranslationKey, to: "/playground", icon: MessageSquare },
    { label: "overview.connectDevice" as TranslationKey, to: "/devices", icon: Boxes },
  ];
  return (
    <>
      <PageHeader
        eyebrow={workspace.name}
        title={t("overview.title")}
        subtitle={t("overview.subtitle")}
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
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 7 }, (_, index) => (
            <Skeleton key={index} className="h-32" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {metrics.map((metric, index) => (
              <article
                key={metric.label}
                className={
                  index === 0
                    ? "rounded-xl border border-primary/25 bg-primary/5 p-5"
                    : "rounded-xl border border-border bg-card p-5"
                }
              >
                <div className="flex items-center justify-between">
                  <p className="text-[10px] font-medium text-muted-foreground">{t(metric.label)}</p>
                  <metric.icon className="size-4 text-primary" />
                </div>
                <p className="mt-5 text-2xl font-semibold tracking-[-0.04em] tabular-nums">
                  {metric.value}
                </p>
                {metric.note && (
                  <p className="mt-2 text-[10px] leading-4 text-muted-foreground">{metric.note}</p>
                )}
              </article>
            ))}
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-[1.5fr_0.8fr]">
            <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">{t("overview.volume")}</h2>
                <span className="text-[10px] text-muted-foreground">{t("overview.last14")}</span>
              </div>
              <div className="mt-6 h-64">
                {totals?.conversations ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data?.volume ?? []}>
                      <defs>
                        <linearGradient id="volume" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--primary)" stopOpacity={0.3} />
                          <stop offset="100%" stopColor="var(--primary)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="var(--border)" />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: "var(--muted-foreground)", fontSize: 9 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: "var(--muted-foreground)", fontSize: 9 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          background: "var(--popover)",
                          border: "1px solid var(--border)",
                          borderRadius: 10,
                          color: "var(--foreground)",
                          fontSize: 11,
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="conversations"
                        name={t("conversations.title")}
                        stroke="var(--primary)"
                        fill="url(#volume)"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex h-full items-center justify-center text-center text-xs text-muted-foreground">
                    {t("overview.empty")}
                  </div>
                )}
              </div>
            </section>
            <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
              <h2 className="text-sm font-semibold">{t("overview.quick")}</h2>
              <div className="mt-4 space-y-2">
                {quick.map((item) => (
                  <Link
                    key={item.to}
                    to={item.to}
                    className="flex items-center gap-3 rounded-lg border border-border bg-panel p-3 text-xs font-medium transition-colors hover:border-primary/30 hover:text-primary"
                  >
                    <span className="grid size-8 place-items-center rounded-lg bg-background">
                      <item.icon className="size-4" />
                    </span>
                    {t(item.label)}
                    <ArrowUpRight className="ml-auto size-3.5" />
                  </Link>
                ))}
              </div>
            </section>
          </div>
          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
              <h2 className="text-sm font-semibold">{t("overview.recent")}</h2>
              <div className="mt-4 divide-y divide-border">
                {data?.recent.length ? (
                  data.recent.map((conversation) => (
                    <Link
                      to="/conversations"
                      key={conversation.id}
                      className="flex items-center gap-3 py-3"
                    >
                      <span className="grid size-8 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                        <MessageSquare className="size-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium">{conversation.title}</p>
                        <p className="mt-1 text-[9px] text-muted-foreground">
                          {conversation.assistantName} ·{" "}
                          {new Date(conversation.started_at).toLocaleDateString()}
                        </p>
                      </div>
                      <ArrowUpRight className="size-3.5 text-muted-foreground" />
                    </Link>
                  ))
                ) : (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    {t("conversations.emptyText")}
                  </p>
                )}
              </div>
            </section>
            <section className="rounded-xl border border-border bg-card p-5 sm:p-6">
              <h2 className="text-sm font-semibold">{t("overview.frequent")}</h2>
              <div className="mt-4 space-y-2">
                {data?.frequentQuestions.length ? (
                  data.frequentQuestions.map((item) => (
                    <div
                      key={item.question}
                      className="flex items-center gap-3 rounded-lg bg-panel p-3"
                    >
                      <span className="grid size-6 place-items-center rounded-md bg-secondary font-mono text-[9px] text-primary">
                        {item.count}
                      </span>
                      <p className="line-clamp-2 text-xs leading-5 text-muted-foreground">
                        {item.question}
                      </p>
                    </div>
                  ))
                ) : (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    {t("overview.empty")}
                  </p>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
