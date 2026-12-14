"use client";

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import {
  FileText,
  KeyRound,
  Moon,
  RotateCcw,
  Sun,
  Check,
} from "lucide-react";
import { checkHealth, getDemoKey, setDemoKey } from "@/services/api";
import { useTranslation } from "@/i18n/LanguageContext";

interface HeaderProps {
  sessionId: string;
  onResetSession: () => void;
  onDemoKeyChange: () => void;
}

const emptySubscribe = () => () => {};

export function Header({
  sessionId,
  onResetSession,
  onDemoKeyChange,
}: HeaderProps) {
  const { locale, setLocale, t } = useTranslation();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const [apiStatus, setApiStatus] = useState<"checking" | "online" | "offline">(
    "checking"
  );
  const [showKeyBox, setShowKeyBox] = useState(false);
  const [keyInput, setKeyInput] = useState("");
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [keySavedFeedback, setKeySavedFeedback] = useState(false);

  useEffect(() => {
    const existing = getDemoKey();
    setKeyInput(existing);
    setHasSavedKey(Boolean(existing));
  }, []);

  useEffect(() => {
    let active = true;

    const verify = async () => {
      try {
        await checkHealth();
        if (active) setApiStatus("online");
      } catch {
        if (active) setApiStatus("offline");
      }
    };

    verify();
    const interval = window.setInterval(verify, 30000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    setDemoKey(keyInput);
    const trimmed = keyInput.trim();
    setHasSavedKey(Boolean(trimmed));
    setKeySavedFeedback(true);
    onDemoKeyChange();
    window.setTimeout(() => {
      setKeySavedFeedback(false);
      setShowKeyBox(false);
    }, 900);
  };

  const handleNewSessionClick = () => {
    if (window.confirm(t.header.newSessionConfirm)) {
      onResetSession();
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        {/* Marca + Status da API */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-white dark:bg-blue-600">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                DocPulse AI
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${
                  apiStatus === "online"
                    ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : apiStatus === "offline"
                    ? "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300"
                    : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    apiStatus === "online"
                      ? "bg-emerald-500"
                      : apiStatus === "offline"
                      ? "bg-rose-500"
                      : "bg-slate-400 animate-pulse"
                  }`}
                />
                {apiStatus === "online"
                  ? t.header.apiOnline
                  : apiStatus === "offline"
                  ? t.header.apiOffline
                  : t.header.apiChecking}
              </span>
            </div>
            <p className="hidden text-xs text-slate-500 dark:text-slate-400 sm:block">
              {t.header.subtitle}
            </p>
          </div>
        </div>

        {/* Controles */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Identificador curto da sessao */}
          {sessionId && (
            <span
              title={sessionId}
              className="hidden rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 lg:inline-block"
            >
              {t.header.sessionActive}: {sessionId.slice(0, 8)}
            </span>
          )}

          {/* Chave X-Demo-Key */}
          <button
            type="button"
            onClick={() => setShowKeyBox((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              hasSavedKey
                ? "border-blue-300 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/60 dark:text-blue-300"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>{t.header.demoKey}</span>
          </button>

          {/* Nova Sessao */}
          <button
            type="button"
            onClick={handleNewSessionClick}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.header.newSession}</span>
          </button>

          {/* Seletor PT | EN */}
          <div
            role="group"
            aria-label="Language selector"
            className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
          >
            <button
              type="button"
              onClick={() => setLocale("pt")}
              className={`rounded-md px-2 py-1 text-xs font-semibold transition ${
                locale === "pt"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              PT
            </button>
            <button
              type="button"
              onClick={() => setLocale("en")}
              className={`rounded-md px-2 py-1 text-xs font-semibold transition ${
                locale === "en"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              }`}
            >
              EN
            </button>
          </div>

          {/* Alternador Claro/Escuro */}
          <button
            type="button"
            aria-label={t.header.toggleTheme}
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            {mounted ? (
              resolvedTheme === "dark" ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )
            ) : (
              <span className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Gaveta colapsavel para X-Demo-Key */}
      {showKeyBox && (
        <div className="border-t border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-900">
          <form
            onSubmit={handleSaveKey}
            className="mx-auto flex max-w-7xl flex-col gap-2 sm:flex-row sm:items-center sm:justify-end sm:px-2 lg:px-4"
          >
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder={t.header.demoKeyPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white sm:w-72"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-500"
            >
              {keySavedFeedback && <Check className="h-3.5 w-3.5" />}
              <span>{t.header.saveKey}</span>
            </button>
          </form>
        </div>
      )}
    </header>
  );
}