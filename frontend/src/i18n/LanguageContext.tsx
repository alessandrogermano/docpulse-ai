"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import pt from "./pt.json";
import en from "./en.json";

export type Locale = "pt" | "en";
type Dictionary = typeof pt;

interface LanguageContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: Dictionary;
}

const dictionaries: Record<Locale, Dictionary> = { pt, en };
const LANG_STORAGE_KEY = "docpulse_lang";

const LanguageContext = createContext<LanguageContextValue>({
  locale: "pt",
  setLocale: () => {},
  t: pt,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("pt");

  useEffect(() => {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === "pt" || saved === "en") {
      setLocaleState(saved);
    }
  }, []);

  useEffect(() => {
    document.title =
      locale === "pt"
        ? "DocPulse AI \u2014 Auditoria"
        : "DocPulse AI \u2014 Audit";
    document.documentElement.lang = locale === "pt" ? "pt-BR" : "en";
  }, [locale]);

  const setLocale = (next: Locale) => {
    setLocaleState(next);
    window.localStorage.setItem(LANG_STORAGE_KEY, next);
  };

  return (
    <LanguageContext.Provider
      value={{ locale, setLocale, t: dictionaries[locale] }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useTranslation() {
  return useContext(LanguageContext);
}