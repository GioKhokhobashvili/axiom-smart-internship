import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  AudioLines,
  BookOpen,
  Check,
  ChevronRight,
  Globe2,
  Hotel,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Store,
  UtensilsCrossed,
} from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { LanguageToggle } from "@/components/language-toggle";
import { RobotFace } from "@/components/robot/robot-face";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/components/language-provider";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Axiom AI Studio — მოარგე რობოტი შენს ბიზნესს" },
      {
        name: "description",
        content:
          "შექმენი ასისტენტი შენი ბიზნესის ინფორმაციით და გამოცადე ვირტუალურ რობოტზე. სასტუმროს დემოში ნინოს ქართულად ან ინგლისურად გაესაუბრები.",
      },
      { property: "og:title", content: "Axiom AI Studio — მოარგე რობოტი შენს ბიზნესს" },
      {
        property: "og:description",
        content:
          "შექმენი ასისტენტი შენი ბიზნესის ინფორმაციით და გამოცადე ვირტუალურ რობოტზე. სასტუმროს დემოში ნინოს ქართულად ან ინგლისურად გაესაუბრები.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LandingPage,
});

function LandingPage() {
  const { t } = useLanguage();
  const steps = [
    { number: "01", title: t("landing.step1"), text: t("landing.step1Text"), icon: Sparkles },
    { number: "02", title: t("landing.step2"), text: t("landing.step2Text"), icon: BookOpen },
    { number: "03", title: t("landing.step3"), text: t("landing.step3Text"), icon: AudioLines },
    { number: "04", title: t("landing.step4"), text: t("landing.step4Text"), icon: RefreshCw },
  ];
  const features = [
    { icon: Hotel, title: t("landing.feature1"), text: t("landing.feature1Text"), demo: true },
    {
      icon: UtensilsCrossed,
      title: t("landing.feature2"),
      text: t("landing.feature2Text"),
      demo: false,
    },
    { icon: Store, title: t("landing.feature3"), text: t("landing.feature3Text"), demo: false },
  ];

  return (
    <div className="min-h-screen overflow-hidden bg-background text-foreground">
      <PublicHeader />
      <main>
        <section className="surface-grid relative border-b border-border pt-18">
          <div className="pointer-events-none absolute inset-x-0 top-18 h-px bg-primary/20" />
          <div className="mx-auto grid min-h-[760px] max-w-[1440px] items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1.02fr_0.98fr] lg:py-20">
            <div className="page-enter relative z-10 min-w-0 max-w-3xl">
              <h1 className="text-balance text-[2rem] font-semibold leading-tight tracking-normal text-foreground sm:text-5xl lg:text-7xl">
                {t("landing.title1")}
              </h1>
              <p className="mt-7 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg sm:leading-8">
                {t("landing.subtitle")}
              </p>
              <div className="mt-9 flex flex-col gap-3 sm:flex-row">
                <Button
                  asChild
                  size="lg"
                  className="h-auto min-h-12 whitespace-normal rounded-xl px-5 py-3 text-center glow-primary"
                >
                  <Link to="/demo">
                    {t("landing.primary")}
                    <ArrowRight />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="h-auto min-h-12 whitespace-normal rounded-xl px-5 py-3 text-center"
                >
                  <Link to="/auth">
                    {t("landing.secondary")}
                    <ChevronRight />
                  </Link>
                </Button>
              </div>
              <div className="mt-6 flex flex-wrap gap-x-5 gap-y-3">
                {(["landing.trust1", "landing.trust2", "landing.trust3"] as const).map((key) => (
                  <span
                    key={key}
                    className="inline-flex items-center gap-2 text-[11px] text-muted-foreground"
                  >
                    <Check className="size-3.5 text-success" />
                    {t(key)}
                  </span>
                ))}
              </div>
              <p className="mt-7 max-w-xl border-l-2 border-primary/40 pl-4 text-sm leading-6 text-muted-foreground">
                {t("landing.note")}
              </p>
            </div>

            <div className="relative mx-auto w-full max-w-[590px] lg:mx-0">
              <div className="absolute inset-[8%] rounded-full bg-primary/10 blur-[100px]" />
              <div className="glass-line relative overflow-hidden rounded-[28px]">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-4">
                  <div className="flex min-w-0 flex-1 items-start gap-2">
                    <span className="mt-1 size-2 shrink-0 rounded-full bg-success status-pulse" />
                    <span className="text-[10px] text-muted-foreground">{t("demo.virtual")}</span>
                  </div>
                  <span className="rounded-md border border-border bg-background px-2 py-1 font-mono text-[9px] text-primary">
                    KA / EN / RU
                  </span>
                </div>
                <div className="relative px-6 pb-4 pt-2">
                  <RobotFace state="idle" compact />
                  <div className="absolute bottom-16 right-3 flex max-w-[230px] items-start gap-2 rounded-xl border border-border bg-card p-3 shadow-xl sm:right-5">
                    <MessageSquare className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    <p className="text-xs leading-5 text-foreground">
                      {t("landing.exampleQuestion")}
                    </p>
                  </div>
                </div>
                <div className="grid gap-5 border-t border-border bg-panel px-5 py-5 sm:grid-cols-[1fr_auto] sm:items-center">
                  <div>
                    <p className="text-sm font-semibold tracking-tight">{t("landing.robotName")}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {t("landing.robotRole")}
                    </p>
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <Link to="/demo">
                      <AudioLines />
                      {t("landing.askNino")}
                    </Link>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="product" className="border-b border-border py-24 sm:py-32">
          <div className="mx-auto max-w-[1440px] px-5 sm:px-8">
            <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">
                  {t("landing.pipeline")}
                </p>
                <h2 className="mt-5 max-w-xl text-balance text-3xl font-semibold leading-tight tracking-[-0.035em] sm:text-5xl">
                  {t("landing.pipelineTitle")}
                </h2>
              </div>
              <div className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2">
                {steps.map((step) => (
                  <article
                    key={step.number}
                    className="group bg-card p-6 transition-colors hover:bg-panel sm:p-8"
                  >
                    <div className="flex items-center justify-between">
                      <step.icon className="size-5 text-primary transition-transform group-hover:scale-110" />
                      <span className="font-mono text-[10px] text-muted-foreground">
                        /{step.number}
                      </span>
                    </div>
                    <h3 className="mt-8 text-lg font-semibold tracking-tight">{step.title}</h3>
                    <p className="mt-3 text-sm leading-6 text-muted-foreground">{step.text}</p>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section id="technology" className="border-b border-border bg-panel py-24 sm:py-32">
          <div className="mx-auto max-w-[1440px] px-5 sm:px-8">
            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-primary">
              {t("landing.featuresEyebrow")}
            </p>
            <h2 className="mt-5 max-w-3xl text-balance text-3xl font-semibold leading-tight tracking-[-0.035em] sm:text-5xl">
              {t("landing.featuresTitle")}
            </h2>
            <div className="mt-14 grid gap-4 lg:grid-cols-3">
              {features.map((feature) => (
                <article
                  key={feature.title}
                  className="group flex flex-col rounded-2xl border border-border bg-card p-7 transition-all hover:-translate-y-1 hover:border-primary/35 hover:shadow-xl hover:shadow-primary/5"
                >
                  <span className="grid size-11 place-items-center rounded-xl bg-primary/10 text-primary">
                    <feature.icon className="size-5" />
                  </span>
                  <h3 className="mt-8 text-xl font-semibold tracking-tight">{feature.title}</h3>
                  <p className="mt-3 text-sm leading-6 text-muted-foreground">{feature.text}</p>
                  {feature.demo && (
                    <Link
                      to="/demo"
                      className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                    >
                      {t("landing.askNino")}
                      <ArrowRight className="size-4" />
                    </Link>
                  )}
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="relative overflow-hidden border-b border-border py-24 sm:py-28">
          <div className="absolute right-0 top-0 size-[420px] translate-x-1/3 rounded-full bg-primary/10 blur-[120px]" />
          <div className="relative mx-auto grid max-w-[1240px] grid-cols-[minmax(0,1fr)] items-center gap-10 px-5 sm:px-8 lg:grid-cols-[minmax(0,1fr)_auto]">
            <div>
              <div className="mb-5 inline-flex items-center gap-2 text-xs font-medium text-primary">
                <Globe2 className="size-4" />
                {t("nav.demo")}
              </div>
              <h2 className="text-balance text-3xl font-semibold tracking-[-0.04em] sm:text-5xl">
                {t("landing.demoTitle")}
              </h2>
              <p className="mt-5 max-w-2xl text-sm leading-7 text-muted-foreground sm:text-base">
                {t("landing.demoText")}
              </p>
            </div>
            <Button
              asChild
              size="lg"
              className="h-auto min-h-12 whitespace-normal rounded-xl px-6 py-3 text-center"
            >
              <Link to="/demo">
                {t("landing.primary")}
                <ArrowRight />
              </Link>
            </Button>
          </div>
        </section>

        <section className="py-24 sm:py-32">
          <div className="mx-auto max-w-[1100px] px-5 text-center sm:px-8">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl border border-primary/25 bg-primary/10 text-primary">
              <Sparkles />
            </span>
            <h2 className="mt-7 text-balance text-3xl font-semibold tracking-[-0.04em] sm:text-5xl">
              {t("landing.ctaTitle")}
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-muted-foreground">
              {t("landing.ctaText")}
            </p>
            <Button
              asChild
              size="lg"
              className="mt-8 h-auto min-h-12 whitespace-normal rounded-xl px-7 py-3 text-center"
            >
              <Link to="/auth">
                {t("landing.secondary")}
                <ArrowRight />
              </Link>
            </Button>
          </div>
        </section>
      </main>
      <footer className="border-t border-border bg-panel">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-5 py-8 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm font-semibold">Axiom AI Studio</p>
            <p className="mt-2 max-w-xl text-[10px] leading-5 text-muted-foreground">
              {t("common.independent")}
            </p>
          </div>
          <LanguageToggle compact />
        </div>
      </footer>
    </div>
  );
}
