"use client";

import React, { useState } from "react";
import {
  Download,
  Eye,
  FileSpreadsheet,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { DocumentRecord } from "@/types/document";
import { useTranslation } from "@/i18n/LanguageContext";

interface DocumentsTableProps {
  documents: DocumentRecord[];
  loading: boolean;
  isProcessing?: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  startDate: string;
  onStartDateChange: (value: string) => void;
  endDate: string;
  onEndDateChange: (value: string) => void;
  onSelectDocument: (doc: DocumentRecord) => void;
  onDeleteDocument: (id: string) => Promise<void>;
}

const AVATAR_TONES = [
  "bg-blue-50 text-blue-700 ring-blue-500/20 dark:bg-blue-950/80 dark:text-blue-300 dark:ring-blue-400/25",
  "bg-indigo-50 text-indigo-700 ring-indigo-500/20 dark:bg-indigo-950/80 dark:text-indigo-300 dark:ring-indigo-400/25",
  "bg-teal-50 text-teal-700 ring-teal-500/20 dark:bg-teal-950/80 dark:text-teal-300 dark:ring-teal-400/25",
  "bg-violet-50 text-violet-700 ring-violet-500/20 dark:bg-violet-950/80 dark:text-violet-300 dark:ring-violet-400/25",
  "bg-amber-50 text-amber-700 ring-amber-500/20 dark:bg-amber-950/80 dark:text-amber-300 dark:ring-amber-400/25",
];

function getInitials(label: string) {
  const cleaned = label.replace(/[^a-zA-ZÀ-ÿ0-9\s]/g, "").trim();
  if (!cleaned) return "DF";
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getToneClass(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

export function DocumentsTable({
  documents,
  loading,
  isProcessing = false,
  search,
  onSearchChange,
  startDate,
  onStartDateChange,
  endDate,
  onEndDateChange,
  onSelectDocument,
  onDeleteDocument,
}: DocumentsTableProps) {
  const { locale, t } = useTranslation();
  const [deletingId, setDeletingId] = useState<string | null>(null);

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

  const hasFilters = Boolean(search || startDate || endDate);

  const clearAllFilters = () => {
    onSearchChange("");
    onStartDateChange("");
    onEndDateChange("");
  };

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(documents, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `docpulse-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsv = () => {
    const headers = [
      "id",
      "filename",
      "issuer_name",
      "issuer_tax_id",
      "invoice_number",
      "issue_date",
      "category",
      "currency",
      "total_amount",
      "status",
    ];
    const escapeCell = (v: unknown) => {
      const str = v === null || v === undefined ? "" : String(v);
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = documents.map((doc) =>
      [
        doc.id,
        doc.filename,
        doc.issuer_name,
        doc.issuer_tax_id,
        doc.invoice_number,
        doc.issue_date,
        doc.category,
        doc.currency,
        doc.total_amount,
        doc.status,
      ]
        .map(escapeCell)
        .join(",")
    );
    const csvContent = "\uFEFF" + [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `docpulse-export-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (!window.confirm(t.table.deleteConfirm)) return;
    setDeletingId(id);
    try {
      await onDeleteDocument(id);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white/95 p-6 shadow-sm ring-1 ring-slate-950/[0.02] dark:border-slate-800/90 dark:bg-[#0b1222]/95 dark:ring-white/[0.03]">
      {/* Cabecalho e Exportacao */}
      <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800/90 dark:text-slate-300">
            <FileSpreadsheet className="h-4 w-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                {t.table.title}
              </h2>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {documents.length}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={documents.length === 0}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span>{t.table.exportCsv}</span>
          </button>
          <button
            type="button"
            disabled={documents.length === 0}
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
            <span>{t.table.exportJson}</span>
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="relative md:col-span-6">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.table.searchPlaceholder}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pr-3 pl-10 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900/80 dark:text-white dark:focus:border-blue-500 dark:focus:bg-slate-900"
          />
        </div>

        <div className="flex items-center gap-2 md:col-span-3">
          <label className="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.table.fromDate}
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900/80 dark:text-white dark:focus:border-blue-500 dark:focus:bg-slate-900"
          />
        </div>

        <div className="flex items-center gap-2 md:col-span-3">
          <label className="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">
            {t.table.toDate}
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs text-slate-900 transition focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-900/80 dark:text-white dark:focus:border-blue-500 dark:focus:bg-slate-900"
          />
          {hasFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              title={t.table.clearFilters}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Loading (Skeletons Estruturados) / Empty / Listagem */}
      {loading && documents.length === 0 ? (
        <>
          {/* Skeleton Desktop */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/90 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:text-slate-500">
                  <th className="py-3 pr-3">{t.table.colIssuer}</th>
                  <th className="px-3 py-3">{t.table.colInvoice}</th>
                  <th className="px-3 py-3">{t.table.colDate}</th>
                  <th className="px-3 py-3">{t.table.colCategory}</th>
                  <th className="px-3 py-3 text-right">{t.table.colAmount}</th>
                  <th className="px-3 py-3">{t.table.colStatus}</th>
                  <th className="py-3 pl-3 text-right">{t.table.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {[1, 2, 3, 4].map((row) => (
                  <tr key={row} className="animate-pulse">
                    <td className="py-3.5 pr-3">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 shrink-0 rounded-xl bg-slate-200 dark:bg-slate-700/80" />
                        <div className="space-y-1.5">
                          <div className="h-3.5 w-40 rounded bg-slate-300 dark:bg-slate-700" />
                          <div className="h-2.5 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="h-3.5 w-24 rounded bg-slate-200 dark:bg-slate-700/80" />
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="h-3.5 w-20 rounded bg-slate-200 dark:bg-slate-700/80" />
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="h-6 w-28 rounded-lg bg-slate-200 dark:bg-slate-700/80" />
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="ml-auto h-4 w-20 rounded bg-slate-300 dark:bg-slate-700" />
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="h-5 w-20 rounded-full bg-slate-200 dark:bg-slate-700/80" />
                    </td>
                    <td className="py-3.5 pl-3">
                      <div className="ml-auto flex justify-end gap-1.5">
                        <div className="h-7 w-7 rounded-lg bg-slate-200 dark:bg-slate-800" />
                        <div className="h-7 w-7 rounded-lg bg-slate-200 dark:bg-slate-800" />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Skeleton Mobile */}
          <div className="space-y-3 md:hidden">
            {[1, 2, 3].map((card) => (
              <div
                key={card}
                className="animate-pulse rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-xl bg-slate-300 dark:bg-slate-700" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-32 rounded bg-slate-300 dark:bg-slate-700" />
                      <div className="h-2.5 w-24 rounded bg-slate-200 dark:bg-slate-800" />
                    </div>
                  </div>
                  <div className="h-5 w-16 rounded-full bg-slate-300 dark:bg-slate-700" />
                </div>
                <div className="mt-3.5 flex items-center justify-between">
                  <div className="h-3 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-4 w-20 rounded bg-slate-300 dark:bg-slate-700" />
                </div>
              </div>
            ))}
          </div>
        </>
      ) : documents.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/40 px-4 py-12 text-center dark:border-slate-800 dark:bg-slate-900/30">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
            {t.table.emptyTitle}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {t.table.emptySubtitle}
          </p>
        </div>
      ) : (
        <>
          {/* Tabela Desktop */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/90 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:text-slate-500">
                  <th className="py-3 pr-3">{t.table.colIssuer}</th>
                  <th className="px-3 py-3">{t.table.colInvoice}</th>
                  <th className="px-3 py-3">{t.table.colDate}</th>
                  <th className="px-3 py-3">{t.table.colCategory}</th>
                  <th className="px-3 py-3 text-right">{t.table.colAmount}</th>
                  <th className="px-3 py-3">{t.table.colStatus}</th>
                  <th className="py-3 pl-3 text-right">{t.table.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                {/* Linha Skeleton no topo enquanto a IA processa um novo arquivo */}
                {isProcessing && (
                  <tr className="animate-pulse bg-blue-50/35 dark:bg-blue-950/20">
                    <td className="py-3.5 pr-3">
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 shrink-0 rounded-xl bg-blue-200/80 dark:bg-blue-900/60" />
                        <div className="space-y-1.5">
                          <div className="h-3.5 w-44 rounded bg-blue-200/90 dark:bg-blue-800/70" />
                          <div className="h-2.5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="h-3.5 w-24 rounded bg-slate-200 dark:bg-slate-700/80" />
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="h-3.5 w-20 rounded bg-slate-200 dark:bg-slate-700/80" />
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="h-6 w-28 rounded-lg bg-slate-200 dark:bg-slate-700/80" />
                    </td>
                    <td className="px-3 py-3.5">
                      <div className="ml-auto h-4 w-20 rounded bg-blue-200/90 dark:bg-blue-800/70" />
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-100/80 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
                        {locale === "pt" ? "Extraindo..." : "Extracting..."}
                      </span>
                    </td>
                    <td className="py-3.5 pl-3">
                      <div className="ml-auto flex justify-end gap-1.5">
                        <div className="h-7 w-7 rounded-lg bg-slate-200 dark:bg-slate-800" />
                        <div className="h-7 w-7 rounded-lg bg-slate-200 dark:bg-slate-800" />
                      </div>
                    </td>
                  </tr>
                )}

                {documents.map((doc) => {
                  const displayName = doc.issuer_name || doc.filename;
                  const initials = getInitials(displayName);
                  const tone = getToneClass(displayName);

                  return (
                    <tr
                      key={doc.id}
                      onClick={() => onSelectDocument(doc)}
                      className="group cursor-pointer transition hover:bg-blue-50/40 dark:hover:bg-slate-800/45"
                    >
                      <td className="py-3.5 pr-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold ring-1 ${tone}`}
                          >
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900 transition group-hover:text-blue-600 dark:text-white dark:group-hover:text-blue-400">
                              {displayName}
                            </p>
                            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {doc.filename}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 font-mono text-slate-700 dark:text-slate-300">
                        {doc.invoice_number || "—"}
                      </td>
                      <td className="px-3 py-3.5 text-slate-600 tabular-nums dark:text-slate-300">
                        {doc.issue_date || "—"}
                      </td>
                      <td className="px-3 py-3.5">
                        {doc.category ? (
                          <span className="inline-flex rounded-lg bg-slate-100/90 px-2.5 py-1 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200/70 dark:bg-slate-800/90 dark:text-slate-300 dark:ring-slate-700/70">
                            {doc.category}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-right font-bold text-slate-900 tabular-nums dark:text-white">
                        {formatMoney(doc.total_amount, doc.currency)}
                      </td>
                      <td className="px-3 py-3.5">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            doc.status === "processed"
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-500/30"
                              : "bg-rose-50 text-rose-700 ring-1 ring-rose-600/20 dark:bg-rose-950/70 dark:text-rose-300 dark:ring-rose-500/30"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              doc.status === "processed"
                                ? "bg-emerald-500"
                                : "bg-rose-500"
                            }`}
                          />
                          {doc.status === "processed"
                            ? t.table.statusProcessed
                            : t.table.statusFailed}
                        </span>
                      </td>
                      <td className="py-3.5 pl-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectDocument(doc);
                            }}
                            title={t.table.viewDetails}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-950/70 dark:hover:text-blue-400"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === doc.id}
                            onClick={(e) => handleDelete(e, doc.id)}
                            title={t.table.deleteDoc}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Cards Mobile */}
          <div className="space-y-3 md:hidden">
            {isProcessing && (
              <div className="animate-pulse rounded-xl border border-blue-200/80 bg-blue-50/40 p-3.5 dark:border-blue-500/30 dark:bg-blue-950/20">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-xl bg-blue-200 dark:bg-blue-800" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-32 rounded bg-blue-200 dark:bg-blue-800" />
                      <div className="h-2.5 w-24 rounded bg-slate-200 dark:bg-slate-800" />
                    </div>
                  </div>
                  <div className="h-5 w-16 rounded-full bg-blue-200 dark:bg-blue-800" />
                </div>
              </div>
            )}

            {documents.map((doc) => {
              const displayName = doc.issuer_name || doc.filename;
              const initials = getInitials(displayName);
              const tone = getToneClass(displayName);

              return (
                <div
                  key={doc.id}
                  onClick={() => onSelectDocument(doc)}
                  className="cursor-pointer rounded-xl border border-slate-200/90 bg-slate-50/70 p-3.5 transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900/50"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[11px] font-bold ring-1 ${tone}`}
                      >
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {displayName}
                        </p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {doc.filename}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        doc.status === "processed"
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                          : "bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                      }`}
                    >
                      {doc.status === "processed"
                        ? t.table.statusProcessed
                        : t.table.statusFailed}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      {doc.issue_date || "—"} • {doc.category || "—"}
                    </span>
                    <span className="text-sm font-bold text-slate-900 tabular-nums dark:text-white">
                      {formatMoney(doc.total_amount, doc.currency)}
                    </span>
                  </div>

                  <div className="mt-3 flex justify-end gap-2 border-t border-slate-200/80 pt-2.5 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectDocument(doc);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>{t.table.viewDetails}</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === doc.id}
                      onClick={(e) => handleDelete(e, doc.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}