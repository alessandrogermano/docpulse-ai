"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileText,
  Loader2,
  X,
} from "lucide-react";
import {
  ApiError,
  downloadDocumentFile,
  getDocument,
} from "@/services/api";
import type { DocumentRecord } from "@/types/document";
import { useTranslation } from "@/i18n/LanguageContext";

interface DocumentDetailDrawerProps {
  documentId: string | null;
  initialDocument: DocumentRecord | null;
  onClose: () => void;
}

export function DocumentDetailDrawer({
  documentId,
  initialDocument,
  onClose,
}: DocumentDetailDrawerProps) {
  const { locale, t } = useTranslation();
  const [doc, setDoc] = useState<DocumentRecord | null>(initialDocument);
  const [activeTab, setActiveTab] = useState<"executive" | "json">("executive");
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setDoc(initialDocument);
    setActiveTab("executive");
    setDownloadError(null);
    setCopied(false);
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
        // Mantem initialDocument se falhar a sincronizacao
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

  const formatMoney = (
    val: string | number | null | undefined,
    currency = "BRL"
  ) => {
    if (val === null || val === undefined || val === "") return "—";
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
      if (err instanceof ApiError) {
        setDownloadError(err.detail);
      } else {
        setDownloadError(
          locale === "pt" ? "Erro ao baixar PDF." : "Failed to download PDF."
        );
      }
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(doc, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignora falha de clipboard
    }
  };

  const isProcessed = doc.status === "processed";
  const items = Array.isArray(doc.extracted_items) ? doc.extracted_items : [];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop discreto */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-black/40 backdrop-blur-[1px] transition-opacity"
      />

      {/* Gaveta Lateral */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t.drawer.title}
        className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-subtle bg-surface shadow-2xl"
      >
        {/* Cabecalho */}
        <div className="flex items-start justify-between gap-3 border-b border-subtle px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate text-base font-bold tracking-tight text-primary">
                {doc.issuer_name || doc.filename}
              </h2>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  isProcessed
                    ? "bg-accent-soft text-accent"
                    : "bg-danger-soft text-danger"
                }`}
              >
                {isProcessed ? t.table.statusProcessed : t.table.statusFailed}
              </span>
              {loading && (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-accent" />
              )}
            </div>
            <p className="mt-1 truncate font-mono text-[11px] text-muted">
              {doc.filename}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.drawer.close}
            className="shrink-0 rounded-lg border border-subtle bg-canvas p-2 text-secondary transition hover:bg-surface-muted hover:text-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Abas */}
        <div className="flex gap-1 border-b border-subtle px-6">
          <button
            type="button"
            onClick={() => setActiveTab("executive")}
            className={`inline-flex items-center gap-2 border-b-2 px-3 py-3 text-xs font-semibold transition ${
              activeTab === "executive"
                ? "border-accent text-accent"
                : "border-transparent text-muted hover:text-primary"
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{t.drawer.tabExecutive}</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("json")}
            className={`inline-flex items-center gap-2 border-b-2 px-3 py-3 text-xs font-semibold transition ${
              activeTab === "json"
                ? "border-accent text-accent"
                : "border-transparent text-muted hover:text-primary"
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5" />
            <span>{t.drawer.tabJson}</span>
          </button>
        </div>

        {/* Conteudo */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === "executive" ? (
            <div className="space-y-6">
              {doc.error_message && (
                <div className="rounded-lg border border-danger/30 bg-danger-soft px-4 py-3 text-xs text-danger">
                  <p className="font-semibold">
                    {locale === "pt" ? "Erro no processamento" : "Processing error"}
                  </p>
                  <p className="mt-1 opacity-90">{doc.error_message}</p>
                </div>
              )}

              {/* Resumo de Campos */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-subtle bg-canvas p-3.5">
                  <span className="text-[11px] font-medium text-muted">
                    {t.drawer.taxId}
                  </span>
                  <p className="mt-1 font-mono text-sm font-semibold text-primary">
                    {doc.issuer_tax_id || "—"}
                  </p>
                </div>

                <div className="rounded-lg border border-subtle bg-canvas p-3.5">
                  <span className="text-[11px] font-medium text-muted">
                    {t.drawer.invoiceNumber}
                  </span>
                  <p className="mt-1 font-mono text-sm font-semibold text-primary">
                    {doc.invoice_number || "—"}
                  </p>
                </div>

                <div className="rounded-lg border border-subtle bg-canvas p-3.5">
                  <span className="text-[11px] font-medium text-muted">
                    {t.drawer.issueDate}
                  </span>
                  <p className="mt-1 text-sm font-semibold text-primary tabular-nums">
                    {doc.issue_date || "—"}
                  </p>
                </div>

                <div className="rounded-lg border border-subtle bg-canvas p-3.5">
                  <span className="text-[11px] font-medium text-muted">
                    {t.drawer.category}
                  </span>
                  <p className="mt-1 text-sm font-semibold text-primary">
                    {doc.category || "—"}
                  </p>
                </div>

                <div className="rounded-lg border border-accent-border bg-accent-soft p-4 sm:col-span-2">
                  <span className="text-[11px] font-medium text-accent">
                    {t.drawer.totalAmount}
                  </span>
                  <p className="mt-1 text-2xl font-bold tracking-tight text-primary tabular-nums">
                    {formatMoney(doc.total_amount, doc.currency)}
                  </p>
                </div>
              </div>

              {/* Itens Extraidos */}
              <div>
                <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-muted">
                  {t.drawer.itemsTitle} ({items.length})
                </h3>

                {items.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-subtle bg-canvas p-4 text-xs text-muted">
                    {t.drawer.noItems}
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-subtle">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="border-b border-subtle bg-canvas text-[11px] font-medium uppercase tracking-wider text-muted">
                        <tr>
                          <th className="px-3.5 py-2.5">
                            {t.drawer.itemDescription}
                          </th>
                          <th className="px-3.5 py-2.5 text-right">
                            {t.drawer.itemQty}
                          </th>
                          <th className="px-3.5 py-2.5 text-right">
                            {t.drawer.itemUnitPrice}
                          </th>
                          <th className="px-3.5 py-2.5 text-right">
                            {t.drawer.itemTotal}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-subtle bg-surface">
                        {items.map((item, idx) => (
                          <tr key={idx}>
                            <td className="px-3.5 py-2.5 font-medium text-primary">
                              {item.description}
                            </td>
                            <td className="px-3.5 py-2.5 text-right text-secondary tabular-nums">
                              {item.quantity}
                            </td>
                            <td className="px-3.5 py-2.5 text-right text-secondary tabular-nums">
                              {formatMoney(item.unit_price, doc.currency)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-semibold text-primary tabular-nums">
                              {formatMoney(item.total_price, doc.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Download PDF original (Valet Key) */}
              <div className="pt-1">
                <button
                  type="button"
                  disabled={downloading || !doc.storage_key}
                  onClick={handleDownloadPdf}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-50 dark:text-[#0e0f11]"
                >
                  {downloading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  <span>
                    {downloading ? t.drawer.downloadingPdf : t.drawer.downloadPdf}
                  </span>
                </button>
                {downloadError && (
                  <p className="mt-2 text-center text-xs text-danger">
                    {downloadError}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-muted">
                  application/json • UTF-8
                </span>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-secondary transition hover:border-strong hover:text-primary"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-accent" />
                      <span className="text-accent">{t.drawer.copiedJson}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{t.drawer.copyJson}</span>
                    </>
                  )}
                </button>
              </div>

              <pre className="overflow-x-auto rounded-lg border border-[#262a30] bg-[#111316] p-4 font-mono text-xs leading-relaxed text-[#e6e5e0]">
                {JSON.stringify(doc, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}