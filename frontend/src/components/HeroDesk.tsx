"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRightIcon,
  CheckTickIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CloseCrossIcon,
  CodeBracesIcon,
  DownloadTrayIcon,
  ReceiptIcon,
  ScannerIcon,
  ShieldLockIcon,
  SpinnerRing,
  WarningTriIcon,
} from "@/components/BrandIcons";
import { JsonViewer } from "@/components/JsonViewer";
import { ApiError, uploadDocument } from "@/services/api";
import type { DocumentRecord } from "@/types/document";
import { useTranslation } from "@/i18n/LanguageContext";

interface HeroDeskProps {
  documents: DocumentRecord[];
  sessionId: string;
  onUploadComplete: () => void;
  onOpenDocument: (doc: DocumentRecord) => void;
}

type QueueStatus =
  | "uploading"
  | "success"
  | "duplicate"
  | "rate_limit"
  | "forbidden"
  | "error";

interface QueueItem {
  id: string;
  filename: string;
  status: QueueStatus;
  step: number;
  message: string;
}

const ACCEPTED_EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png", ".webp", ".docx", ".xml", ".txt"];

function isSupportedFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  if (ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext))) return true;
  return ["application/pdf", "image/jpeg", "image/png", "image/webp", "application/xml", "text/xml", "text/plain"].includes(file.type);
}

function formatDateLocal(
  raw: string | null | undefined,
  locale: "pt" | "en"
): string {
  if (!raw) return "\u2014";
  const match = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return raw;
  const [, yyyy, mm, dd] = match;
  return locale === "pt" ? `${dd}/${mm}/${yyyy}` : `${yyyy}-${mm}-${dd}`;
}

function formatMoney(
  val: string | number | null | undefined,
  locale: "pt" | "en",
  currency = "BRL"
): string {
  const num = Number(val ?? 0) || 0;
  try {
    return new Intl.NumberFormat(locale === "pt" ? "pt-BR" : "en-US", {
      style: "currency",
      currency: currency || "BRL",
    }).format(num);
  } catch {
    return `R$ ${num.toFixed(2)}`;
  }
}

function shortVendorName(raw: string): string {
  const cleaned = raw.trim().split(/\s+/);
  return cleaned[0] || raw.slice(0, 14);
}

function getInitials(label: string): string {
  const cleaned = label.replace(/[^a-zA-Z0-9\u00c0-\u00ff\s]/g, "").trim();
  if (!cleaned) return "DF";
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function HeroDesk({
  documents,
  sessionId,
  onUploadComplete,
  onOpenDocument,
}: HeroDeskProps) {
  const { locale } = useTranslation();
  const tx = useCallback(
    (pt: string, en: string) => (locale === "pt" ? pt : en),
    [locale]
  );

  const inputRef = useRef<HTMLInputElement | null>(null);
  const timersRef = useRef<{ [id: string]: number[] }>({});
  const [dragging, setDragging] = useState(false);
  const [queue, setQueue] = useState<QueueItem[]>([]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [swapTick, setSwapTick] = useState(0);
  const [swapDir, setSwapDir] = useState<"next" | "prev" | "soft">("soft");
  const [previewMode, setPreviewMode] = useState<"card" | "json">("card");

  const stackDocs = documents.slice(0, 6);
  const safeIdx = stackDocs.length > 0 ? activeIdx % stackDocs.length : 0;

  const clearItemTimers = (id: string) => {
    const ids = timersRef.current[id];
    if (ids) {
      ids.forEach((timerId) => window.clearTimeout(timerId));
      delete timersRef.current[id];
    }
  };

  useEffect(() => {
    const map = timersRef.current;
    Object.values(map).forEach((ids) => ids.forEach((t) => window.clearTimeout(t)));
    Object.keys(map).forEach((k) => {
      delete map[k];
    });
    setQueue([]);
    setActiveIdx(0);
    setPreviewMode("card");
    setSwapDir("soft");
  }, [sessionId]);

  useEffect(() => {
    const map = timersRef.current;
    return () => {
      Object.values(map).forEach((ids) => ids.forEach((t) => window.clearTimeout(t)));
      Object.keys(map).forEach((k) => {
        delete map[k];
      });
    };
  }, []);

  const steps = [
    tx("Validar", "Validate"),
    tx("Ler arquivo", "Read"),
    tx("Extrair", "Extract"),
    tx("Gravar", "Save"),
  ];

  const updateItem = useCallback((id: string, patch: Partial<QueueItem>) => {
    setQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  }, []);

  const processFile = useCallback(
    async (file: File) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      if (!isSupportedFile(file)) {
        setQueue((prev) => [
          {
            id,
            filename: file.name,
            status: "error",
            step: 0,
            message: tx("Use PDF, JPG, PNG, WEBP, DOCX, XML ou TXT", "Use PDF, JPG, PNG, WEBP, DOCX, XML, or TXT"),
          },
          ...prev,
        ]);
        return;
      }

      setQueue((prev) => [
        {
          id,
          filename: file.name,
          status: "uploading",
          step: 0,
          message: tx("Lendo documento na mesa", "Scanning document on desk"),
        },
        ...prev,
      ]);

      const t1 = window.setTimeout(() => updateItem(id, { step: 1 }), 420);
      const t2 = window.setTimeout(() => updateItem(id, { step: 2 }), 1300);
      timersRef.current[id] = [t1, t2];

      try {
        await uploadDocument(file);
        clearItemTimers(id);
        updateItem(id, {
          status: "success",
          step: 3,
          message: tx("Extra\u00e7\u00e3o conclu\u00edda e salva", "Extracted and saved"),
        });
        setActiveIdx(0);
        setSwapDir("soft");
        setSwapTick((n) => n + 1);
        onUploadComplete();
      } catch (err) {
        clearItemTimers(id);
        if (err instanceof ApiError) {
          if (err.status === 409) {
            updateItem(id, {
              status: "duplicate",
              message: tx(
                "Nota j\u00e1 registrada nesta sess\u00e3o (409)",
                "Duplicate invoice in session (409)"
              ),
            });
          } else if (err.status === 429) {
            updateItem(id, {
              status: "rate_limit",
              message: err.detail || tx("Limite de envios atingido (429)", "Rate limit reached (429)"),
            });
          } else if (err.status === 403 || err.status === 401) {
            updateItem(id, {
              status: "forbidden",
              message:
                err.detail ||
                tx("Informe a Chave Demo no topo", "Enter Demo Key in top bar"),
            });
          } else {
            updateItem(id, {
              status: "error",
              message: err.detail || tx("Falha ao processar arquivo", "Failed to process file"),
            });
          }
        } else {
          updateItem(id, {
            status: "error",
            message: tx("Sem conex\u00e3o com a API", "Could not reach API"),
          });
        }
      }
    },
    [onUploadComplete, tx, updateItem]
  );

  const handleFiles = useCallback(
    (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      Array.from(fileList).forEach((f) => void processFile(f));
      if (inputRef.current) inputRef.current.value = "";
    },
    [processFile]
  );

  const isBusy = queue.some((q) => q.status === "uploading");

  const handleSelectIndex = (targetIdx: number, direction: "next" | "prev") => {
    if (stackDocs.length === 0) return;
    setSwapDir(direction);
    setActiveIdx((targetIdx + stackDocs.length) % stackDocs.length);
    setSwapTick((n) => n + 1);
  };

  const activeDoc = stackDocs[safeIdx] ?? null;
  const activeItems =
    activeDoc && Array.isArray(activeDoc.extracted_items)
      ? activeDoc.extracted_items
      : [];
  const activeItemsSum = activeItems.reduce(
    (acc, item) => acc + (Number(item.total_price) || 0),
    0
  );
  const activeTotal = activeDoc ? Number(activeDoc.total_amount ?? 0) || 0 : 0;
  const activeMatches =
    activeDoc !== null &&
    activeItems.length > 0 &&
    Math.abs(activeItemsSum - activeTotal) < 0.02;

  const swapAnimClass =
    swapDir === "next"
      ? "dp-swap-next"
      : swapDir === "prev"
        ? "dp-swap-prev"
        : "dp-swap-soft";

  const howItWorks = [
    {
      badge: "MULTI",
      title: tx("Leitura estruturada", "Structured extraction"),
      desc: tx(
        "Extrai fornecedor, CNPJ, itens e totais do arquivo sem digita\u00e7\u00e3o manual.",
        "Extracts vendor, tax ID, line items, and totals automatically from PDFs."
      ),
    },
    {
      badge: "SHA-256",
      title: tx("Prote\u00e7\u00e3o contra duplicidade", "Duplicate protection"),
      desc: tx(
        "Impress\u00e3o digital criptogr\u00e1fica (hash \u00fanico) que impede subir e somar a mesma nota duas vezes.",
        "Cryptographic fingerprint (unique hash) of the PDF that blocks duplicates so totals are never double-counted."
      ),
    },
    {
      badge: "JSON",
      title: tx("Sa\u00edda validada", "Validated output"),
      desc: tx(
        "Dados organizados com schema Pydantic, prontos para APIs, planilhas ou sistemas ERP.",
        "Structured data output (schema-validated JSON), ready to plug into APIs, spreadsheets, or ERP systems."
      ),
    },
  ];

  return (
    <section
      id="mesa"
      className="relative z-10 mx-auto w-full max-w-[1360px] scroll-mt-28 px-3 pt-4 pb-6 sm:px-6 lg:px-8"
    >
      <div className="dp-hero-stage overflow-hidden rounded-[32px] px-5 pt-7 pb-6 sm:px-8 sm:pt-9 sm:pb-8 lg:px-10">
        <div className="relative z-10 mb-5 flex flex-col items-center text-center sm:mb-7">
          <span
            aria-hidden="true"
            className="dp-wordmark-hero block select-none font-display text-[clamp(3.2rem,11vw,8.4rem)] leading-[0.86] font-bold tracking-[-0.045em]"
          >
            DOCPULSE
          </span>
          <p className="mt-2 inline-flex items-center gap-2 rounded-full border border-kraft-border bg-surface/85 px-3.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-secondary backdrop-blur">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                stackDocs.length > 0 ? "bg-status-ok" : "bg-accent"
              }`}
            />
            <span>
              {stackDocs.length > 0
                ? `${documents.length} ${documents.length === 1 ? tx("nota ativa na sess\u00e3o", "active invoice in session") : tx("notas ativas na sess\u00e3o", "active invoices in session")}`
                : tx("Mesa pronta para PDF, imagem, DOCX, XML e TXT", "Desk ready for PDF, image, DOCX, XML & TXT")}
            </span>
          </p>
        </div>

        <div className="relative z-10 grid grid-cols-1 items-start gap-7 lg:grid-cols-12 lg:gap-8">
          <div className="flex flex-col justify-between gap-6 lg:col-span-5 lg:pt-2">
            <div>
              <h1 className="font-display text-[clamp(2rem,3.8vw,3.15rem)] leading-[1.06] font-semibold tracking-[-0.03em] text-primary">
                {tx(
                  "Notas em PDF viram n\u00fameros que fecham",
                  "Invoice PDFs turn into numbers that reconcile"
                )}
              </h1>
              <p className="mt-3.5 max-w-[460px] text-[15px] leading-relaxed text-secondary">
                {tx(
                  "Envie suas faturas para extrair emissor, CNPJ e itens, e conferir o JSON validado sem planilhas manuais",
                  "Upload invoices to extract vendor, tax ID, and line items, and inspect validated JSON without manual spreadsheets"
                )}
              </p>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setDragging(false);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                handleFiles(e.dataTransfer.files);
              }}
              className={`relative overflow-hidden rounded-3xl border bg-surface p-5 transition-colors ${
                dragging
                  ? "border-accent ring-2 ring-accent/30"
                  : "border-subtle hover:border-strong"
              }`}
              style={{ boxShadow: "var(--shadow-soft)" }}
            >
              {(dragging || isBusy) && (
                <div
                  aria-hidden="true"
                  className="animate-scan-sweep pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] bg-accent shadow-[0_0_16px_var(--accent)]"
                />
              )}

              <input
                ref={inputRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.xml,.txt,application/pdf,image/jpeg,image/png,image/webp,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/xml,text/xml,text/plain"
                multiple
                className="hidden"
                onChange={(e) => handleFiles(e.target.files)}
              />

              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-kraft-soft text-kraft-ink">
                  <ScannerIcon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-primary">
                    {dragging
                      ? tx("Solte o arquivo para escanear", "Drop file to scan")
                      : tx("Bandeja multi-formato", "Multi-format tray")}
                  </p>
                  <p className="mt-0.5 flex items-start gap-1.5 text-xs text-muted">
                    <span>
                      {tx(
                        "SHA-256: impress\u00e3o digital do PDF que impede subir a mesma nota duas vezes",
                        "SHA-256: unique PDF fingerprint that blocks duplicate uploads"
                      )}
                    </span>
                    <span
                      title={tx(
                        "Se o mesmo arquivo for enviado novamente na sess\u00e3o, a API retorna HTTP 409 e protege os totais.",
                        "Re-uploading the exact same file in this session returns HTTP 409 so totals are never double-counted."
                      )}
                      className="mt-0.5 inline-flex h-4 w-4 shrink-0 cursor-help items-center justify-center rounded-full border border-subtle bg-surface-paper font-mono text-[9px] font-bold text-secondary"
                    >
                      ?
                    </span>
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-5 text-xs font-semibold text-accent-ink transition-all hover:bg-accent-hover active:scale-[0.98]"
                >
                  <span>{tx("Enviar arquivo", "Upload file")}</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </button>
                <a
                  href="/sample-invoice.pdf"
                  download="sample-invoice.pdf"
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-subtle bg-surface-paper px-4 text-xs font-medium text-secondary transition-colors hover:border-strong hover:text-primary"
                >
                  <DownloadTrayIcon className="h-3.5 w-3.5" />
                  <span>{tx("Baixar exemplo", "Download sample")}</span>
                </a>
              </div>

              {queue.length > 0 && (
                <div className="mt-4 border-t border-dashed border-subtle pt-3">
                  <ul className="space-y-2">
                    {queue.slice(0, 4).map((item) => {
                      const isUploading = item.status === "uploading";
                      const isOk = item.status === "success";
                      const isWarn =
                        item.status === "duplicate" || item.status === "rate_limit";
                      return (
                        <li
                          key={item.id}
                          className="rounded-2xl border border-subtle bg-surface-paper px-3 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              {isUploading ? (
                                <SpinnerRing className="h-3.5 w-3.5 shrink-0 text-accent" />
                              ) : isOk ? (
                                <CheckTickIcon className="h-3.5 w-3.5 shrink-0 text-status-ok" />
                              ) : isWarn ? (
                                <WarningTriIcon className="h-3.5 w-3.5 shrink-0 text-warning" />
                              ) : (
                                <WarningTriIcon className="h-3.5 w-3.5 shrink-0 text-danger" />
                              )}
                              <span className="truncate font-mono text-[11px] font-medium text-primary">
                                {item.filename}
                              </span>
                            </div>
                            {!isUploading && (
                              <button
                                type="button"
                                onClick={() => {
                                  clearItemTimers(item.id);
                                  setQueue((prev) => prev.filter((q) => q.id !== item.id));
                                }}
                                aria-label={tx("Fechar", "Dismiss")}
                                className="rounded-full p-0.5 text-muted hover:text-primary"
                              >
                                <CloseCrossIcon className="h-3 w-3" />
                              </button>
                            )}
                          </div>
                          <p
                            className={`mt-1 text-[11px] ${
                              isOk
                                ? "text-status-ok"
                                : isWarn
                                  ? "text-warning"
                                  : isUploading
                                    ? "text-muted"
                                    : "text-danger"
                            }`}
                          >
                            {item.message}
                          </p>
                          {isUploading && (
                            <div className="mt-2 space-y-1">
                              <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                                <div className="animate-signal-bar h-full w-1/3 rounded-full bg-accent" />
                              </div>
                              <div className="grid grid-cols-4 font-mono text-[9px] uppercase tracking-[0.06em]">
                                {steps.map((s, i) => (
                                  <span
                                    key={s}
                                    className={
                                      i === item.step
                                        ? "font-semibold text-accent"
                                        : i < item.step
                                          ? "text-secondary"
                                          : "text-muted/65"
                                    }
                                  >
                                    {s}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative">
              {stackDocs.length > 1 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-2.5 right-5 -bottom-2.5 left-5 hidden rounded-3xl border border-kraft-border/70 bg-kraft-soft/75 sm:block"
                />
              )}

              <div
                key={swapTick}
                className={`${swapAnimClass} relative z-10 overflow-hidden rounded-3xl border border-subtle bg-surface`}
                style={{ boxShadow: "var(--shadow-float)" }}
              >
                {activeDoc ? (
                  <>
                    <div className="dp-kraft-band flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] opacity-80">
                          <span>{activeDoc.invoice_number || tx("NOTA FISCAL", "INVOICE")}</span>
                          <span>{"\u00b7"}</span>
                          <span>{formatDateLocal(activeDoc.issue_date, locale)}</span>
                        </div>
                        <h2 className="mt-1 truncate font-display text-xl font-bold tracking-[-0.02em] text-primary">
                          {activeDoc.issuer_name || activeDoc.filename}
                        </h2>
                        <p className="truncate font-mono text-[11px] opacity-85 tabular-nums">
                          {activeDoc.issuer_tax_id || activeDoc.filename}
                        </p>
                      </div>

                      <div
                        className="inline-flex w-fit shrink-0 items-center rounded-full border border-kraft-border bg-surface/90 p-1 text-[11px] font-semibold"
                        role="tablist"
                      >
                        <button
                          type="button"
                          role="tab"
                          aria-selected={previewMode === "card"}
                          onClick={() => setPreviewMode("card")}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition-colors ${
                            previewMode === "card"
                              ? "bg-espresso text-espresso-ink"
                              : "text-secondary hover:text-primary"
                          }`}
                        >
                          <ReceiptIcon className="h-3.5 w-3.5" />
                          <span>{tx("Resumo", "Summary")}</span>
                        </button>
                        <button
                          type="button"
                          role="tab"
                          aria-selected={previewMode === "json"}
                          onClick={() => setPreviewMode("json")}
                          title={tx(
                            "Estrutura de dados validada (JSON), pronta para integrar em ERPs, planilhas ou APIs",
                            "Schema-validated JSON data ready to integrate into ERPs, spreadsheets, or APIs"
                          )}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 transition-colors ${
                            previewMode === "json"
                              ? "bg-espresso text-espresso-ink"
                              : "text-secondary hover:text-primary"
                          }`}
                        >
                          <CodeBracesIcon className="h-3.5 w-3.5" />
                          <span>{tx("JSON ao vivo", "Live JSON")}</span>
                        </button>
                      </div>
                    </div>

                    <div className="p-5 sm:p-6">
                      {/* Area interna com altura travada para nunca deslocar setas/chips */}
                      <div className="dp-scroll-thin h-[268px] overflow-y-auto pr-1 sm:h-[248px]">
                        {previewMode === "card" ? (
                          <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                              <div className="rounded-2xl border border-subtle/60 bg-surface-paper px-3.5 py-2.5">
                                <span className="block font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                                  {tx("Categoria", "Category")}
                                </span>
                                <span className="mt-0.5 block truncate text-xs font-semibold text-primary">
                                  {activeDoc.category || "\u2014"}
                                </span>
                              </div>
                              <div className="rounded-2xl border border-subtle/60 bg-surface-paper px-3.5 py-2.5">
                                <span className="block font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                                  {tx("Itens extra\u00eddos", "Line items")}
                                </span>
                                <span className="mt-0.5 block font-mono text-xs font-semibold text-primary tabular-nums">
                                  {activeItems.length}
                                </span>
                              </div>
                              <div className="col-span-2 rounded-2xl border border-subtle/60 bg-surface-paper px-3.5 py-2.5 sm:col-span-1">
                                <span className="block font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                                  {tx("Situa\u00e7\u00e3o", "Status")}
                                </span>
                                <span
                                  className={`mt-0.5 inline-flex items-center gap-1 text-xs font-semibold ${
                                    activeDoc.status === "processed"
                                      ? "flex items-center gap-1.5 text-primary dark:text-status-ok"
                                      : "text-danger"
                                  }`}
                                ><span className={`h-1.5 w-1.5 shrink-0 rounded-full ${activeDoc.status === "processed" ? "bg-status-ok" : "bg-danger"}`} />
                                  {activeDoc.status === "processed"
                                    ? activeMatches
                                      ? tx("Soma conferida", "Totals tie out")
                                      : tx("Processado", "Processed")
                                    : tx("Falha", "Failed")}
                                </span>
                              </div>
                            </div>

                            {activeItems.length > 0 ? (
                              <div className="rounded-2xl border border-subtle bg-surface-paper p-3.5">
                                <p className="mb-2 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-muted">
                                  {tx("Principais itens da nota", "Invoice line preview")}
                                </p>
                                <div className="space-y-2">
                                  {activeItems.slice(0, 4).map((item, i) => (
                                    <div
                                      key={i}
                                      className="flex items-baseline justify-between gap-4 text-xs"
                                    >
                                      <span className="truncate text-secondary">
                                        <span className="font-mono font-semibold text-primary">
                                          {item.quantity}x
                                        </span>{" "}
                                        {item.description}
                                      </span>
                                      <span className="shrink-0 font-mono font-semibold text-primary tabular-nums">
                                        {formatMoney(item.total_price, locale, activeDoc.currency)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : (
                              <div className="flex h-[126px] items-center justify-center rounded-2xl border border-dashed border-subtle bg-surface-paper text-xs text-muted">
                                {tx("Sem itens discriminados nesta nota", "No itemized rows in this invoice")}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex h-full flex-col gap-2">
                            <p className="text-[11px] text-muted">
                              {tx(
                                "Estrutura de dados validada por schema Pydantic, pronta para APIs, planilhas ou sistemas ERP.",
                                "Schema-validated JSON data ready to plug into APIs, spreadsheets, or ERP systems."
                              )}
                            </p>
                            <div className="min-h-0 flex-1">
                              <JsonViewer
                                content={JSON.stringify(activeDoc, null, 2)}
                                wrap={true}
                                maxHeightClass="h-full"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-t border-subtle pt-4">
                        <div>
                          <span className="block font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                            {tx("Valor total da nota", "Invoice total")}
                          </span>
                          <span className="font-display text-[32px] leading-tight font-bold tracking-[-0.03em] text-primary tabular-nums">
                            {formatMoney(activeDoc.total_amount, locale, activeDoc.currency)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => onOpenDocument(activeDoc)}
                          className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-5 text-xs font-semibold text-accent-ink transition-all hover:bg-accent-hover active:scale-[0.98]"
                        >
                          <span>{tx("Abrir dossi\u00ea completo", "Open full invoice")}</span>
                          <ArrowRightIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="flex h-[396px] flex-col items-center justify-center p-8 text-center">
                    <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-kraft-soft text-kraft-ink">
                      <ReceiptIcon className="h-6 w-6" />
                    </div>
                    <h2 className="font-display text-xl font-semibold text-primary">
                      {tx("Sua pr\u00f3xima nota aparece aqui", "Your next invoice lands here")}
                    </h2>
                    <p className="mx-auto mt-2 max-w-sm text-sm text-secondary">
                      {tx(
                        "Baixe o arquivo de exemplo ao lado e solte na bandeja para ver o resumo e o JSON ao vivo",
                        "Download the sample PDF next door and drop it in the tray to inspect the summary and live JSON"
                      )}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {stackDocs.length > 1 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-1 items-center gap-2 overflow-x-auto pb-1">
                  {stackDocs.map((doc, idx) => {
                    const isSelected = idx === safeIdx;
                    const label = doc.issuer_name || doc.filename;
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        onClick={() =>
                          handleSelectIndex(idx, idx >= safeIdx ? "next" : "prev")
                        }
                        className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-3 py-1.5 text-left transition-all ${
                          isSelected
                            ? "border-accent bg-surface text-primary shadow-sm ring-2 ring-accent/20"
                            : "border-kraft-border/80 bg-surface/75 text-secondary hover:bg-surface hover:text-primary"
                        }`}
                      >
                        <span
                          className={`flex h-6 w-6 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                            isSelected
                              ? "bg-espresso text-espresso-ink"
                              : "bg-surface-muted text-secondary"
                          }`}
                        >
                          {getInitials(label)}
                        </span>
                        <span className="text-xs font-semibold">
                          {shortVendorName(label)}
                        </span>
                        <span className="hidden font-mono text-[10px] text-muted tabular-nums sm:inline">
                          {formatMoney(doc.total_amount, locale, doc.currency)}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="inline-flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSelectIndex(safeIdx - 1, "prev")}
                    aria-label={tx("Nota anterior", "Previous invoice")}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-kraft-border bg-surface text-primary transition-colors hover:border-accent hover:text-accent"
                  >
                    <ChevronLeftIcon className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectIndex(safeIdx + 1, "next")}
                    aria-label={tx("Pr\u00f3xima nota", "Next invoice")}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-kraft-border bg-surface text-primary transition-colors hover:border-accent hover:text-accent"
                  >
                    <ChevronRightIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Faixa curta em kraft: Como funciona (PDF -> SHA-256 -> JSON) */}
      <div className="mt-4 grid grid-cols-1 gap-3 rounded-3xl border border-kraft-border bg-kraft-soft/90 p-4 sm:grid-cols-3 sm:p-5 dark:bg-surface">
        {howItWorks.map((step) => (
          <div
            key={step.badge}
            className="flex items-start gap-3 rounded-2xl border border-subtle/80 bg-surface/85 px-4 py-3 dark:bg-surface-paper"
          >
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-espresso px-2.5 py-1 font-mono text-[10px] font-bold tracking-[0.06em] text-espresso-accent">
              {step.badge === "SHA-256" && <ShieldLockIcon className="h-3.5 w-3.5" />}
              <span>{step.badge}</span>
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-primary">{step.title}</p>
              <p className="mt-0.5 text-[11px] leading-relaxed text-secondary">
                {step.desc}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}