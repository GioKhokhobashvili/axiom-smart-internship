import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Boxes, Copy, Cpu, Plus, RefreshCw, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/app/page-header";
import { EmptyState } from "@/components/app/empty-state";
import { useWorkspace } from "@/components/app/workspace-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/components/language-provider";
import { listAssistants } from "@/lib/assistant.functions";
import {
  listDevices,
  registerDevice,
  revokeDevice,
  testDeviceConnection,
} from "@/lib/device.functions";
import { cn } from "@/lib/utils";
import type { TranslationKey } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/devices")({
  head: () => ({
    meta: [
      { title: "მოწყობილობები — Axiom AI Studio" },
      {
        name: "description",
        content: "დაამატე მოწყობილობის ჩანაწერი, აირჩიე ასისტენტი და გამოცადე კავშირი სიმულაციაში.",
      },
      { property: "og:title", content: "მოწყობილობები — Axiom AI Studio" },
      { property: "og:description", content: "მოწყობილობის ჩანაწერები და კავშირის სიმულაცია." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DevicesPage,
});

function DevicesPage() {
  const { t } = useLanguage();
  const { workspace } = useWorkspace();
  const queryClient = useQueryClient();
  const { data: devices } = useQuery({
    queryKey: ["devices", workspace.id],
    queryFn: () => listDevices({ data: { workspaceId: workspace.id } }),
  });
  const { data: assistants } = useQuery({
    queryKey: ["assistants", workspace.id],
    queryFn: () => listAssistants({ data: { workspaceId: workspace.id } }),
  });
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [type, setType] = useState("reception_robot");
  const [assistantId, setAssistantId] = useState("");
  const [credential, setCredential] = useState<{ key: string; uid: string } | null>(null);
  const deviceTypes = [
    "reception_robot",
    "retail_robot",
    "education_robot",
    "smart_speaker",
    "iot",
    "website_widget",
    "mobile_app",
  ] as const;
  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["devices", workspace.id] });
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    try {
      const result = await registerDevice({
        data: {
          workspaceId: workspace.id,
          name,
          deviceType: type as "reception_robot",
          assistantId: assistantId || undefined,
        },
      });
      setCredential({ key: result.credential, uid: result.device_uid });
      setName("");
      setFormOpen(false);
      await refresh();
      toast.success(t("devices.created"));
    } catch {
      toast.error(t("error.generic"));
    }
  }
  return (
    <>
      <PageHeader
        title={t("devices.title")}
        subtitle={t("devices.subtitle")}
        actions={
          <Button onClick={() => setFormOpen((value) => !value)}>
            <Plus />
            {t("devices.add")}
          </Button>
        }
      />
      <p className="mb-5 rounded-lg border border-warning/20 bg-warning/5 px-4 py-3 text-[11px] text-muted-foreground">
        {t("devices.notice")}
      </p>
      {credential && (
        <div className="mb-5 rounded-xl border border-primary/30 bg-primary/5 p-5">
          <p className="text-xs font-semibold text-primary">{t("integrations.keyCreated")}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <code className="max-w-full overflow-auto rounded-lg bg-background px-3 py-2 text-[10px]">
              {credential.key}
            </code>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                void navigator.clipboard.writeText(credential.key);
                toast.success(t("common.copied"));
              }}
            >
              <Copy />
              {t("common.copy")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setCredential(null)}>
              {t("common.close")}
            </Button>
          </div>
          <p className="mt-2 font-mono text-[9px] text-muted-foreground">{credential.uid}</p>
        </div>
      )}
      {formOpen && (
        <form
          onSubmit={submit}
          className="mb-6 grid gap-4 rounded-xl border border-border bg-card p-5 sm:grid-cols-3"
        >
          <div className="space-y-2">
            <Label>{t("devices.name")}</Label>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              minLength={2}
            />
          </div>
          <div className="space-y-2">
            <Label>{t("devices.type")}</Label>
            <select
              value={type}
              onChange={(event) => setType(event.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs"
            >
              {deviceTypes.map((value) => (
                <option key={value} value={value}>
                  {t(`deviceType.${value}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label>{t("devices.assign")}</Label>
            <select
              value={assistantId}
              onChange={(event) => setAssistantId(event.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs"
            >
              <option value="">{t("common.none")}</option>
              {assistants?.map((assistant) => (
                <option key={assistant.id} value={assistant.id}>
                  {assistant.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex gap-2 sm:col-span-3">
            <Button type="submit">{t("common.create")}</Button>
            <Button type="button" variant="ghost" onClick={() => setFormOpen(false)}>
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      )}
      {!devices?.length ? (
        <EmptyState
          icon={Boxes}
          title={t("devices.empty")}
          text={t("devices.emptyText")}
          action={
            <Button onClick={() => setFormOpen(true)}>
              <Plus />
              {t("devices.add")}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {devices.map((device) => (
            <article key={device.id} className="rounded-xl border border-border bg-card p-5">
              <div className="flex items-start justify-between">
                <span className="grid size-10 place-items-center rounded-xl bg-primary/10 text-primary">
                  <Cpu />
                </span>
                <span
                  className={cn(
                    "rounded-full px-2 py-1 text-[9px]",
                    device.connection_status === "revoked"
                      ? "bg-destructive/10 text-destructive"
                      : "bg-success/10 text-success",
                  )}
                >
                  {t(`common.${device.connection_status}` as TranslationKey)}
                </span>
              </div>
              <h2 className="mt-4 text-sm font-semibold">{device.name}</h2>
              <p className="mt-1 text-[10px] text-muted-foreground">
                {deviceTypes.some((value) => value === device.device_type)
                  ? t(`deviceType.${device.device_type}` as TranslationKey)
                  : device.device_type}
              </p>
              <code className="mt-4 block rounded-lg bg-panel px-3 py-2 font-mono text-[10px] text-muted-foreground">
                {device.device_uid}
              </code>
              <p className="mt-3 text-[9px] text-muted-foreground">
                {t("devices.lastActivity")}:{" "}
                {device.last_activity_at ? new Date(device.last_activity_at).toLocaleString() : "—"}
              </p>
              {device.connection_status !== "revoked" && (
                <div className="mt-4 flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void testDeviceConnection({ data: { deviceId: device.id } }).then(
                        async () => {
                          await refresh();
                          toast.success(t("devices.tested"));
                        },
                      )
                    }
                  >
                    <RefreshCw />
                    {t("devices.test")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() =>
                      void revokeDevice({ data: { deviceId: device.id } }).then(refresh)
                    }
                  >
                    <ShieldOff />
                    {t("devices.revoke")}
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </>
  );
}
