import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { supabase } from "@/integrations/supabase/client";
import { normalizeLanguage, translate, type Language, type TranslationKey } from "@/lib/i18n";

const STORAGE_KEY = "axiom-language";

type LanguageContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (key: TranslationKey) => string;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>("ka");

  useEffect(() => {
    const stored = normalizeLanguage(window.localStorage.getItem(STORAGE_KEY));
    setLanguageState(stored);
    document.documentElement.lang = stored;
  }, []);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
    document.documentElement.lang = next;
    void supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return;
      return supabase.from("profiles").update({ preferred_language: next }).eq("id", data.user.id);
    });
  }, []);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      t: (key) => translate(language, key),
    }),
    [language, setLanguage],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/** The saved language for screens that can render outside the provider, such as the page-load error screen. */
export function useStoredLanguage(): Language {
  const [language, setLanguage] = useState<Language>("ka");
  useEffect(() => {
    setLanguage(normalizeLanguage(window.localStorage.getItem(STORAGE_KEY)));
  }, []);
  return language;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used inside LanguageProvider");
  return context;
}
