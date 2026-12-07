import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ArrowRight, BookOpen } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { useWorkspace } from "@/components/app/workspace-provider";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLanguage } from "@/components/language-provider";
import { getDashboardAnalytics } from "@/lib/analytics.functions";
import { formatSeconds } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/analytics")({
  head: () => ({
    meta: [
      { title: "ანალიტიკა — Axiom AI Studio" },
      {
        name: "description",
        content:
          "ნახე, რა კითხვებს სვამენ მომხმარებლები და სად სჭირდება ასისტენტს დამატებითი ინფორმაცია.",
      },
      { property: "og:title", content: "ანალიტიკა — Axiom AI Studio" },
      {
        property: "og:description",
        content: "ასისტენტების შედარება და კითხვები, რომლებზეც წყარო ვერ მოიძებნა.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const { t, language } = useLanguage();
  const { workspace } = useWorkspace();
  const { data, isLoading } = useQuery({
    queryKey: ["analytics", workspace.id],
    queryFn: () => getDashboardAnalytics({ data: { workspaceId: workspace.id } }),
  });
  if (isLoading) return <Skeleton className="h-[700px]" />;
  return (
    <>
      <PageHeader title={t("analytics.title")} subtitle={t("analytics.subtitle")} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          [t("overview.totalConversations"), data?.totals.conversations ?? 0],
          [
            t("overview.avgResponse"),
            data?.totals.avgResponseMs ? formatSeconds(language, data.totals.avgResponseMs) : "—",
          ],
          [t("overview.tokens"), new Intl.NumberFormat().format(data?.totals.tokens ?? 0)],
          [
            t("overview.satisfaction"),
            data?.totals.satisfaction ? `${data.totals.satisfaction}%` : "—",
          ],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-border bg-card p-5">
            <p className="text-[10px] text-muted-foreground">{label}</p>
            <p className="mt-4 text-2xl font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-sm font-semibold">{t("analytics.volume")}</h2>
          <div className="mt-6 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.volume ?? []}>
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
                    fontSize: 11,
                  }}
                />
                <Bar
                  dataKey="conversations"
                  name={t("conversations.title")}
                  fill="var(--primary)"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-sm font-semibold">{t("analytics.performance")}</h2>
          <div className="mt-5 space-y-3">
            {data?.performance.length ? (
              data.performance.map((assistant) => (
                <div key={assistant.id} className="rounded-lg bg-panel p-4">
                  <div className="flex items-center justify-between gap-3">
                    <p className="truncate text-xs font-medium">{assistant.name}</p>
                    <span className="text-[10px] text-muted-foreground">
                      {assistant.conversations} {t("analytics.conversationsUnit")}
                    </span>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${Math.min(100, assistant.conversations * 10)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-[9px] text-muted-foreground">
                    {assistant.avgResponseMs
                      ? `${t("overview.avgResponse")}: ${formatSeconds(language, assistant.avgResponseMs)}`
                      : "—"}
                  </p>
                </div>
              ))
            ) : (
              <p className="text-xs text-muted-foreground">{t("overview.empty")}</p>
            )}
          </div>
        </section>
      </div>
      <section className="mt-4 rounded-xl border border-border bg-card p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold">{t("analytics.gaps")}</h2>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              {t("analytics.gapsText")}
            </p>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link to="/knowledge">
              <BookOpen />
              {t("analytics.improve")}
            </Link>
          </Button>
        </div>
        <div className="mt-5 space-y-2">
          {data?.gaps.length ? (
            data.gaps.map((gap) => (
              <div
                key={gap.id}
                className="flex items-center gap-3 rounded-lg border border-border bg-panel p-4"
              >
                <span className="size-2 shrink-0 rounded-full bg-warning" />
                <p className="flex-1 text-xs leading-5">{gap.question}</p>
                <span className="text-[9px] text-muted-foreground">
                  {new Date(gap.createdAt).toLocaleDateString()}
                </span>
              </div>
            ))
          ) : (
            <p className="py-8 text-center text-xs text-muted-foreground">
              {t("analytics.noGaps")}
            </p>
          )}
        </div>
      </section>
    </>
  );
}
