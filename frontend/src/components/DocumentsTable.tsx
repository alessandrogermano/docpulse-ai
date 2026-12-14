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
  search: string;
  onSearchChange: (value: string) => void;
  startDate: string;
  onStartDateChange: (value: string) => void;
  endDate: string;
  onEndDateChange: (value: string) => void;
  onSelectDocument: (doc: DocumentRecord) => void;
  onDeleteDocument: (id: string) => Promise<void>;
}

export function DocumentsTable({
  documents,
  loading,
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
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      {/* Cabecalho e Exportacao */}
      <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="h-5 w-5 text-slate-700 dark:text-slate-300" />
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t.table.title}
          </h2>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {documents.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={documents.length === 0}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.table.exportCsv}</span>
          </button>
          <button
            type="button"
            disabled={documents.length === 0}
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.table.exportJson}</span>
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="relative md:col-span-6">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.table.searchPlaceholder}
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div className="flex items-center gap-2 md:col-span-3">
          <label className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
            {t.table.fromDate}
          </label>
          <input
            type="date"
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>

        <div className="flex items-center gap-2 md:col-span-3">
          <label className="shrink-0 text-xs text-slate-500 dark:text-slate-400">
            {t.table.toDate}
          </label>
          <input
            type="date"
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
          {hasFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              title={t.table.clearFilters}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Loading / Empty / Listagem */}
      {loading && documents.length === 0 ? (
        <div className="space-y-2.5">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-14 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800/70"
            />
          ))}
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center dark:border-slate-800">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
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
                <tr className="border-b border-slate-200 text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <th className="py-3 pr-3 font-semibold">
                    {t.table.colIssuer}
                  </th>
                  <th className="px-3 py-3 font-semibold">
                    {t.table.colInvoice}
                  </th>
                  <th className="px-3 py-3 font-semibold">
                    {t.table.colDate}
                  </th>
                  <th className="px-3 py-3 font-semibold">
                    {t.table.colCategory}
                  </th>
                  <th className="px-3 py-3 text-right font-semibold">
                    {t.table.colAmount}
                  </th>
                  <th className="px-3 py-3 font-semibold">
                    {t.table.colStatus}
                  </th>
                  <th className="py-3 pl-3 text-right font-semibold">
                    {t.table.colActions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {documents.map((doc) => (
                  <tr
                    key={doc.id}
                    onClick={() => onSelectDocument(doc)}
                    className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {doc.issuer_name || doc.filename}
                      </p>
                      <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {doc.filename}
                      </p>
                    </td>
                    <td className="px-3 py-3 font-mono text-slate-700 dark:text-slate-300">
                      {doc.invoice_number || "—"}
                    </td>
                    <td className="px-3 py-3 text-slate-700 dark:text-slate-300">
                      {doc.issue_date || "—"}
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-flex rounded-md bg-slate-100 px-2 py-0.5 font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {doc.category || "—"}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-slate-900 dark:text-white">
                      {formatMoney(doc.total_amount, doc.currency)}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          doc.status === "processed"
                            ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                            : "bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                        }`}
                      >
                        {doc.status === "processed"
                          ? t.table.statusProcessed
                          : t.table.statusFailed}
                      </span>
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectDocument(doc);
                          }}
                          title={t.table.viewDetails}
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-white"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === doc.id}
                          onClick={(e) => handleDelete(e, doc.id)}
                          title={t.table.deleteDoc}
                          className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:text-slate-400 dark:hover:bg-rose-950/60 dark:hover:text-rose-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Cards Mobile */}
          <div className="space-y-3 md:hidden">
            {documents.map((doc) => (
              <div
                key={doc.id}
                onClick={() => onSelectDocument(doc)}
                className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                      {doc.issuer_name || doc.filename}
                    </p>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {doc.filename}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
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
                  <span className="text-sm font-bold text-slate-900 dark:text-white">
                    {formatMoney(doc.total_amount, doc.currency)}
                  </span>
                </div>

                <div className="mt-3 flex justify-end gap-2 border-t border-slate-200 pt-2.5 dark:border-slate-700">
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
            ))}
          </div>
        </>
      )}
    </section>
  );
}