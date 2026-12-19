"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import {
  CheckTickIcon,
  CloseCrossIcon,
  KeyVaultIcon,
  MoonCrescentIcon,
  PulseMark,
  RefreshArcIcon,
  SunDiskIcon,
} from "@/components/BrandIcons";
import { checkHealth, getDemoKey, setDemoKey } from "@/services/api";
import { useTranslation } from "@/i18n/LanguageContext";

interface HeaderProps {
  sessionId: string;
  onResetSession: () => void;
  onDemoKeyChange: () => void;
}

type ApiStatus = "checking" | "online" | "offline";

export function Header({
  sessionId,
  onResetSession,
  onDemoKeyChange,
}: HeaderProps) {
  const { locale, setLocale, t } = useTranslation();
  const { resolvedTheme, setTheme } = useTheme();
  const tx = (pt: string, en: string) => (locale === "pt" ? pt : en);

  const [mounted, setMounted] = useState(false);
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");
  const [demoKeyRequired, setDemoKeyRequired] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [demoKeyInput, setDemoKeyInput] = useState("");
  const [hasDemoKey, setHasDemoKey] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const runHealthCheck = useCallback(async () => {
    try {
      const health = await checkHealth();
      setDemoKeyRequired(Boolean(health.demo_key_required));
      setApiStatus("online");
    } catch {
      setApiStatus("offline");
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    const saved = getDemoKey();
    setDemoKeyInput(saved);
    setHasDemoKey(Boolean(saved));
    void runHealthCheck();

    const interval = window.setInterval(() => {
      void runHealthCheck();
    }, 30000);
    return () => window.clearInterval(interval);
  }, [runHealthCheck]);

  useEffect(() => {
    if (!popoverOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopoverOpen(false);
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousedown", handleClickOutside);
    };
  }, [popoverOpen]);

  const handleSaveDemoKey = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = demoKeyInput.trim();
    setDemoKey(trimmed);
    setHasDemoKey(Boolean(trimmed));
    setSavedFeedback(true);
    onDemoKeyChange();
    window.setTimeout(() => {
      setSavedFeedback(false);
      setPopoverOpen(false);
    }, 650);
  };

  const handleClearDemoKey = () => {
    setDemoKey("");
    setDemoKeyInput("");
    setHasDemoKey(false);
    onDemoKeyChange();
  };

  const handleNewSession = () => {
    if (window.confirm(t.header.newSessionConfirm)) {
      onResetSession();
    }
  };

  const statusText =
    apiStatus === "online"
      ? t.header.apiOnline
      : apiStatus === "offline"
        ? t.header.apiOffline
        : t.header.apiChecking;

  const statusDotClass =
    apiStatus === "online"
      ? "bg-status-ok"
      : apiStatus === "offline"
        ? "bg-danger"
        : "bg-warning";

  const shortSession = sessionId ? sessionId.slice(0, 8) : "--------";
  const isDark = mounted && resolvedTheme === "dark";

  return (
    <div className="sticky top-0 z-30 px-3 pt-3 sm:px-6 lg:px-8">
      <header className="dp-header mx-auto flex h-14 w-full max-w-[1360px] items-center justify-between gap-3 rounded-full px-3.5 sm:px-5">
        <div className="flex min-w-0 items-center gap-5">
          <a href="#mesa" className="group flex shrink-0 items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-kraft-soft transition-transform duration-200 group-hover:scale-105">
              <PulseMark className="h-4.5 w-4.5 text-primary" />
            </div>
            <div className="leading-none">
              <span className="block font-display text-[15px] font-bold tracking-[-0.02em] text-primary">
                DocPulse
              </span>
              <span className="hidden font-mono text-[9px] uppercase tracking-[0.12em] text-muted sm:block">
                {tx("AUDITORIA FISCAL", "INVOICE AUDIT DESK")}
              </span>
            </div>
          </a>

          <nav
            aria-label={tx("Se\u00e7\u00f5es", "Sections")}
            className="hidden items-center gap-1 rounded-full border border-subtle bg-surface/85 p-1 text-[12px] font-medium text-secondary lg:flex"
          >
            <a
              href="#mesa"
              className="rounded-full px-3 py-1 transition-colors hover:bg-kraft-soft hover:text-primary"
            >
              {tx("Mesa", "Desk")}
            </a>
            <a
              href="#analise"
              className="rounded-full px-3 py-1 transition-colors hover:bg-kraft-soft hover:text-primary"
            >
              {tx("An\u00e1lise", "Insights")}
            </a>
            <a
              href="#arquivo"
              className="rounded-full px-3 py-1 transition-colors hover:bg-kraft-soft hover:text-primary"
            >
              {tx("Arquivo", "Archive")}
            </a>
            <a
              href="#arquitetura"
              className="rounded-full px-3 py-1 transition-colors hover:bg-kraft-soft hover:text-primary"
            >
              {tx("Arquitetura", "Architecture")}
            </a>
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span
            className="hidden items-center gap-1.5 rounded-full border border-subtle bg-surface/90 px-3 py-1 font-mono text-[10px] uppercase tracking-[0.06em] text-secondary xl:inline-flex"
            title={`${t.header.sessionActive}: ${sessionId}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${statusDotClass}`} />
            <span>{statusText}</span>
            <span className="text-muted">{"\u00b7"}</span>
            <span className="font-semibold text-primary">#{shortSession}</span>
          </span>

          {(demoKeyRequired || hasDemoKey) && (<div className="relative" ref={popoverRef}>
            <button
              type="button"
              onClick={() => setPopoverOpen((prev) => !prev)}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors ${
                hasDemoKey
                  ? "border-accent-border bg-accent-soft text-accent"
                  : "border-subtle bg-surface/90 text-secondary hover:border-strong hover:text-primary"
              }`}
            >
              <KeyVaultIcon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t.header.demoKey}</span>
            </button>

            {popoverOpen && (
              <div className="dp-surface dp-fade-enter absolute right-0 z-40 mt-2.5 w-72 rounded-2xl p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                    {t.header.demoKey}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPopoverOpen(false)}
                    aria-label={tx("Fechar", "Close")}
                    className="rounded-full p-1 text-muted hover:bg-surface-muted hover:text-primary"
                  >
                    <CloseCrossIcon className="h-3.5 w-3.5" />
                  </button>
                </div>

                <form onSubmit={handleSaveDemoKey} className="space-y-3">
                  <input
                    type="password"
                    value={demoKeyInput}
                    onChange={(e) => setDemoKeyInput(e.target.value)}
                    placeholder={t.header.demoKeyPlaceholder}
                    className="w-full rounded-xl border border-subtle bg-surface-paper px-3 py-2 font-mono text-xs text-primary placeholder:text-muted focus:border-accent focus:outline-none"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-accent px-3 py-2 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover"
                    >
                      {savedFeedback ? (
                        <>
                          <CheckTickIcon className="h-3.5 w-3.5" />
                          <span>{tx("Salvo", "Saved")}</span>
                        </>
                      ) : (
                        <span>{t.header.saveKey}</span>
                      )}
                    </button>
                    {hasDemoKey && (
                      <button
                        type="button"
                        onClick={handleClearDemoKey}
                        className="rounded-full border border-subtle px-3 py-2 text-xs font-medium text-secondary transition-colors hover:border-danger-border hover:bg-danger-soft hover:text-danger"
                      >
                        {tx("Limpar", "Clear")}
                      </button>
                    )}
                  </div>
                </form>
              </div>
            )}
          </div>)}
          <button
            type="button"
            onClick={handleNewSession}
            title={t.header.newSession}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-subtle bg-surface/90 px-3 text-xs font-medium text-secondary transition-colors hover:border-strong hover:text-primary"
          >
            <RefreshArcIcon className="h-3.5 w-3.5" />
            <span className="hidden md:inline">{t.header.newSession}</span>
          </button>

          <div
            className="inline-flex h-8 items-center rounded-full border border-subtle bg-surface/90 p-0.5 font-mono text-[10px] font-semibold"
            role="group"
            aria-label={tx("Idioma", "Language")}
          >
            <button
              type="button"
              onClick={() => setLocale("pt")}
              className={`rounded-full px-2.5 py-1 transition-colors ${
                locale === "pt"
                  ? "bg-espresso text-espresso-ink shadow-sm"
                  : "text-muted hover:text-primary"
              }`}
            >
              PT
            </button>
            <button
              type="button"
              onClick={() => setLocale("en")}
              className={`rounded-full px-2.5 py-1 transition-colors ${
                locale === "en"
                  ? "bg-espresso text-espresso-ink shadow-sm"
                  : "text-muted hover:text-primary"
              }`}
            >
              EN
            </button>
          </div>

          <button
            type="button"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            title={t.header.toggleTheme}
            aria-label={t.header.toggleTheme}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-subtle bg-surface/90 text-secondary transition-colors hover:border-strong hover:text-primary"
          >
            {mounted ? (
              isDark ? (
                <SunDiskIcon className="h-4 w-4" />
              ) : (
                <MoonCrescentIcon className="h-4 w-4" />
              )
            ) : (
              <span className="h-4 w-4" />
            )}
          </button>
        </div>
      </header>
    </div>
  );
}