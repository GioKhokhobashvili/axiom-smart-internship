import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowLeft, MailCheck } from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/brand-mark";
import { LanguageToggle } from "@/components/language-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/components/language-provider";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: "პაროლის აღდგენა — Axiom AI Studio" },
      { name: "description", content: "Axiom AI Studio ანგარიშის პაროლის უსაფრთხო აღდგენა." },
      { property: "og:title", content: "პაროლის აღდგენა — Axiom AI Studio" },
      { property: "og:description", content: "მიიღე ახალი პაროლის დასაყენებელი ბმული." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const { t } = useLanguage();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (error) {
      toast.error(t("error.generic"));
      return;
    }
    setSent(true);
  }

  return (
    <main className="surface-grid relative flex min-h-screen items-center justify-center bg-background px-5 py-20">
      <div className="absolute left-5 top-5">
        <Link to="/">
          <BrandMark />
        </Link>
      </div>
      <div className="absolute right-5 top-5">
        <LanguageToggle compact />
      </div>
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-7 shadow-2xl shadow-primary/5 sm:p-9">
        {sent ? (
          <div className="text-center">
            <MailCheck className="mx-auto size-10 text-success" />
            <h1 className="mt-5 text-2xl font-semibold">{t("auth.checkEmail")}</h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{t("auth.resetSent")}</p>
          </div>
        ) : (
          <>
            <h1 className="text-3xl font-semibold tracking-tight">{t("auth.resetTitle")}</h1>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">{t("auth.resetText")}</p>
            <form onSubmit={submit} className="mt-7 space-y-5">
              <div className="space-y-2">
                <Label htmlFor="reset-email">{t("auth.email")}</Label>
                <Input
                  id="reset-email"
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={t("auth.emailPlaceholder")}
                />
              </div>
              <Button className="w-full" disabled={loading}>
                {loading ? t("common.loading") : t("auth.resetAction")}
              </Button>
            </form>
          </>
        )}
        <Button asChild variant="ghost" className="mt-6 w-full">
          <Link to="/auth">
            <ArrowLeft />
            {t("auth.signin")}
          </Link>
        </Button>
      </div>
    </main>
  );
}
