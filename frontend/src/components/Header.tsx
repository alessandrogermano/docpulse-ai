"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  FileText,
  Globe,
  KeyRound,
  Moon,
  RotateCcw,
  Sun,
  Trash2,
  X,
} from "lucide-react";
import { useTheme } from "next-themes";
import { checkHealth, getDemoKey, setDemoKey } from "@/services/api";
import { useTranslation } from "@/i18n/LanguageContext";

type ApiStatus = "checking" | "online" | "offline";

interface HeaderProps {
  sessionId: string;
  onResetSession: () => void;
  onDemoKeyChange: () => void;
}

export function Header({
  sessionId,
  onResetSession,
  onDemoKeyChange,
}: HeaderProps) {
  const { locale, setLocale, t } = useTranslation();
  const { resolvedTheme, setTheme } = useTheme();

  const [mounted, setMounted] = useState(false);
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");
  const [keyOpen, setKeyOpen] = useState(false);
  const [draftKey, setDraftKey] = useState("");
  const [hasKey, setHasKey] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
    const stored = getDemoKey();
    setDraftKey(stored);
    setHasKey(Boolean(stored));
  }, []);

  useEffect(() => {
    let active = true;

    const ping = async () => {
      try {
        await checkHealth();
        if (active) setApiStatus("online");
      } catch {
        if (active) setApiStatus("offline");
      }
    };

    void ping();
    const intervalId = window.setInterval(ping, 30000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (!keyOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(e.target as Node)
      ) {
        setKeyOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setKeyOpen(false);
    };
    window.addEventListener("mousedown", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [keyOpen]);

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftKey.trim();
    setDemoKey(trimmed);
    setHasKey(Boolean(trimmed));
    setSavedFeedback(true);
    onDemoKeyChange();
    window.setTimeout(() => {
      setSavedFeedback(false);
      setKeyOpen(false);
    }, 650);
  };

  const handleClearKey = () => {
    setDraftKey("");
    setDemoKey("");
    setHasKey(false);
    onDemoKeyChange();
  };

  const handleReset = () => {
    if (window.confirm(t.header.newSessionConfirm)) {
      onResetSession();
    }
  };

  const shortSession = sessionId ? sessionId.slice(0, 8) : "--------";
  const statusDotClass =
    apiStatus === "online"
      ? "bg-accent"
      : apiStatus === "offline"
      ? "bg-danger"
      : "bg-muted";
  const statusLabel =
    apiStatus === "online"
      ? t.header.apiOnline
      : apiStatus === "offline"
      ? t.header.apiOffline
      : t.header.apiChecking;

  return (
    <header className="sticky top-0 z-30 border-b border-subtle bg-surface/95 backdrop-blur-sm">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        {/* Identidade */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-accent-border bg-accent-soft text-accent">
            <FileText className="h-4 w-4" strokeWidth={2} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="truncate text-sm font-bold tracking-tight text-primary sm:text-base">
                DocPulse AI
              </h1>
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-subtle bg-canvas px-2 py-0.5 text-[11px] font-medium text-secondary">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`}
                />
                <span>{statusLabel}</span>
              </span>
            </div>
            <p className="truncate text-xs text-muted">{t.header.subtitle}</p>
          </div>
        </div>

        {/* Controles */}
        <div className="flex flex-wrap items-center gap-2">
          <span
            title={`${t.header.sessionActive}: ${sessionId}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-2.5 py-1.5 font-mono text-[11px] text-secondary"
          >
            <span className="font-sans text-[11px] text-muted">
              {t.header.sessionActive}:
            </span>
            <span className="font-medium text-primary">{shortSession}</span>
          </span>

          {/* Chave Demo */}
          <div className="relative" ref={popoverRef}>
            <button
              type="button"
              onClick={() => setKeyOpen((prev) => !prev)}
              aria-expanded={keyOpen}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                hasKey
                  ? "border-accent-border bg-accent-soft text-accent"
                  : "border-subtle bg-surface text-secondary hover:bg-surface-muted hover:text-primary"
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>{t.header.demoKey}</span>
              {hasKey && (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full bg-accent"
                />
              )}
            </button>

            {keyOpen && (
              <form
                onSubmit={handleSaveKey}
                className="absolute left-0 z-40 mt-2 w-72 rounded-xl border border-subtle bg-surface p-3.5 shadow-lg sm:left-auto sm:right-0"
              >
                <div className="mb-2.5 flex items-center justify-between">
                  <label
                    htmlFor="docpulse-demo-key"
                    className="text-xs font-semibold text-primary"
                  >
                    {t.header.demoKey}
                  </label>
                  <button
                    type="button"
                    onClick={() => setKeyOpen(false)}
                    aria-label="Fechar"
                    className="rounded-md p-1 text-muted hover:bg-surface-muted hover:text-primary"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <input
                  id="docpulse-demo-key"
                  type="password"
                  value={draftKey}
                  onChange={(e) => setDraftKey(e.target.value)}
                  placeholder={t.header.demoKeyPlaceholder}
                  autoFocus
                  className="w-full rounded-lg border border-subtle bg-canvas px-3 py-2 font-mono text-xs text-primary placeholder:font-sans placeholder:text-muted focus:border-accent focus:outline-none"
                />

                <div className="mt-3 flex items-center justify-between gap-2">
                  {hasKey ? (
                    <button
                      type="button"
                      onClick={handleClearKey}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-muted transition hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{locale === "pt" ? "Limpar" : "Clear"}</span>
                    </button>
                  ) : (
                    <span />
                  )}

                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-accent-hover dark:text-[#0e0f11]"
                  >
                    {savedFeedback ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>{locale === "pt" ? "Salva" : "Saved"}</span>
                      </>
                    ) : (
                      <span>{t.header.saveKey}</span>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-surface px-2.5 py-1.5 text-xs font-medium text-secondary transition hover:bg-surface-muted hover:text-primary"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{t.header.newSession}</span>
          </button>

          <button
            type="button"
            onClick={() => setLocale(locale === "pt" ? "en" : "pt")}
            aria-label={locale === "pt" ? "Switch to English" : "Mudar para Português"}
            className="inline-flex items-center gap-1 rounded-lg border border-subtle bg-surface px-2.5 py-1.5 text-xs font-semibold text-secondary transition hover:bg-surface-muted hover:text-primary"
          >
            <Globe className="h-3.5 w-3.5 text-muted" />
            <span>{locale.toUpperCase()}</span>
          </button>

          <button
            type="button"
            onClick={() =>
              setTheme(resolvedTheme === "dark" ? "light" : "dark")
            }
            aria-label={t.header.toggleTheme}
            title={t.header.toggleTheme}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-subtle bg-surface text-secondary transition hover:bg-surface-muted hover:text-primary"
          >
            {mounted ? (
              resolvedTheme === "dark" ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )
            ) : (
              <span className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}