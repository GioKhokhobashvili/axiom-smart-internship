import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
import { useWorkspace } from "@/components/app/workspace-provider";
import { LanguageToggle } from "@/components/language-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/components/language-provider";
import {
  getWorkspaceBootstrap,
  updateProfile,
  updateWorkspaceSettings,
} from "@/lib/workspace.functions";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "პარამეტრები — Axiom AI Studio" },
      {
        name: "description",
        content: "შეცვალე პროფილის მონაცემები, სამუშაო სივრცის სახელი, ინტერფეისის ენა და თემა.",
      },
      { property: "og:title", content: "პარამეტრები — Axiom AI Studio" },
      { property: "og:description", content: "პროფილისა და სამუშაო სივრცის პარამეტრები." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const { t, language } = useLanguage();
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  const { data } = useQuery({
    queryKey: ["workspace-bootstrap"],
    queryFn: () => getWorkspaceBootstrap(),
  });
  const [fullName, setFullName] = useState<string | null>(null);
  const [workspaceName, setWorkspaceName] = useState<string | null>(null);
  const [retention, setRetention] = useState<number | null>(null);
  async function saveAll() {
    try {
      await Promise.all([
        updateProfile({ data: { fullName: fullName ?? data?.profile.full_name ?? "", language } }),
        updateWorkspaceSettings({
          data: {
            workspaceId: workspace.id,
            name: workspaceName ?? workspace.name,
            industry: workspace.industry as "hotel",
            dataRetentionDays: retention ?? workspace.data_retention_days,
          },
        }),
      ]);
      await queryClient.invalidateQueries({ queryKey: ["workspace-bootstrap"] });
      toast.success(t("settings.saved"));
    } catch {
      toast.error(t("error.generic"));
    }
  }
  return (
    <>
      <PageHeader
        title={t("settings.title")}
        subtitle={t("settings.subtitle")}
        actions={
          <Button onClick={() => void saveAll()}>
            <Save />
            {t("common.save")}
          </Button>
        }
      />
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-sm font-semibold">{t("settings.profile")}</h2>
          <div className="mt-5 space-y-2">
            <Label>{t("auth.fullName")}</Label>
            <Input
              value={fullName ?? data?.profile.full_name ?? ""}
              onChange={(event) => setFullName(event.target.value)}
              minLength={2}
            />
          </div>
          <p className="mt-3 text-[10px] text-muted-foreground">{data?.profile.id}</p>
        </section>
        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-sm font-semibold">{t("settings.preferences")}</h2>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
            <span className="text-xs">{t("common.language")}</span>
            <LanguageToggle />
          </div>
          <div className="mt-4 flex items-center justify-between">
            <span className="text-xs">{t("common.theme")}</span>
            <ThemeToggle />
          </div>
        </section>
        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-sm font-semibold">{t("settings.workspace")}</h2>
          <div className="mt-5 space-y-2">
            <Label>{t("workspace.name")}</Label>
            <Input
              value={workspaceName ?? workspace.name}
              onChange={(event) => setWorkspaceName(event.target.value)}
            />
          </div>
          <div className="mt-4 space-y-2">
            <Label>{t("settings.retention")}</Label>
            <Input
              type="number"
              min={7}
              max={365}
              value={retention ?? workspace.data_retention_days}
              onChange={(event) => setRetention(Number(event.target.value))}
            />
          </div>
        </section>
        <section className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-sm font-semibold">{t("settings.access")}</h2>
          <p className="mt-4 text-xs leading-6 text-muted-foreground">{t("settings.accessText")}</p>
        </section>
      </div>
    </>
  );
}
