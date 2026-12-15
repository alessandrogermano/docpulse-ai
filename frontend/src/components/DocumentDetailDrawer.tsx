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
import type { DocumentRecord } from "@/types/document";
import {
  ApiError,
  downloadDocumentFile,
  getDocument,
} from "@/services/api";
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
        // Mantem initialDocument se falhar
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

  const hasItems = Boolean(doc.extracted_items && doc.extracted_items.length > 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
      />

      {/* Gaveta Lateral */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label={t.drawer.title}
        className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l border-slate-200/90 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#09101f]"
      >
        {/* Cabecalho da gaveta */}
        <div className="flex items-center justify-between border-b border-slate-200/90 px-6 py-4 dark:border-slate-800">
          <div className="min-w-0 pr-4">
            <div className="flex items-center gap-2.5">
              <h2 className="truncate text-base font-bold tracking-tight text-slate-900 dark:text-white">
                {doc.issuer_name || doc.filename}
              </h2>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                  doc.status === "processed"
                    ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                    : "bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                }`}
              >
                {doc.status === "processed"
                  ? t.table.statusProcessed
                  : t.table.statusFailed}
              </span>
              {loading && (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-600" />
              )}
            </div>
            <p className="mt-0.5 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {doc.filename}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t.drawer.close}
            className="rounded-xl border border-slate-200 p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Abas */}
        <div className="flex gap-1 border-b border-slate-200/90 px-6 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab("executive")}
            className={`inline-flex items-center gap-2 border-b-2 px-3 py-3 text-xs font-semibold transition ${
              activeTab === "executive"
                ? "border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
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
                ? "border-blue-600 text-blue-600 dark:border-blue-400 dark:text-blue-400"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5" />
            <span>{t.drawer.tabJson}</span>
          </button>
        </div>

        {/* Conteudo rolavel */}
        <div className="flex-1 overflow-y-auto p-6">
          {activeTab === "executive" ? (
            <div className="space-y-6">
              {/* Resumo de Campos */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t.drawer.issuer}
                  </span>
                  <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                    {doc.issuer_name || "—"}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t.drawer.taxId}
                  </span>
                  <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-white">
                    {doc.issuer_tax_id || "—"}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t.drawer.invoiceNumber}
                  </span>
                  <p className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-white">
                    {doc.invoice_number || "—"}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t.drawer.issueDate}
                  </span>
                  <p className="mt-1 text-sm font-semibold text-slate-900 tabular-nums dark:text-white">
                    {doc.issue_date || "—"}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/70">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t.drawer.category}
                  </span>
                  <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                    {doc.category || "—"}
                  </p>
                </div>

                <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50/70 p-3.5 dark:border-blue-500/30 dark:from-blue-950/60 dark:to-indigo-950/40">
                  <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                    {t.drawer.totalAmount}
                  </span>
                  <p className="mt-1 text-lg font-bold text-blue-950 tabular-nums dark:text-white">
                    {formatMoney(doc.total_amount, doc.currency)}
                  </p>
                </div>
              </div>

              {/* Itens Extraidos (com Skeleton enquanto sincroniza se vazio) */}
              <div>
                <h3 className="mb-3 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t.drawer.itemsTitle} ({doc.extracted_items?.length || 0})
                </h3>

                {loading && !hasItems ? (
                  <div className="overflow-hidden rounded-xl border border-slate-200/90 dark:border-slate-800">
                    <div className="divide-y divide-slate-200/80 dark:divide-slate-800">
                      {[1, 2, 3].map((itemSk) => (
                        <div
                          key={itemSk}
                          className="flex animate-pulse items-center justify-between px-3.5 py-3"
                        >
                          <div className="h-3.5 w-48 rounded bg-slate-200 dark:bg-slate-800" />
                          <div className="flex gap-4">
                            <div className="h-3.5 w-8 rounded bg-slate-200/80 dark:bg-slate-800/80" />
                            <div className="h-3.5 w-16 rounded bg-slate-200/80 dark:bg-slate-800/80" />
                            <div className="h-3.5 w-20 rounded bg-slate-200 dark:bg-slate-800" />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : !hasItems ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    {t.drawer.noItems}
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200/90 dark:border-slate-800">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] font-semibold text-slate-500 dark:bg-slate-900 dark:text-slate-400">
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
                      <tbody className="divide-y divide-slate-200/80 dark:divide-slate-800">
                        {doc.extracted_items!.map((item, idx) => (
                          <tr
                            key={idx}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40"
                          >
                            <td className="px-3.5 py-2.5 font-medium text-slate-800 dark:text-slate-200">
                              {item.description}
                            </td>
                            <td className="px-3.5 py-2.5 text-right text-slate-600 tabular-nums dark:text-slate-300">
                              {item.quantity}
                            </td>
                            <td className="px-3.5 py-2.5 text-right text-slate-600 tabular-nums dark:text-slate-300">
                              {formatMoney(item.unit_price, doc.currency)}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-semibold text-slate-900 tabular-nums dark:text-white">
                              {formatMoney(item.total_price, doc.currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="border-t border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-900/80">
                        <tr>
                          <td
                            colSpan={3}
                            className="px-3.5 py-2.5 text-right text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                          >
                            {t.drawer.totalAmount}
                          </td>
                          <td className="px-3.5 py-2.5 text-right font-bold text-slate-900 tabular-nums dark:text-white">
                            {formatMoney(doc.total_amount, doc.currency)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>

              {/* Download PDF original */}
              <div className="pt-1">
                <button
                  type="button"
                  disabled={downloading || !doc.storage_key}
                  onClick={handleDownloadPdf}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-3 text-xs font-semibold text-white shadow-md shadow-blue-600/20 transition hover:from-blue-500 hover:to-indigo-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {downloading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4" />
                  )}
                  <span>
                    {downloading
                      ? t.drawer.downloadingPdf
                      : t.drawer.downloadPdf}
                  </span>
                </button>
                {downloadError && (
                  <p className="mt-2 text-center text-xs text-rose-600 dark:text-rose-400">
                    {downloadError}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  application/json • UTF-8
                </span>
                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {t.drawer.copiedJson}
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{t.drawer.copyJson}</span>
                    </>
                  )}
                </button>
              </div>

              <pre className="overflow-x-auto rounded-2xl border border-slate-800 bg-[#050914] p-4 font-mono text-xs leading-relaxed text-emerald-300 shadow-inner">
                {JSON.stringify(doc, null, 2)}
              </pre>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}