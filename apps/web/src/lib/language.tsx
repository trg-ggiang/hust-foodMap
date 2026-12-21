"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { catalogLabel, restaurantDisplayName } from "./catalog-labels";
import { vietnamese } from "./vi";
import { pageText, type Language } from "./page-text";

export type Translate = (text: string, value?: string | number) => string;

const LanguageContext = createContext<{
  language: Language;
  change: (language: Language) => void;
} | null>(null);

const japanese: Translate = (text, value) =>
  value === undefined ? text : text.replace("{0}", () => String(value));
const translated: Translate = (text, value) => {
  if (!text) return "";
  if (text.endsWith(" · 位置は目安")) {
    return translated(text.slice(0, -" · 位置は目安".length)) + " · Vị trí gần đúng";
  }
  const key = text.trim();
  const message = Object.hasOwn(vietnamese, key)
    ? text.replace(key, () => vietnamese[key])
    : text;
  return japanese(message, value);
};
const original = (text: string) => text;
const locales = {
  ja: { locale: "ja-JP", t: japanese, catalogLabel, restaurantDisplayName },
  vi: { locale: "vi-VN", t: translated, catalogLabel: original, restaurantDisplayName: original },
};

export function LanguageProvider({ initial, children }: { initial: Language; children: ReactNode }) {
  const [language, setLanguage] = useState(initial);
  const pathname = usePathname();
  useEffect(() => {
    const { title, description } = pageText(pathname, language);
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", description);
  }, [pathname, language]);
  function change(next: Language) {
    document.cookie = `foodmap_language=${next}; Path=/; Max-Age=31536000; SameSite=Lax`;
    document.documentElement.lang = next;
    setLanguage(next);
  }
  return (
    <LanguageContext.Provider value={{ language, change }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("Missing LanguageProvider");
  return { ...context, ...locales[context.language] };
}

export function LanguagePicker() {
  const { language, change, t } = useLanguage();
  return (
    <fieldset>
      <legend>{t("言語")}</legend>
      <div className="language-options">
        {(["ja", "vi"] as const).map(code => (
          <label key={code} lang={code === "ja" ? language : "vi"}>
            <input type="radio" name="language" checked={language === code} onChange={() => change(code)} />
            {code === "ja" ? t("日本語") : "Tiếng Việt"}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
