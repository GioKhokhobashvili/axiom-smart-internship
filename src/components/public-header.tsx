import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, LayoutDashboard } from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { LanguageToggle } from "@/components/language-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/components/language-provider";
import { supabase } from "@/integrations/supabase/client";

export function PublicHeader() {
  const { t } = useLanguage();
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setSignedIn(Boolean(data.user)));
  }, []);

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-border/60 bg-background/85 backdrop-blur-xl">
      <div className="mx-auto flex h-18 max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8">
        <Link to="/" aria-label="Axiom AI Studio" className="shrink-0">
          <BrandMark />
        </Link>
        <nav className="hidden items-center gap-7 lg:flex" aria-label={t("nav.main")}>
          <Link
            to="/"
            hash="product"
            className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("nav.product")}
          </Link>
          <Link
            to="/"
            hash="technology"
            className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("nav.technology")}
          </Link>
          <Link
            to="/demo"
            className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {t("nav.demo")}
          </Link>
        </nav>
        <div className="flex shrink-0 items-center gap-3">
          <LanguageToggle compact />
          <div className="hidden sm:block">
            <ThemeToggle />
          </div>
          <Button asChild size="sm" className="h-9">
            {signedIn ? (
              <Link to="/dashboard" aria-label={t("nav.dashboard")}>
                <LayoutDashboard className="sm:hidden" />
                <span className="hidden sm:inline">{t("nav.dashboard")}</span>
                <ArrowUpRight className="hidden sm:block" />
              </Link>
            ) : (
              <Link to="/auth">
                {t("nav.signin")}
                <ArrowUpRight className="hidden sm:block" />
              </Link>
            )}
          </Button>
        </div>
      </div>
    </header>
  );
}
