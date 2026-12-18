"use client";

import React, { useEffect, useState } from "react";
import {
  CheckTickIcon,
  CloseCrossIcon,
  CodeBracesIcon,
  CopySheetsIcon,
  DownloadTrayIcon,
  ReceiptIcon,
  SpinnerRing,
  WarningTriIcon,
} from "@/components/BrandIcons";
import { JsonViewer } from "@/components/JsonViewer";
import type { DocumentRecord } from "@/types/document";
import {
  ApiError,
  downloadDocumentFile,
  getDocument,
} from "@/services/api";
import { useTranslation } from "@/i18n/LanguageContext";

type ExtendedDoc = DocumentRecord & {
  file_hash?: string | null;
  created_at?: string | null;
  error_message?: string | null;
};

interface DocumentDetailDrawerProps {
  documentId: string | null;
  initialDocument: DocumentRecord | null;
  onClose: () => void;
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

export function DocumentDetailDrawer({
  documentId,
  initialDocument,
  onClose,
}: DocumentDetailDrawerProps) {
  const { locale, t } = useTranslation();
  const tx = (pt: string, en: string) => (locale === "pt" ? pt : en);

  const [doc, setDoc] = useState<DocumentRecord | null>(initialDocument);
  const [activeTab, setActiveTab] = useState<"executive" | "json">("executive");
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [copiedJson, setCopiedJson] = useState(false);
  const [copiedHash, setCopiedHash] = useState(false);
  const [wrapJson, setWrapJson] = useState(true);
  const [highlightItems, setHighlightItems] = useState(false);

  useEffect(() => {
    setDoc(initialDocument);
    setActiveTab("executive");
    setDownloadError(null);
    setCopiedJson(false);
    setCopiedHash(false);
    setHighlightItems(false);
  }, [documentId, initialDocument]);

  useEffect(() => {
    if (!documentId) return;
    let active = true;
    setLoading(true);
    getDocument(documentId)
      .then((fresh) => {
        if (active) setDoc(fresh);
      })
      .catch(() => {
        // Mantem initialDocument
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [documentId]);

  useEffect(() => {
    if (!documentId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [documentId, onClose]);

  if (!documentId || !doc) return null;

  const ext = doc as ExtendedDoc;
  const formatMoney = (val: string | number | null | undefined, currency = "BRL") => {
    if (val === null || val === undefined || val === "") return "\u2014";
    const num = typeof val === "number" ? val : Number(val);
    if (!Number.isFinite(num)) return String(val);
    try {
      return new Intl.NumberFormat(locale === "pt" ? "pt-BR" : "en-US", {
        style: "currency",
        currency: currency || "BRL",
      }).format(num);
    } catch {
      return `${currency} ${num.toFixed(2)}`;
    }
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      await downloadDocumentFile(doc.id, doc.filename);
    } catch (err) {
      if (err instanceof ApiError) setDownloadError(err.detail);
      else setDownloadError(tx("Erro ao baixar PDF", "Failed to download PDF"));
    } finally {
      setDownloading(false);
    }
  };

  const focusItemsCheck = () => {
    const el = document.getElementById("drawer-items-section");
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightItems(true);
    window.setTimeout(() => setHighlightItems(false), 1600);
  };

  const jsonPretty = JSON.stringify(doc, null, 2);
  const jsonLineCount = jsonPretty.split("\n").length;

  const copyText = async (text: string, onDone: (v: boolean) => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone(true);
      window.setTimeout(() => onDone(false), 1800);
    } catch {
      // Ignora erro de clipboard
    }
  };

  const isProcessed = doc.status === "processed";
  const items = Array.isArray(doc.extracted_items) ? doc.extracted_items : [];
  const itemsSum = items.reduce((acc, item) => acc + (Number(item.total_price) || 0), 0);
  const docTotal = Number(doc.total_amount ?? 0) || 0;
  const diff = Math.abs(itemsSum - docTotal);
  const reconciled = items.length > 0 && diff < 0.02;

  const receiptFields = [
    { label: t.drawer.issuer, value: doc.issuer_name || "\u2014", mono: false },
    { label: t.drawer.taxId, value: doc.issuer_tax_id || "\u2014", mono: true },
    { label: t.drawer.invoiceNumber, value: doc.invoice_number || "\u2014", mono: true },
    { label: t.drawer.issueDate, value: formatDateLocal(doc.issue_date, locale), mono: true },
    { label: t.drawer.category, value: doc.category || "\u2014", mono: false },
    {
      label: tx("Registrado em", "Ingested on"),
      value: formatDateLocal(ext.created_at, locale),
      mono: true,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        onClick={onClose}
        className="dp-fade-enter fixed inset-0 bg-[#0d0e11]/65 backdrop-blur-[4px]"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t.drawer.title}
        className="dp-drawer-enter relative z-10 flex h-full w-full max-w-2xl flex-col overflow-hidden border-l border-subtle bg-canvas shadow-2xl sm:rounded-l-[28px]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-subtle bg-surface px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                {tx("Dossi\u00ea", "Invoice")}
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                  isProcessed ? "bg-status-ok-soft text-status-ok" : "bg-danger-soft text-danger"
                }`}
              >
                {isProcessed ? t.table.statusProcessed : t.table.statusFailed}
              </span>
              {loading && <SpinnerRing className="h-3.5 w-3.5 text-accent" />}
            </div>
            <h2 className="mt-1.5 truncate font-display text-lg font-bold tracking-tight text-primary">
              {doc.issuer_name || doc.filename}
            </h2>
            <p className="truncate font-mono text-[11px] text-muted">{doc.filename}</p>
          </div>

          <div className="flex items-center gap-2">
            <kbd className="hidden rounded-full border border-subtle bg-surface-paper px-2.5 py-0.5 font-mono text-[10px] text-muted sm:inline-block">
              ESC
            </kbd>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.drawer.close}
              className="rounded-full border border-subtle bg-surface-paper p-2 text-secondary transition-colors hover:border-strong hover:text-primary"
            >
              <CloseCrossIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="border-b border-subtle bg-surface px-5 py-2.5 sm:px-6">
          <div className="inline-flex items-center rounded-full border border-subtle bg-surface-paper p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab("executive")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition-colors ${
                activeTab === "executive"
                  ? "bg-espresso text-espresso-ink"
                  : "text-secondary hover:text-primary"
              }`}
            >
              <ReceiptIcon className="h-3.5 w-3.5" />
              <span>{t.drawer.tabExecutive}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("json")}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 transition-colors ${
                activeTab === "json"
                  ? "bg-espresso text-espresso-ink"
                  : "text-secondary hover:text-primary"
              }`}
            >
              <CodeBracesIcon className="h-3.5 w-3.5" />
              <span>{t.drawer.tabJson}</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6">
          {activeTab === "executive" ? (
            <div className="space-y-6">
              {!isProcessed && ext.error_message && (
                <div className="flex items-start gap-2.5 rounded-2xl border border-danger-border bg-danger-soft px-4 py-3 text-xs text-danger">
                  <WarningTriIcon className="mt-0.5 h-4 w-4 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-semibold">{tx("Erro no processamento", "Processing error")}</p>
                    <p className="mt-0.5 break-words">{ext.error_message}</p>
                  </div>
                </div>
              )}

              <div className="dp-surface overflow-hidden rounded-3xl">
                <div className="dp-kraft-band flex flex-wrap items-center justify-between gap-2 px-5 py-3">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em]">
                    {doc.invoice_number || tx("DOCUMENTO FISCAL", "FISCAL DOCUMENT")}
                  </span>
                  {items.length > 0 && (
                    <button
                      type="button"
                      onClick={focusItemsCheck}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-[10px] font-semibold transition-transform active:scale-95 ${
                        reconciled
                          ? "bg-status-ok text-status-ok-ink"
                          : "bg-warning text-white"
                      }`}
                    >
                      <CheckTickIcon className="h-3 w-3" />
                      <span>
                        {reconciled
                          ? tx("Soma bate 100% \u00b7 ver itens", "Totals match \u00b7 see items")
                          : `${tx("Diferen\u00e7a", "Diff")}: ${formatMoney(diff, doc.currency)}`}
                      </span>
                    </button>
                  )}
                </div>

                <div className="space-y-2.5 p-5">
                  {receiptFields.map((field) => (
                    <div key={field.label} className="flex items-baseline text-xs">
                      <span className="shrink-0 text-secondary">{field.label}</span>
                      <span className="dp-leader" aria-hidden="true" />
                      <span
                        className={`max-w-[58%] truncate text-right font-semibold text-primary ${
                          field.mono ? "font-mono text-[11px] tabular-nums" : ""
                        }`}
                      >
                        {field.value}
                      </span>
                    </div>
                  ))}

                  {ext.file_hash && (
                    <div className="flex items-center text-xs">
                      <span className="shrink-0 text-secondary">SHA-256</span>
                      <span className="dp-leader" aria-hidden="true" />
                      <button
                        type="button"
                        onClick={() => void copyText(ext.file_hash || "", setCopiedHash)}
                        className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-surface-paper px-2.5 py-0.5 font-mono text-[11px] text-primary hover:text-accent"
                        title={tx("Copiar hash completo", "Copy full hash")}
                      >
                        <span>{ext.file_hash.slice(0, 14)}...</span>
                        {copiedHash ? (
                          <CheckTickIcon className="h-3 w-3 text-status-ok" />
                        ) : (
                          <CopySheetsIcon className="h-3 w-3 text-muted" />
                        )}
                      </button>
                    </div>
                  )}

                  <div className="dp-espresso-panel mt-5 flex items-center justify-between rounded-2xl px-5 py-4">
                    <div>
                      <span className="block font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-espresso-accent">
                        {t.drawer.totalAmount}
                      </span>
                      {items.length > 0 && (
                        <span className="font-mono text-[10px] text-espresso-muted tabular-nums">
                          {reconciled
                            ? tx("Diferen\u00e7a R$ 0,00", "Variance R$ 0.00")
                            : `${tx("Diferen\u00e7a", "Variance")}: ${formatMoney(diff, doc.currency)}`}
                        </span>
                      )}
                    </div>
                    <span className="font-display text-2xl font-bold tracking-tight text-espresso-ink tabular-nums">
                      {formatMoney(doc.total_amount, doc.currency)}
                    </span>
                  </div>
                </div>
              </div>

              <div
                id="drawer-items-section"
                className={`rounded-3xl transition-all duration-300 ${
                  highlightItems ? "ring-2 ring-accent ring-offset-4 ring-offset-canvas" : ""
                }`}
              >
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
                  <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-muted tabular-nums">
                    {t.drawer.itemsTitle} ({items.length})
                  </h3>

                  {items.length > 0 && (
                    <span
                      className={`font-mono text-[11px] font-semibold tabular-nums ${
                        reconciled ? "text-status-ok" : "text-warning"
                      }`}
                    >
                      {tx("Soma dos itens:", "Items sum:")} {formatMoney(itemsSum, doc.currency)}
                    </span>
                  )}
                </div>

                {items.length === 0 ? (
                  <p className="rounded-2xl border border-dashed border-subtle bg-surface px-4 py-3 text-xs text-muted">
                    {t.drawer.noItems}
                  </p>
                ) : (
                  <div className="dp-surface overflow-x-auto rounded-2xl">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="border-b border-subtle bg-surface-muted/60 font-mono text-[10px] uppercase tracking-[0.06em] text-muted">
                        <tr>
                          <th className="px-4 py-3 font-medium">{t.drawer.itemDescription}</th>
                          <th className="px-2.5 py-3 text-right font-medium">{t.drawer.itemQty}</th>
                          <th className="px-2.5 py-3 text-right font-medium">{t.drawer.itemUnitPrice}</th>
                          <th className="px-4 py-3 text-right font-medium">{t.drawer.itemTotal}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-subtle">
                        {items.map((item, idx) => (
                          <tr key={idx}>
                            <td className="px-4 py-3 font-medium text-primary">{item.description}</td>
                            <td className="px-2.5 py-3 text-right font-mono text-[11px] text-secondary tabular-nums whitespace-nowrap">
                              {item.quantity}
                            </td>
                            <td className="px-2.5 py-3 text-right font-mono text-[11px] text-secondary tabular-nums whitespace-nowrap">
                              {formatMoney(item.unit_price, doc.currency)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-[11px] font-semibold text-primary tabular-nums whitespace-nowrap">
                              {formatMoney(item.total_price, doc.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div>
                <button
                  type="button"
                  disabled={downloading || !doc.storage_key}
                  onClick={() => void handleDownloadPdf()}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-accent px-5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-45"
                >
                  {downloading ? (
                    <SpinnerRing className="h-4 w-4" />
                  ) : (
                    <DownloadTrayIcon className="h-4 w-4" />
                  )}
                  <span>{downloading ? t.drawer.downloadingPdf : t.drawer.downloadPdf}</span>
                </button>
                {downloadError && (
                  <p className="mt-2 text-center text-xs text-danger">{downloadError}</p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-2xl border border-kraft-border/70 bg-kraft-soft/65 px-4 py-2.5 text-xs text-secondary">
                {tx(
                  "Dados organizados em JSON validado (schema Pydantic), prontos para integrar com APIs, planilhas ou sistemas ERP.",
                  "Schema-validated JSON output ready to plug into APIs, spreadsheets, or ERP systems."
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                  application/json {"\u00b7"} {jsonLineCount} {tx("linhas", "lines")}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setWrapJson((prev) => !prev)}
                    className={`inline-flex h-8 items-center rounded-full border px-3 font-mono text-[10px] font-medium transition-colors ${
                      wrapJson
                        ? "border-accent-border bg-accent-soft text-accent"
                        : "border-subtle bg-surface text-secondary hover:border-strong"
                    }`}
                  >
                    {tx("Quebrar linhas", "Wrap lines")}
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyText(jsonPretty, setCopiedJson)}
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-subtle bg-surface px-3 text-[11px] font-medium text-primary hover:border-strong"
                  >
                    {copiedJson ? (
                      <>
                        <CheckTickIcon className="h-3.5 w-3.5 text-status-ok" />
                        <span className="text-status-ok">{t.drawer.copiedJson}</span>
                      </>
                    ) : (
                      <>
                        <CopySheetsIcon className="h-3.5 w-3.5 text-muted" />
                        <span>{t.drawer.copyJson}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <JsonViewer content={jsonPretty} wrap={wrapJson} />
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}