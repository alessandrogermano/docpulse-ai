"use client";

import React, { useState } from "react";
import {
  ChevronRight,
  Download,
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

function getInitials(label: string): string {
  const words = label
    .replace(/[^a-zA-Z0-9\u00C0-\u00FF\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "DP";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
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
    <section className="rounded-xl border border-subtle bg-surface p-5">
      {/* Cabecalho e Exportacao */}
      <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <FileSpreadsheet className="h-4 w-4 text-muted" />
          <h2 className="text-sm font-semibold tracking-tight text-primary">
            {t.table.title}
          </h2>
          <span className="rounded-full border border-subtle bg-canvas px-2 py-0.5 font-mono text-[11px] font-medium text-secondary tabular-nums">
            {documents.length}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={documents.length === 0}
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-secondary transition hover:border-strong hover:text-primary disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.table.exportCsv}</span>
          </button>
          <button
            type="button"
            disabled={documents.length === 0}
            onClick={exportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-secondary transition hover:border-strong hover:text-primary disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.table.exportJson}</span>
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="relative md:col-span-6">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={t.table.searchPlaceholder}
            className="w-full rounded-lg border border-subtle bg-canvas py-2 pr-3 pl-9 text-xs text-primary placeholder:text-muted focus:border-accent focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 md:col-span-3">
          <label
            htmlFor="filter-start-date"
            className="shrink-0 text-xs text-muted"
          >
            {t.table.fromDate}
          </label>
          <input
            id="filter-start-date"
            type="date"
            value={startDate}
            onChange={(e) => onStartDateChange(e.target.value)}
            className="w-full rounded-lg border border-subtle bg-canvas px-2.5 py-2 text-xs text-primary focus:border-accent focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2 md:col-span-3">
          <label
            htmlFor="filter-end-date"
            className="shrink-0 text-xs text-muted"
          >
            {t.table.toDate}
          </label>
          <input
            id="filter-end-date"
            type="date"
            value={endDate}
            onChange={(e) => onEndDateChange(e.target.value)}
            className="w-full rounded-lg border border-subtle bg-canvas px-2.5 py-2 text-xs text-primary focus:border-accent focus:outline-none"
          />
          {hasFilters && (
            <button
              type="button"
              onClick={clearAllFilters}
              title={t.table.clearFilters}
              aria-label={t.table.clearFilters}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-subtle bg-canvas text-muted transition hover:bg-surface-muted hover:text-primary"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Loading / Empty / Listagem */}
      {loading && documents.length === 0 ? (
        <div className="space-y-2">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-14 animate-pulse rounded-lg bg-surface-muted"
            />
          ))}
        </div>
      ) : documents.length === 0 ? (
        <div className="rounded-lg border border-dashed border-subtle bg-canvas px-4 py-10 text-center">
          <p className="text-sm font-medium text-primary">
            {t.table.emptyTitle}
          </p>
          <p className="mt-1 text-xs text-muted">{t.table.emptySubtitle}</p>
        </div>
      ) : (
        <>
          <p className="mb-2 hidden text-[11px] text-muted md:block">
            {t.table.openDetailsHint}
          </p>

          {/* Tabela Desktop */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-subtle text-[11px] font-medium uppercase tracking-wider text-muted">
                  <th className="py-2.5 pr-3">{t.table.colIssuer}</th>
                  <th className="px-3 py-2.5">{t.table.colInvoice}</th>
                  <th className="px-3 py-2.5">{t.table.colDate}</th>
                  <th className="px-3 py-2.5">{t.table.colCategory}</th>
                  <th className="px-3 py-2.5 text-right">{t.table.colAmount}</th>
                  <th className="px-3 py-2.5">{t.table.colStatus}</th>
                  <th className="py-2.5 pl-3 text-right">{t.table.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-subtle">
                {documents.map((doc) => {
                  const displayName = doc.issuer_name || doc.filename;
                  const initials = getInitials(displayName);
                  const isProcessed = doc.status === "processed";

                  return (
                    <tr
                      key={doc.id}
                      onClick={() => onSelectDocument(doc)}
                      className="group cursor-pointer transition hover:bg-canvas"
                    >
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-subtle bg-surface-muted font-mono text-[11px] font-semibold text-secondary">
                            {initials}
                          </div>
                          <div className="min-w-0">
                            <p className="max-w-[260px] truncate font-semibold text-primary">
                              {displayName}
                            </p>
                            <p className="max-w-[260px] truncate text-[11px] text-muted">
                              {doc.filename}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono text-secondary">
                        {doc.invoice_number || "—"}
                      </td>
                      <td className="px-3 py-3 text-secondary tabular-nums">
                        {doc.issue_date || "—"}
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-flex rounded-md border border-subtle bg-canvas px-2 py-0.5 text-[11px] font-medium text-secondary">
                          {doc.category || "—"}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-primary tabular-nums">
                        {formatMoney(doc.total_amount, doc.currency)}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            isProcessed
                              ? "bg-accent-soft text-accent"
                              : "bg-danger-soft text-danger"
                          }`}
                        >
                          {isProcessed
                            ? t.table.statusProcessed
                            : t.table.statusFailed}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectDocument(doc);
                            }}
                            title={t.table.viewDetails}
                            aria-label={`${t.table.viewDetails}: ${displayName}`}
                            className="inline-flex items-center gap-0.5 rounded-md border border-transparent px-2 py-1 text-xs font-medium text-secondary transition group-hover:border-accent-border group-hover:bg-accent-soft group-hover:text-accent hover:border-accent-border hover:bg-accent-soft hover:text-accent"
                          >
                            <span>{t.table.openDetails}</span>
                            <ChevronRight className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === doc.id}
                            onClick={(e) => handleDelete(e, doc.id)}
                            title={t.table.deleteDoc}
                            aria-label={`${t.table.deleteDoc}: ${displayName}`}
                            className="rounded-md p-1.5 text-muted transition hover:bg-danger-soft hover:text-danger disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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
          <div className="space-y-2.5 md:hidden">
            {documents.map((doc) => {
              const displayName = doc.issuer_name || doc.filename;
              const initials = getInitials(displayName);
              const isProcessed = doc.status === "processed";

              return (
                <div
                  key={doc.id}
                  onClick={() => onSelectDocument(doc)}
                  className="cursor-pointer rounded-lg border border-subtle bg-canvas p-3.5 transition hover:border-strong"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-subtle bg-surface-muted font-mono text-[11px] font-semibold text-secondary">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-primary">
                          {displayName}
                        </p>
                        <p className="truncate text-xs text-muted">
                          {doc.filename}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                        isProcessed
                          ? "bg-accent-soft text-accent"
                          : "bg-danger-soft text-danger"
                      }`}
                    >
                      {isProcessed
                        ? t.table.statusProcessed
                        : t.table.statusFailed}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-subtle pt-2.5 text-xs">
                    <span className="font-semibold text-primary tabular-nums">
                      {formatMoney(doc.total_amount, doc.currency)}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-0.5 font-medium text-accent">
                        {t.table.openDetails}
                        <ChevronRight className="h-3.5 w-3.5" />
                      </span>
                      <button
                        type="button"
                        disabled={deletingId === doc.id}
                        onClick={(e) => handleDelete(e, doc.id)}
                        aria-label={`${t.table.deleteDoc}: ${displayName}`}
                        className="rounded-md p-1 text-muted transition hover:bg-danger-soft hover:text-danger disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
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