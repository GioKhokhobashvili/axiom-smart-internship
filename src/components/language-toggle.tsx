import { ChevronDown, Languages } from "lucide-react";
import { useLanguage } from "@/components/language-provider";
import { languageCodes, languageNames, languages, normalizeLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

/** Compact: a small dropdown that fits a phone header. Full: one button per language. */
export function LanguageToggle({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage, t } = useLanguage();
  if (compact) {
    return (
      <label
        className="relative inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-border bg-panel pl-2.5 pr-2 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 focus-within:ring-2 focus-within:ring-ring"
        title={t("common.language")}
      >
        <Languages className="size-3.5 text-muted-foreground" aria-hidden="true" />
        <span aria-hidden="true">{languageCodes[language]}</span>
        <ChevronDown className="size-3 text-muted-foreground" aria-hidden="true" />
        <select
          value={language}
          onChange={(event) => setLanguage(normalizeLanguage(event.target.value))}
          aria-label={t("common.language")}
          className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0"
        >
          {languages.map((item) => (
            <option key={item} value={item}>
              {languageNames[item]}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <div
      className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-panel p-1"
      role="group"
      aria-label={t("common.language")}
      title={t("common.language")}
    >
      {languages.map((item) => (
        <button
          key={item}
          type="button"
          aria-pressed={language === item}
          onClick={() => setLanguage(item)}
          className={cn(
            "rounded-md px-3 py-1.5 text-xs font-semibold transition-all",
            language === item
              ? "bg-secondary text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {languageNames[item]}
        </button>
      ))}
    </div>
  );
}
