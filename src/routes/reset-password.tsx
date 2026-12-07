import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { BrandMark } from "@/components/brand-mark";
import { LanguageToggle } from "@/components/language-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useLanguage } from "@/components/language-provider";
import { authErrorKey } from "@/lib/auth-errors";
import { acceptsNewPassword, MIN_PASSWORD_LENGTH } from "@/lib/password-policy";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "ახალი პაროლი — Axiom AI Studio" },
      { name: "description", content: "დააყენე Axiom AI Studio ანგარიშის ახალი პაროლი." },
      { property: "og:title", content: "ახალი პაროლი — Axiom AI Studio" },
      { property: "og:description", content: "ანგარიშის უსაფრთხო პაროლის განახლება." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { t } = useLanguage();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [valid, setValid] = useState(true);
  const [loading, setLoading] = useState(false);
  const [updated, setUpdated] = useState(false);

  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.includes("type=recovery")) setValid(false);
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password !== confirmation) {
      toast.error(t("auth.passwordMismatch"));
      return;
    }
    if (!acceptsNewPassword(password)) {
      toast.error(t("auth.passwordHint"));
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) {
      toast.error(
        t(authErrorKey(error) === "auth.weakPassword" ? "auth.weakPassword" : "error.generic"),
      );
      return;
    }
    setUpdated(true);
  }

  return (
    <main className="surface-grid relative flex min-h-screen items-center justify-center bg-background px-5">
      <div className="absolute left-5 top-5">
        <Link to="/">
          <BrandMark />
        </Link>
      </div>
      <div className="absolute right-5 top-5">
        <LanguageToggle compact />
      </div>
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8">
        <h1 className="text-2xl font-semibold tracking-tight">
          {updated ? t("auth.passwordUpdatedTitle") : t("auth.newPasswordTitle")}
        </h1>
        {!valid || updated ? (
          <>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              {updated ? t("auth.passwordUpdated") : t("auth.invalidRecovery")}
            </p>
            <Button asChild className="mt-7 w-full">
              <Link to="/auth">{t("auth.signin")}</Link>
            </Button>
          </>
        ) : (
          <form onSubmit={submit} className="mt-7 space-y-5">
            <div className="space-y-2">
              <Label htmlFor="new-password">{t("auth.newPassword")}</Label>
              <Input
                id="new-password"
                type="password"
                minLength={MIN_PASSWORD_LENGTH}
                placeholder={t("auth.passwordHint")}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">{t("auth.confirmPassword")}</Label>
              <Input
                id="confirm-password"
                type="password"
                minLength={MIN_PASSWORD_LENGTH}
                required
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
                autoComplete="new-password"
              />
            </div>
            <Button className="w-full" disabled={loading}>
              {loading ? t("common.loading") : t("auth.updatePassword")}
            </Button>
          </form>
        )}
      </div>
    </main>
  );
}
