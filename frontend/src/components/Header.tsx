"use client";

import React, { useEffect, useState } from "react";
import {
  Activity,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useTheme } from "next-themes";
import { getDemoKey, setDemoKey } from "@/services/api";
import { useTranslation } from "@/i18n/LanguageContext";

interface HeaderProps {
  sessionId: string;
  onResetSession: () => void;
  onDemoKeyChange?: () => void;
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

export function Header({
  sessionId,
  onResetSession,
  onDemoKeyChange,
}: HeaderProps) {
  const { locale, setLocale, t } = useTranslation();
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [keyDraft, setKeyDraft] = useState("");
  const [hasSavedKey, setHasSavedKey] = useState(false);
  const [revealKey, setRevealKey] = useState(false);
  const [copiedSession, setCopiedSession] = useState(false);

  useEffect(() => {
    setMounted(true);
    const saved = getDemoKey();
    if (saved) {
      setKeyDraft(saved);
      setHasSavedKey(true);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const ping = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/health`, {
          cache: "no-store",
        });
        if (active) setApiOnline(res.ok);
      } catch {
        if (active) setApiOnline(false);
      }
    };

    void ping();
    const interval = window.setInterval(() => void ping(), 30000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, []);

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keyDraft.trim();
    setDemoKey(trimmed);
    setHasSavedKey(Boolean(trimmed));
    setShowKeyInput(false);
    onDemoKeyChange?.();
  };

  const handleClearKey = () => {
    setDemoKey("");
    setKeyDraft("");
    setHasSavedKey(false);
    onDemoKeyChange?.();
  };

  const handleCopySession = async () => {
    if (!sessionId) return;
    try {
      await navigator.clipboard.writeText(sessionId);
      setCopiedSession(true);
      window.setTimeout(() => setCopiedSession(false), 1800);
    } catch {
      // Ignora erro de clipboard
    }
  };

  const isDark = mounted && resolvedTheme === "dark";

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/80 backdrop-blur-xl dark:border-slate-800/80 dark:bg-[#070d1b]/80">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Identidade e Status da API */}
        <div className="flex items-center gap-3.5">
          <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 via-blue-600 to-indigo-600 text-white shadow-md shadow-blue-600/25 ring-1 ring-white/20">
            <Activity className="h-5 w-5" />
          </div>

          <div>
            <div className="flex items-center gap-2.5">
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                DocPulse AI
              </span>

              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 transition ${
                  apiOnline === true
                    ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30"
                    : apiOnline === false
                    ? "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-500/30"
                    : "bg-slate-100 text-slate-600 ring-slate-300/60 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                }`}
              >
                <span className="relative flex h-2 w-2">
                  {apiOnline === true && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex h-2 w-2 rounded-full ${
                      apiOnline === true
                        ? "bg-emerald-500"
                        : apiOnline === false
                        ? "bg-rose-500"
                        : "bg-slate-400"
                    }`}
                  />
                </span>
                <span>
                  {apiOnline === false
                    ? "API Offline"
                    : t.header.apiOnline}
                </span>
              </span>
            </div>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.header.subtitle}
            </p>
          </div>
        </div>

        {/* Controles da Sessao, Chave Demo, Idioma e Tema */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Pill de Sessao */}
          <button
            type="button"
            onClick={handleCopySession}
            title={
              locale === "pt"
                ? "Copiar ID completo da sessão"
                : "Copy full session ID"
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-slate-50/90 px-3 py-1.5 text-xs text-slate-600 transition hover:border-slate-300 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800"
          >
            <span className="text-slate-400 dark:text-slate-500">
              {t.header.sessionActive}:
            </span>
            <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
              {sessionId ? sessionId.slice(0, 8) : "--------"}
            </span>
            {copiedSession ? (
              <Check className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <Copy className="h-3 w-3 text-slate-400" />
            )}
          </button>

          {/* Botao Chave Demo */}
          <button
            type="button"
            onClick={() => setShowKeyInput((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
              hasSavedKey
                ? "border-blue-300 bg-blue-50/90 text-blue-700 shadow-xs dark:border-blue-500/40 dark:bg-blue-950/60 dark:text-blue-300"
                : "border-slate-200/90 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            {hasSavedKey ? (
              <ShieldCheck className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            ) : (
              <KeyRound className="h-3.5 w-3.5 text-slate-400" />
            )}
            <span>{t.header.demoKey}</span>
          </button>

          {/* Botao Nova Sessao */}
          <button
            type="button"
            onClick={onResetSession}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/90 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 active:scale-[0.99] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RotateCcw className="h-3.5 w-3.5 text-slate-400" />
            <span>{t.header.newSession}</span>
          </button>

          {/* Seletor de Idioma */}
          <div className="inline-flex rounded-xl border border-slate-200/90 bg-slate-100/80 p-0.5 dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setLocale("pt")}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                locale === "pt"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              PT
            </button>
            <button
              type="button"
              onClick={() => setLocale("en")}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                locale === "en"
                  ? "bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-white"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              EN
            </button>
          </div>

          {/* Alternador de Tema */}
          <button
            type="button"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            aria-label={t.header.toggleTheme}
            className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200/90 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-amber-400 dark:hover:bg-slate-800"
          >
            {isDark ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      {/* Gaveta expansivel da Chave Demo */}
      {showKeyInput && (
        <div className="border-t border-slate-200/80 bg-slate-50/90 px-4 py-3 dark:border-slate-800/80 dark:bg-slate-900/90 sm:px-6 lg:px-8">
          <form
            onSubmit={handleSaveKey}
            className="mx-auto flex max-w-7xl flex-col items-stretch justify-end gap-2 sm:flex-row sm:items-center"
          >
            <span className="text-xs text-slate-500 dark:text-slate-400 sm:mr-auto">
              {locale === "pt"
                ? "Chave de acesso para operações de envio e exclusão (cabeçalho X-Demo-Key):"
                : "Access key required for upload and delete operations (X-Demo-Key header):"}
            </span>

            <div className="relative flex-1 sm:max-w-xs">
              <input
                type={revealKey ? "text" : "password"}
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder={t.header.demoKeyPlaceholder}
                className="w-full rounded-xl border border-slate-300 bg-white py-1.5 pr-9 pl-3 font-mono text-xs text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="button"
                onClick={() => setRevealKey((prev) => !prev)}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                {revealKey ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            <div className="flex items-center gap-2">
              {hasSavedKey && (
                <button
                  type="button"
                  onClick={handleClearKey}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                >
                  {locale === "pt" ? "Remover" : "Clear"}
                </button>
              )}
              <button
                type="submit"
                className="rounded-xl bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-500"
              >
                {t.header.saveKey}
              </button>
            </div>
          </form>
        </div>
      )}
    </header>
  );
}