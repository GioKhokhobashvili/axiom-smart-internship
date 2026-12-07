import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/app/page-header";
import { AssistantBuilder } from "@/components/assistants/assistant-builder";
import { useLanguage } from "@/components/language-provider";

export const Route = createFileRoute("/_authenticated/assistants_/new")({
  head: () => ({
    meta: [
      { title: "ახალი AI ასისტენტი — Axiom AI Studio" },
      {
        name: "description",
        content: "აირჩიე ასისტენტის როლი, დაამატე წყაროები და გააქტიურებამდე გამოსცადე.",
      },
      { property: "og:title", content: "ახალი AI ასისტენტი — Axiom AI Studio" },
      {
        property: "og:description",
        content: "როლი, საუბრის სტილი, ცოდნის წყაროები და პასუხის პარამეტრები.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: NewAssistantPage,
});

function NewAssistantPage() {
  const { t } = useLanguage();
  return (
    <>
      <PageHeader title={t("builder.title")} subtitle={t("builder.subtitle")} />
      <AssistantBuilder />
    </>
  );
}
