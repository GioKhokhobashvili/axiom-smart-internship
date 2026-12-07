import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Building2, Check } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { BrandMark } from "@/components/brand-mark";
import { LanguageToggle } from "@/components/language-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/components/language-provider";
import { createWorkspace } from "@/lib/workspace.functions";
import { cn } from "@/lib/utils";

const industries = [
  "hotel",
  "restaurant",
  "retail",
  "healthcare",
  "education",
  "office",
  "other",
] as const;

export function WorkspaceOnboarding() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState<(typeof industries)[number]>("hotel");
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    try {
      await createWorkspace({ data: { name, industry } });
      await queryClient.invalidateQueries({ queryKey: ["workspace-bootstrap"] });
      toast.success(t("workspace.created"));
    } catch {
      toast.error(t("error.generic"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="surface-grid min-h-screen bg-background px-5 py-10">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
        <Link to="/" aria-label={t("nav.home")} title={t("nav.home")}>
          <BrandMark />
        </Link>
        <LanguageToggle compact />
      </div>
      <div className="mx-auto mt-16 grid max-w-5xl gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:items-start">
        <div>
          <h1 className="text-balance text-4xl font-semibold leading-tight tracking-[-0.045em]">
            {t("workspace.title")}
          </h1>
          <p className="mt-5 text-sm leading-7 text-muted-foreground">{t("workspace.subtitle")}</p>
          <div className="mt-8 hidden items-center gap-3 text-xs text-muted-foreground lg:flex">
            <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary">
              <Building2 className="size-4" />
            </span>
            {t("workspace.note")}
          </div>
        </div>
        <form
          onSubmit={submit}
          className="rounded-2xl border border-border bg-card p-6 shadow-2xl shadow-primary/5 sm:p-8"
        >
          <div className="space-y-2">
            <Label htmlFor="workspace-name">{t("workspace.name")}</Label>
            <Input
              id="workspace-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={t("workspace.namePlaceholder")}
              required
              minLength={2}
              maxLength={80}
            />
          </div>
          <fieldset className="mt-7">
            <legend className="text-sm font-medium">{t("workspace.industry")}</legend>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {industries.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setIndustry(item)}
                  className={cn(
                    "relative rounded-xl border px-3 py-3 text-left text-xs transition-all",
                    industry === item
                      ? "border-primary bg-primary/10 text-foreground"
                      : "border-border bg-background text-muted-foreground hover:border-primary/30",
                  )}
                >
                  {industry === item && (
                    <Check className="absolute right-2 top-2 size-3 text-primary" />
                  )}
                  {t(`workspace.${item}`)}
                </button>
              ))}
            </div>
          </fieldset>
          <Button
            type="submit"
            className="mt-8 h-11 w-full"
            disabled={loading || name.trim().length < 2}
          >
            {loading ? t("common.loading") : t("workspace.create")}
            <ArrowRight />
          </Button>
        </form>
      </div>
    </main>
  );
}
