import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { BrandMark } from "@/components/brand-mark";
import { LanguageToggle } from "@/components/language-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useLanguage } from "@/components/language-provider";
import { authErrorKey } from "@/lib/auth-errors";
import { acceptsNewPassword, MIN_PASSWORD_LENGTH } from "@/lib/password-policy";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "შესვლა და რეგისტრაცია — Axiom AI Studio" },
      {
        name: "description",
        content: "შედი ანგარიშში ან შექმენი ახალი, რომ მართო ასისტენტები და მათი ცოდნის წყაროები.",
      },
      { property: "og:title", content: "შესვლა და რეგისტრაცია — Axiom AI Studio" },
      {
        property: "og:description",
        content: "ასისტენტებისა და მათი ცოდნის წყაროების სამუშაო სივრცე.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [registered, setRegistered] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (mode === "signup" && !acceptsNewPassword(password)) {
      toast.error(t("auth.passwordHint"));
      return;
    }
    setLoading(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName }, emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        setRegistered(true);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        await navigate({ to: "/dashboard" });
      }
    } catch (error) {
      toast.error(t(authErrorKey(error)));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[0.95fr_1.05fr]">
      <section className="surface-grid relative hidden overflow-hidden border-r border-border p-12 lg:flex lg:flex-col lg:justify-between">
        <Link to="/">
          <BrandMark />
        </Link>
        <div className="relative max-w-xl">
          <h2 className="text-balance text-5xl font-semibold leading-tight tracking-[-0.05em]">
            {t("brand.tagline")}
          </h2>
        </div>
        <p className="max-w-md text-[10px] leading-5 text-muted-foreground">
          {t("common.independent")}
        </p>
      </section>
      <section className="relative flex min-h-screen items-center justify-center px-5 py-24 sm:px-10">
        <div className="absolute left-5 top-5 flex items-center gap-2 lg:left-8 lg:top-8">
          <Button asChild variant="ghost" size="sm">
            <Link to="/">
              <ArrowLeft />
              Axiom
            </Link>
          </Button>
        </div>
        <div className="absolute right-5 top-5 lg:right-8 lg:top-8">
          <LanguageToggle compact />
        </div>
        <div className="w-full max-w-md page-enter">
          {registered ? (
            <div className="rounded-2xl border border-border bg-card p-8 text-center">
              <span className="mx-auto grid size-12 place-items-center rounded-full bg-success/10 text-success">
                <CheckCircle2 />
              </span>
              <h1 className="mt-6 text-2xl font-semibold tracking-tight">{t("auth.checkEmail")}</h1>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                {t("auth.checkEmailText")}
              </p>
              <Button
                className="mt-7 w-full"
                onClick={() => {
                  setRegistered(false);
                  setMode("signin");
                }}
              >
                {t("auth.signin")}
                <ArrowRight />
              </Button>
            </div>
          ) : (
            <>
              <h1 className="text-3xl font-semibold tracking-[-0.04em]">
                {mode === "signin" ? t("auth.welcome") : t("auth.createTitle")}
              </h1>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                {mode === "signin" ? t("auth.subtitle") : t("auth.createSubtitle")}
              </p>
              <Tabs
                value={mode}
                onValueChange={(value) => setMode(value as "signin" | "signup")}
                className="mt-8"
              >
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="signin">{t("auth.signin")}</TabsTrigger>
                  <TabsTrigger value="signup">{t("auth.signup")}</TabsTrigger>
                </TabsList>
                <TabsContent value={mode} className="mt-6">
                  <form onSubmit={submit} className="space-y-5">
                    {mode === "signup" && (
                      <div className="space-y-2">
                        <Label htmlFor="fullName">{t("auth.fullName")}</Label>
                        <Input
                          id="fullName"
                          value={fullName}
                          onChange={(event) => setFullName(event.target.value)}
                          placeholder={t("auth.fullNamePlaceholder")}
                          autoComplete="name"
                          required
                          minLength={2}
                        />
                      </div>
                    )}
                    <div className="space-y-2">
                      <Label htmlFor="email">{t("auth.email")}</Label>
                      <Input
                        id="email"
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        placeholder={t("auth.emailPlaceholder")}
                        autoComplete="email"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="password">{t("auth.password")}</Label>
                        {mode === "signin" && (
                          <Link
                            to="/forgot-password"
                            className="text-[11px] text-primary hover:underline"
                          >
                            {t("auth.forgot")}
                          </Link>
                        )}
                      </div>
                      <div className="relative">
                        <Input
                          id="password"
                          type={showPassword ? "text" : "password"}
                          value={password}
                          onChange={(event) => setPassword(event.target.value)}
                          placeholder={
                            mode === "signup" ? t("auth.passwordHint") : t("auth.password")
                          }
                          autoComplete={mode === "signin" ? "current-password" : "new-password"}
                          required
                          minLength={mode === "signup" ? MIN_PASSWORD_LENGTH : 1}
                          className="pr-10"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((value) => !value)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                          aria-label={
                            showPassword ? t("auth.hidePassword") : t("auth.showPassword")
                          }
                          title={showPassword ? t("auth.hidePassword") : t("auth.showPassword")}
                        >
                          {showPassword ? (
                            <EyeOff className="size-4" />
                          ) : (
                            <Eye className="size-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    <Button type="submit" className="h-11 w-full" disabled={loading}>
                      {loading
                        ? t("common.loading")
                        : mode === "signin"
                          ? t("auth.signinAction")
                          : t("auth.signupAction")}
                      <ArrowRight />
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
