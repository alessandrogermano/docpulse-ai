"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRightIcon,
  CheckTickIcon,
  CloseCrossIcon,
  DownloadTrayIcon,
  GridCardsIcon,
  ListRowsIcon,
  ReceiptIcon,
  SearchLensIcon,
  TrashLineIcon,
} from "@/components/BrandIcons";
import type { DocumentRecord, DocumentStatus } from "@/types/document";
import { useTranslation } from "@/i18n/LanguageContext";

type ExtendedDoc = DocumentRecord & {
  file_hash?: string | null;
};

interface DocumentsTableProps {
  documents: DocumentRecord[];
  totalCount: number;
  processedCount: number;
  failedCount: number;
  loading: boolean;
  search: string;
  onSearchChange: (value: string) => void;
  startDate: string;
  onStartDateChange: (value: string) => void;
  endDate: string;
  onEndDateChange: (value: string) => void;
  selectedCategory: string;
  onCategoryChange: (value: string) => void;
  statusFilter: DocumentStatus | "";
  onStatusFilterChange: (value: DocumentStatus | "") => void;
  highlightArchive?: boolean;
  onSelectDocument: (doc: DocumentRecord) => void;
  onDeleteDocument: (id: string) => Promise<void>;
}

function LocalizedDateInput({
  value,
  onChange,
  placeholder,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const display = value
    ? placeholder === "dd/mm/aaaa"
      ? `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}`
      : value
    : placeholder;

  const openPicker = () => {
    const el = inputRef.current as (HTMLInputElement & { showPicker?: () => void }) | null;
    if (!el) return;
    if (typeof el.showPicker === "function") {
      try {
        el.showPicker();
      } catch {
        el.focus();
      }
    } else {
      el.focus();
    }
  };

  return (
    <div
      onClick={openPicker}
      className="relative flex h-9 w-full cursor-pointer items-center rounded-full border border-subtle bg-surface-paper px-3 font-mono text-[11px] tabular-nums transition-colors hover:border-strong focus-within:border-accent"
    >
      <span className={value ? "text-primary" : "text-muted"}>{display}</span>
      <input
        ref={inputRef}
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}

function getInitials(label: string): string {
  const cleaned = label.replace(/[^a-zA-Z0-9\u00c0-\u00ff\s]/g, "").trim();
  if (!cleaned) return "DF";
  const parts = cleaned.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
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

function escapeCsvCell(value: unknown, isNumeric = false): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (!isNumeric && /^[\s\t\r]*[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return `"${text.replace(/"/g, '""')}"`;
}

function formatCsvNumber(val: string | number | null | undefined, locale: "pt" | "en", keepRawQty = false): string {
  if (val === null || val === undefined || val === "") return "";
  const num = Number(val);
  if (!Number.isFinite(num)) return String(val);
  const str = keepRawQty && Number.isInteger(num) ? String(num) : keepRawQty ? String(num) : num.toFixed(2);
  return locale === "pt" ? str.replace(".", ",") : str;
}

export function DocumentsTable({
  documents,
  totalCount,
  processedCount,
  failedCount,
  loading,
  search,
  onSearchChange,
  startDate,
  onStartDateChange,
  endDate,
  onEndDateChange,
  selectedCategory,
  onCategoryChange,
  statusFilter,
  onStatusFilterChange,
  highlightArchive = false,
  onSelectDocument,
  onDeleteDocument,
}: DocumentsTableProps) {
  const { locale, t } = useTranslation();
  const tx = (pt: string, en: string) => (locale === "pt" ? pt : en);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");
  const [armedDeleteId, setArmedDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [csvMenuOpen, setCsvMenuOpen] = useState(false);
  const csvMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!armedDeleteId) return;
    const timer = window.setTimeout(() => setArmedDeleteId(null), 3500);
    return () => window.clearTimeout(timer);
  }, [armedDeleteId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select" || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const formatMoney = (
    val: string | number | null | undefined,
    currency = "BRL"
  ) => {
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

  useEffect(() => {
    if (!csvMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setCsvMenuOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (csvMenuRef.current && !csvMenuRef.current.contains(e.target as Node)) {
        setCsvMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onClick);
    };
  }, [csvMenuOpen]);

  const hasFilters = Boolean(
    search.trim() || startDate || endDate || selectedCategory || statusFilter
  );

  const clearAllFilters = () => {
    onSearchChange("");
    onStartDateChange("");
    onEndDateChange("");
    onCategoryChange("");
    onStatusFilterChange("");
  };

  const handleDeleteClick = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    if (armedDeleteId !== id) {
      setArmedDeleteId(id);
      return;
    }
    setDeletingId(id);
    setArmedDeleteId(null);
    try {
      await onDeleteDocument(id);
    } finally {
      setDeletingId(null);
    }
  };

  const triggerCsvDownload = (lines: string[], filename: string) => {
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
    setCsvMenuOpen(false);
  };

  const exportCsvSummary = () => {
    if (documents.length === 0) return;
    const sep = locale === "pt" ? ";" : ",";
    const headers =
      locale === "pt"
        ? ["Fornecedor", "CNPJ/CPF", "Nº da Nota", "Data de Emissão", "Categoria", "Moeda", "Valor Total", "Qtd. Itens", "Status", "Arquivo Original"]
        : ["Vendor", "Tax ID", "Invoice #", "Issue Date", "Category", "Currency", "Total Amount", "Items Count", "Status", "Source File"];
    const lines = [
      headers.map((h) => escapeCsvCell(h)).join(sep),
      ...documents.map((doc) => {
        const itemsCount = Array.isArray(doc.extracted_items) ? doc.extracted_items.length : 0;
        const statusLabel = doc.status === "processed" ? t.table.statusProcessed : t.table.statusFailed;
        return [
          escapeCsvCell(doc.issuer_name || ""),
          escapeCsvCell(doc.issuer_tax_id || ""),
          escapeCsvCell(doc.invoice_number || ""),
          escapeCsvCell(formatDateLocal(doc.issue_date, locale)),
          escapeCsvCell(doc.category || ""),
          escapeCsvCell(doc.currency || "BRL"),
          escapeCsvCell(formatCsvNumber(doc.total_amount, locale), true),
          escapeCsvCell(itemsCount, true),
          escapeCsvCell(statusLabel),
          escapeCsvCell(doc.filename || ""),
        ].join(sep);
      }),
    ];
    const stamp = new Date().toISOString().slice(0, 10);
    const name = locale === "pt" ? `docpulse-notas-resumo-${stamp}.csv` : `docpulse-invoices-summary-${stamp}.csv`;
    triggerCsvDownload(lines, name);
  };

  const exportCsvDetailed = () => {
    if (documents.length === 0) return;
    const sep = locale === "pt" ? ";" : ",";
    const headers =
      locale === "pt"
        ? ["Fornecedor", "CNPJ/CPF", "Nº da Nota", "Data de Emissão", "Categoria", "Moeda", "Item", "Quantidade", "Valor Unitário", "Total do Item", "Total da Nota", "Status", "Arquivo Original"]
        : ["Vendor", "Tax ID", "Invoice #", "Issue Date", "Category", "Currency", "Line Item", "Quantity", "Unit Price", "Item Total", "Invoice Total", "Status", "Source File"];
    const rows: string[] = [];
    documents.forEach((doc) => {
      const items = Array.isArray(doc.extracted_items) && doc.extracted_items.length > 0 ? doc.extracted_items : [null];
      const statusLabel = doc.status === "processed" ? t.table.statusProcessed : t.table.statusFailed;
      items.forEach((item) => {
        rows.push(
          [
            escapeCsvCell(doc.issuer_name || ""),
            escapeCsvCell(doc.issuer_tax_id || ""),
            escapeCsvCell(doc.invoice_number || ""),
            escapeCsvCell(formatDateLocal(doc.issue_date, locale)),
            escapeCsvCell(doc.category || ""),
            escapeCsvCell(doc.currency || "BRL"),
            escapeCsvCell(item?.description || ""),
            escapeCsvCell(item ? formatCsvNumber(item.quantity, locale, true) : "", true),
            escapeCsvCell(item ? formatCsvNumber(item.unit_price, locale) : "", true),
            escapeCsvCell(item ? formatCsvNumber(item.total_price, locale) : "", true),
            escapeCsvCell(formatCsvNumber(doc.total_amount, locale), true),
            escapeCsvCell(statusLabel),
            escapeCsvCell(doc.filename || ""),
          ].join(sep)
        );
      });
    });
    const stamp = new Date().toISOString().slice(0, 10);
    const name = locale === "pt" ? `docpulse-notas-itens-${stamp}.csv` : `docpulse-invoices-items-${stamp}.csv`;
    triggerCsvDownload([headers.map((h) => escapeCsvCell(h)).join(sep), ...rows], name);
  };

  const exportJson = () => {
    if (documents.length === 0) return;
    const blob = new Blob([JSON.stringify(documents, null, 2)], {
      type: "application/json;charset=utf-8;",
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const stamp = new Date().toISOString().slice(0, 10);
    link.download = locale === "pt" ? `docpulse-notas-${stamp}.json` : `docpulse-invoices-${stamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  const tabs: Array<{ key: DocumentStatus | ""; label: string; count: number }> = [
    { key: "", label: tx("Todas", "All"), count: totalCount },
    { key: "processed", label: tx("Processadas", "Processed"), count: processedCount },
    { key: "failed", label: tx("Falhas", "Failed"), count: failedCount },
  ];

  const datePlaceholder = locale === "pt" ? "dd/mm/aaaa" : "yyyy-mm-dd";

  return (
    <section
      id="arquivo"
      className={`relative z-10 mx-auto w-full max-w-[1360px] scroll-mt-24 px-3 py-10 sm:px-6 lg:px-8`}
    >
      <div
        className={`rounded-[32px] transition-all duration-300 ${
          highlightArchive ? "ring-2 ring-accent ring-offset-4 ring-offset-canvas" : ""
        }`}
      >
        <div className="mb-5 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="font-display text-[28px] font-bold tracking-[-0.03em] text-primary">
                {tx("Arquivo de notas", "Invoice archive")}
              </h2>
              <span className="rounded-full border border-kraft-border bg-kraft-soft px-3 py-0.5 font-mono text-xs font-semibold text-kraft-ink tabular-nums">
                {documents.length}
              </span>
            </div>
            <p className="mt-1 text-sm text-secondary">
              {tx(
                "Alterne entre tabela completa e fich\u00e1rio de cards com pr\u00e9via dos itens",
                "Switch between the full table and card view with line-item previews"
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex h-9 items-center rounded-full border border-subtle bg-surface p-1 text-xs"
              role="group"
              aria-label={tx("Visualiza\u00e7\u00e3o", "View mode")}
            >
              <button
                type="button"
                onClick={() => setViewMode("table")}
                className={`inline-flex h-full items-center gap-1.5 rounded-full px-3 font-medium transition-colors ${
                  viewMode === "table"
                    ? "bg-espresso text-espresso-ink"
                    : "text-secondary hover:text-primary"
                }`}
              >
                <ListRowsIcon className="h-3.5 w-3.5" />
                <span>{tx("Tabela", "Table")}</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("cards")}
                className={`inline-flex h-full items-center gap-1.5 rounded-full px-3 font-medium transition-colors ${
                  viewMode === "cards"
                    ? "bg-espresso text-espresso-ink"
                    : "text-secondary hover:text-primary"
                }`}
              >
                <GridCardsIcon className="h-3.5 w-3.5" />
                <span>{tx("Fich\u00e1rio", "Cards")}</span>
              </button>
            </div>

            <div className="relative" ref={csvMenuRef}>
              <button
                type="button"
                disabled={documents.length === 0}
                onClick={() => setCsvMenuOpen((prev) => !prev)}
                aria-expanded={csvMenuOpen}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-subtle bg-surface px-3.5 text-xs font-medium text-secondary transition-colors hover:border-strong hover:text-primary disabled:opacity-45"
              >
                <DownloadTrayIcon className="h-3.5 w-3.5" />
                <span>CSV</span>
              </button>
              {csvMenuOpen && (
                <div className="dp-surface dp-fade-enter absolute right-0 z-30 mt-2 w-60 overflow-hidden rounded-2xl p-1.5 shadow-xl">
                  <button
                    type="button"
                    onClick={exportCsvSummary}
                    className="flex w-full flex-col rounded-xl px-3 py-2 text-left transition-colors hover:bg-kraft-soft/70"
                  >
                    <span className="text-xs font-semibold text-primary">
                      {tx("Resumo (1 linha/nota)", "Summary (1 row/invoice)")}
                    </span>
                    <span className="text-[11px] text-muted">
                      {tx("Sem UUID · pronto para Excel", "No UUID · spreadsheet-ready")}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={exportCsvDetailed}
                    className="flex w-full flex-col rounded-xl px-3 py-2 text-left transition-colors hover:bg-kraft-soft/70"
                  >
                    <span className="text-xs font-semibold text-primary">
                      {tx("Detalhado (1 linha/item)", "Detailed (1 row/item)")}
                    </span>
                    <span className="text-[11px] text-muted">
                      {tx("Inclui descrição, qtd. e total", "Includes description, qty & total")}
                    </span>
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              disabled={documents.length === 0}
              onClick={exportJson}
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-subtle bg-surface px-3.5 text-xs font-medium text-secondary transition-colors hover:border-strong hover:text-primary disabled:opacity-45"
            >
              <DownloadTrayIcon className="h-3.5 w-3.5" />
              <span>JSON</span>
            </button>
          </div>
        </div>

        {/* Barra de filtros com faixa kraft */}
        <div className="dp-surface mb-4 overflow-hidden rounded-3xl">
          <div className="dp-kraft-strip flex flex-col gap-3 px-4 py-3.5 lg:flex-row lg:items-center lg:justify-between">
            <div
              className="inline-flex w-fit items-center rounded-full border border-kraft-border bg-surface/90 p-1 font-mono text-[10px]"
              role="tablist"
            >
              {tabs.map((tab) => (
                <button
                  key={tab.key || "all"}
                  type="button"
                  role="tab"
                  aria-selected={statusFilter === tab.key}
                  onClick={() => onStatusFilterChange(tab.key)}
                  className={`rounded-full px-3 py-1.5 transition-colors tabular-nums ${
                    statusFilter === tab.key
                      ? "bg-espresso font-semibold text-espresso-ink shadow-sm"
                      : "text-secondary hover:text-primary"
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              ))}
            </div>

            <div className="grid flex-1 grid-cols-1 gap-2 sm:grid-cols-12 lg:max-w-[740px]">
              <div className="relative sm:col-span-6">
                <SearchLensIcon className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={search}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder={tx("Buscar fornecedor, n\u00ba da nota ou arquivo...", "Search vendor, invoice #, or file...")}
                  className="h-9 w-full rounded-full border border-subtle bg-surface-paper pr-10 pl-9 text-xs text-primary placeholder:text-muted focus:border-accent focus:outline-none"
                />
                {search ? (
                  <button
                    type="button"
                    onClick={() => onSearchChange("")}
                    aria-label={tx("Limpar busca", "Clear search")}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-muted hover:text-primary"
                  >
                    <CloseCrossIcon className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <kbd className="pointer-events-none absolute top-1/2 right-3 hidden -translate-y-1/2 rounded-full border border-subtle bg-surface px-2 py-0.5 font-mono text-[9px] text-muted sm:inline-block">
                    /
                  </kbd>
                )}
              </div>

              <div className="sm:col-span-3">
                <LocalizedDateInput
                  value={startDate}
                  onChange={onStartDateChange}
                  placeholder={datePlaceholder}
                  ariaLabel={tx("Data inicial", "Start date")}
                />
              </div>

              <div className="flex items-center gap-1.5 sm:col-span-3">
                <LocalizedDateInput
                  value={endDate}
                  onChange={onEndDateChange}
                  placeholder={datePlaceholder}
                  ariaLabel={tx("Data final", "End date")}
                />
                {hasFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    title={t.table.clearFilters}
                    aria-label={t.table.clearFilters}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-subtle bg-surface-paper text-muted hover:border-strong hover:text-primary"
                  >
                    <CloseCrossIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {selectedCategory && (
            <div className="flex items-center gap-2 border-t border-subtle bg-surface px-4 py-2.5 text-xs">
              <span className="text-muted">{tx("Categoria ativa:", "Active category:")}</span>
              <button
                type="button"
                onClick={() => onCategoryChange("")}
                className="inline-flex items-center gap-1.5 rounded-full border border-accent-border bg-accent-soft px-3 py-1 font-mono text-[11px] font-semibold text-accent hover:bg-accent hover:text-accent-ink"
              >
                <span>{selectedCategory}</span>
                <span>{"\u00d7"}</span>
              </button>
            </div>
          )}
        </div>

        {loading && documents.length === 0 ? (
          <div className="dp-surface divide-y divide-subtle rounded-3xl p-5">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex animate-pulse items-center justify-between py-4">
                <div className="space-y-2">
                  <div className="h-3.5 w-48 rounded-full bg-surface-muted" />
                  <div className="h-2.5 w-32 rounded-full bg-surface-muted/70" />
                </div>
                <div className="h-4 w-24 rounded-full bg-surface-muted" />
              </div>
            ))}
          </div>
        ) : documents.length === 0 ? (
          <div className="dp-surface flex flex-col items-center justify-center rounded-3xl px-4 py-14 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-kraft-soft text-kraft-ink">
              <ReceiptIcon className="h-5 w-5" />
            </div>
            <p className="font-display text-base font-semibold text-primary">{t.table.emptyTitle}</p>
            <p className="mt-1 max-w-sm text-xs text-muted">{t.table.emptySubtitle}</p>
          </div>
        ) : viewMode === "cards" ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {documents.map((doc) => {
              const ext = doc as ExtendedDoc;
              const displayName = doc.issuer_name || doc.filename;
              const isProcessed = doc.status === "processed";
              const items = Array.isArray(doc.extracted_items) ? doc.extracted_items : [];
              const isArmed = armedDeleteId === doc.id;
              const isDeleting = deletingId === doc.id;
              const shortHash = ext.file_hash ? ext.file_hash.slice(0, 8) : null;

              return (
                <div
                  key={doc.id}
                  onClick={() => onSelectDocument(doc)}
                  className="dp-surface dp-card-hover cursor-pointer overflow-hidden rounded-3xl"
                >
                  <div className="dp-kraft-band flex items-start justify-between gap-2 px-5 py-4">
                    <div className="min-w-0">
                      <span className="font-mono text-[10px] font-medium opacity-80 tabular-nums">
                        {doc.invoice_number || tx("SEM N\u00ba", "NO #")} {"\u00b7"}{" "}
                        {formatDateLocal(doc.issue_date, locale)}
                      </span>
                      <h3 className="mt-0.5 truncate font-display text-[15px] font-bold text-primary">
                        {displayName}
                      </h3>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                        isProcessed
                          ? "bg-status-ok text-status-ok-ink"
                          : "bg-danger text-white"
                      }`}
                    >
                      {isProcessed ? t.table.statusProcessed : t.table.statusFailed}
                    </span>
                  </div>

                  <div className="p-5">
                    <div className="min-h-[54px] space-y-1.5">
                      {items.length > 0 ? (
                        items.slice(0, 2).map((item, i) => (
                          <div
                            key={i}
                            className="flex items-baseline justify-between gap-2 text-xs"
                          >
                            <span className="truncate text-secondary">
                              {item.quantity}x {item.description}
                            </span>
                            <span className="shrink-0 font-mono font-medium text-primary tabular-nums">
                              {formatMoney(item.total_price, doc.currency)}
                            </span>
                          </div>
                        ))
                      ) : (
                        <p className="text-xs text-muted">{tx("Sem itens discriminados", "No itemized rows")}</p>
                      )}
                      {items.length > 2 && (
                        <p className="font-mono text-[10px] text-muted">
                          + {items.length - 2} {items.length - 2 === 1 ? tx("outro item", "more item") : tx("outros itens", "more items")}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex items-end justify-between gap-2 border-t border-subtle pt-3.5">
                      <div>
                        <span className="block font-mono text-[9px] uppercase tracking-[0.1em] text-muted">
                          {doc.category || tx("Geral", "General")}
                          {shortHash ? ` \u00b7 #${shortHash}` : ""}
                        </span>
                        <span className="font-display text-xl font-bold text-primary tabular-nums">
                          {formatMoney(doc.total_amount, doc.currency)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={(e) => void handleDeleteClick(e, doc.id)}
                          className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[10px] font-medium ${
                            isArmed
                              ? "border-danger-border bg-danger-soft text-danger"
                              : "border-transparent text-muted hover:border-danger-border hover:bg-danger-soft hover:text-danger"
                          }`}
                        >
                          {isArmed ? "OK?" : <TrashLineIcon className="h-3.5 w-3.5" />}
                        </button>
                        <span className="inline-flex h-8 items-center gap-1 rounded-full bg-surface-paper border border-subtle px-3.5 text-[11px] font-semibold text-primary">
                          {tx("Abrir", "Open")}
                          <ArrowRightIcon className="h-3 w-3" />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="dp-surface overflow-hidden rounded-3xl">
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-subtle bg-surface-muted/60 font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                    <th className="py-3.5 pr-3 pl-6 font-medium">{tx("Fornecedor / CNPJ", "Vendor / Tax ID")}</th>
                    <th className="px-3 py-3.5 font-medium">{tx("Nota / Emiss\u00e3o", "Invoice / Date")}</th>
                    <th className="px-3 py-3.5 font-medium">{t.table.colCategory}</th>
                    <th className="px-3 py-3.5 text-right font-medium">{tx("Itens", "Items")}</th>
                    <th className="px-3 py-3.5 text-right font-medium">{t.table.colAmount}</th>
                    <th className="px-3 py-3.5 font-medium">{t.table.colStatus}</th>
                    <th className="py-3.5 pr-6 pl-3 text-right font-medium">{t.table.colActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle">
                  {documents.map((doc) => {
                    const displayName = doc.issuer_name || doc.filename;
                    const initials = getInitials(displayName);
                    const isProcessed = doc.status === "processed";
                    const isArmed = armedDeleteId === doc.id;
                    const isDeleting = deletingId === doc.id;
                    const itemCount = Array.isArray(doc.extracted_items)
                      ? doc.extracted_items.length
                      : 0;

                    return (
                      <tr
                        key={doc.id}
                        onClick={() => onSelectDocument(doc)}
                        className="group cursor-pointer transition-colors hover:bg-kraft-soft/35"
                      >
                        <td className="py-3.5 pr-3 pl-6">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-kraft-soft font-mono text-[10px] font-bold text-kraft-ink">
                              {initials}
                            </div>
                            <div className="min-w-0 max-w-[300px]">
                              <p className="truncate text-[13px] font-semibold text-primary group-hover:text-accent">
                                {displayName}
                              </p>
                              <p className="truncate font-mono text-[10px] text-muted tabular-nums">
                                {doc.issuer_tax_id || doc.filename}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-3 py-3.5 whitespace-nowrap font-mono text-[11px] tabular-nums">
                          <p className="font-medium text-primary">{doc.invoice_number || "\u2014"}</p>
                          <p className="text-[10px] text-muted">{formatDateLocal(doc.issue_date, locale)}</p>
                        </td>

                        <td className="px-3 py-3.5 whitespace-nowrap">
                          {doc.category ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onCategoryChange(selectedCategory === doc.category ? "" : doc.category || "");
                              }}
                              className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                                selectedCategory === doc.category
                                  ? "border-accent-border bg-accent-soft text-accent"
                                  : "border-subtle bg-surface-paper text-secondary hover:border-strong"
                              }`}
                            >
                              {doc.category}
                            </button>
                          ) : (
                            <span className="text-muted">{"\u2014"}</span>
                          )}
                        </td>

                        <td className="px-3 py-3.5 text-right font-mono text-xs text-secondary tabular-nums whitespace-nowrap">
                          {itemCount}
                        </td>

                        <td className="px-3 py-3.5 text-right font-display text-[13px] font-bold text-primary tabular-nums whitespace-nowrap">
                          {formatMoney(doc.total_amount, doc.currency)}
                        </td>

                        <td className="px-3 py-3.5 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                              isProcessed
                                ? "bg-status-ok-soft text-status-ok"
                                : "bg-danger-soft text-danger"
                            }`}
                          >
                            {isProcessed ? t.table.statusProcessed : t.table.statusFailed}
                          </span>
                        </td>

                        <td className="py-3.5 pr-6 pl-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectDocument(doc);
                              }}
                              className="inline-flex h-8 items-center gap-1 rounded-full border border-subtle bg-surface-paper px-3 text-[11px] font-semibold text-primary transition-colors hover:border-accent hover:bg-accent hover:text-accent-ink"
                            >
                              <span>{tx("Abrir", "Open")}</span>
                              <ArrowRightIcon className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              disabled={isDeleting}
                              onClick={(e) => void handleDeleteClick(e, doc.id)}
                              title={isArmed ? tx("Clique novamente para excluir", "Click again to delete") : t.table.deleteDoc}
                              className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[10px] font-medium transition-colors disabled:opacity-45 ${
                                isArmed
                                  ? "border-danger-border bg-danger-soft text-danger"
                                  : "border-transparent text-muted hover:border-danger-border hover:bg-danger-soft hover:text-danger"
                              }`}
                            >
                              {isArmed ? (
                                <>
                                  <CheckTickIcon className="h-3 w-3" />
                                  <span>OK?</span>
                                </>
                              ) : (
                                <TrashLineIcon className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="divide-y divide-subtle md:hidden">
              {documents.map((doc) => {
                const displayName = doc.issuer_name || doc.filename;
                const isProcessed = doc.status === "processed";
                return (
                  <div
                    key={doc.id}
                    onClick={() => onSelectDocument(doc)}
                    className="cursor-pointer space-y-2 px-5 py-4 active:bg-kraft-soft/40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-primary">{displayName}</p>
                        <p className="truncate font-mono text-[10px] text-muted tabular-nums">
                          {doc.invoice_number || doc.filename} {"\u00b7"} {formatDateLocal(doc.issue_date, locale)}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                          isProcessed ? "bg-status-ok-soft text-status-ok" : "bg-danger-soft text-danger"
                        }`}
                      >
                        {isProcessed ? t.table.statusProcessed : t.table.statusFailed}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-muted">{doc.category || "\u2014"}</span>
                      <span className="font-display text-sm font-bold text-primary tabular-nums">
                        {formatMoney(doc.total_amount, doc.currency)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}