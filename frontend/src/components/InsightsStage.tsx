"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRightIcon } from "@/components/BrandIcons";
import type { DocumentRecord, MetricsResponse } from "@/types/document";
import { useTranslation } from "@/i18n/LanguageContext";

interface InsightsStageProps {
  metrics: MetricsResponse | null;
  allDocuments: DocumentRecord[];
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  onFilterVendor: (vendor: string) => void;
  onClearFilters: () => void;
  onOpenDocument: (doc: DocumentRecord) => void;
  loading: boolean;
}

type ChartTab = "vendors" | "items" | "monthly";

const PT_MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const EN_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const SLICE_COLORS = [
  "var(--accent)",
  "var(--bar-secondary)",
  "var(--text-secondary)",
  "var(--border-strong)",
];

function formatMonthLabel(raw: string, locale: "pt" | "en"): string {
  const match = raw.match(/^(\d{4})-(\d{2})/);
  if (!match) return raw;
  const year = match[1].slice(2);
  const idx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  return locale === "pt"
    ? `${PT_MONTHS[idx]}/${year}`
    : `${EN_MONTHS[idx]} '${year}`;
}

function formatMoney(value: number, locale: "pt" | "en"): string {
  try {
    return new Intl.NumberFormat(locale === "pt" ? "pt-BR" : "en-US", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  } catch {
    return `R$ ${value.toFixed(2)}`;
  }
}

function formatCompact(value: number, locale: "pt" | "en"): string {
  if (value >= 1000000) {
    return `R$ ${(value / 1000000).toFixed(1).replace(".", locale === "pt" ? "," : ".")}M`;
  }
  if (value >= 1000) {
    const k = value / 1000;
    const str = k >= 10 ? k.toFixed(0) : k.toFixed(1).replace(/\.0$/, "");
    return `R$ ${str.replace(".", locale === "pt" ? "," : ".")}k`;
  }
  return `R$ ${Math.round(value)}`;
}

function ExternalArrow({ className = "h-3.5 w-3.5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M5 11 11 5M6.5 5H11v4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

interface MonthlyPoint {
  rawMonth: string;
  label: string;
  total: number;
  count: number;
}

interface TopItemEntry {
  key: string;
  description: string;
  total: number;
  qty: number;
  vendor: string;
  doc: DocumentRecord;
}

function MonthlyTooltip({
  active,
  payload,
  locale,
  docsUnit,
}: {
  active?: boolean;
  payload?: Array<{ payload?: MonthlyPoint }>;
  locale: "pt" | "en";
  docsUnit: string;
}) {
  if (!active || !payload || payload.length === 0 || !payload[0]?.payload) {
    return null;
  }
  const p = payload[0].payload;
  return (
    <div className="dp-surface rounded-2xl px-3.5 py-2.5 text-xs">
      <p className="font-mono text-[10px] uppercase text-muted">{p.rawMonth}</p>
      <p className="mt-0.5 font-display text-sm font-semibold text-primary tabular-nums">
        {formatMoney(p.total, locale)}
      </p>
      <p className="text-[11px] text-secondary tabular-nums">
        {p.count} {docsUnit}
      </p>
    </div>
  );
}

export function InsightsStage({
  metrics,
  allDocuments,
  selectedCategory,
  onSelectCategory,
  onFilterVendor,
  onClearFilters,
  onOpenDocument,
  loading,
}: InsightsStageProps) {
  const { locale, t } = useTranslation();
  const tx = (pt: string, en: string) => (locale === "pt" ? pt : en);

  const [chartTab, setChartTab] = useState<ChartTab>("vendors");
  const [ticketOpen, setTicketOpen] = useState(false);
  const ticketRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!ticketOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTicketOpen(false);
    };
    const handleClick = (e: MouseEvent) => {
      if (ticketRef.current && !ticketRef.current.contains(e.target as Node)) {
        setTicketOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    window.addEventListener("mousedown", handleClick);
    return () => {
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("mousedown", handleClick);
    };
  }, [ticketOpen]);

  const data = useMemo(() => {
    const raw = (metrics ?? {}) as unknown as Record<string, unknown>;
    const totalVolume =
      Number(raw.total_spend ?? raw.total_amount ?? raw.total_volume ?? 0) || 0;
    const totalDocs =
      Number(raw.total_documents ?? raw.total_docs ?? allDocuments.length) || 0;
    const processedDocs =
      Number(
        raw.processed_documents ??
          raw.processed_docs ??
          allDocuments.filter((d) => d.status === "processed").length
      ) || 0;
    const failedDocs =
      Number(
        raw.failed_documents ??
          raw.failed_docs ??
          allDocuments.filter((d) => d.status === "failed").length
      ) || 0;
    const averageTicket =
      Number(
        raw.average_ticket ??
          raw.average_amount ??
          (processedDocs > 0 ? totalVolume / processedDocs : 0)
      ) || 0;

    let largestInvoice = 0;
    let largestDoc: DocumentRecord | null = null;
    let totalItems = 0;
    let reconciledDocs = 0;
    const vendorMap: { [name: string]: { total: number; count: number } } = {};
    const topItems: TopItemEntry[] = [];

    allDocuments.forEach((doc) => {
      const items = Array.isArray(doc.extracted_items) ? doc.extracted_items : [];
      totalItems += items.length;

      if (doc.status === "processed") {
        const amt = Number(doc.total_amount ?? 0) || 0;
        if (amt > largestInvoice || (largestDoc === null && amt === 0)) {
          largestInvoice = amt;
          largestDoc = doc;
        }
        const name = (doc.issuer_name || doc.filename || "Desconhecido").trim();
        if (!vendorMap[name]) vendorMap[name] = { total: 0, count: 0 };
        vendorMap[name].total += amt;
        vendorMap[name].count += 1;

        const sumItems = items.reduce((a, it) => a + (Number(it.total_price) || 0), 0);
        if (items.length > 0 && Math.abs(sumItems - amt) < 0.02) {
          reconciledDocs += 1;
        }

        items.forEach((it, idx) => {
          topItems.push({
            key: `${doc.id}-${idx}`,
            description: it.description,
            total: Number(it.total_price) || 0,
            qty: Number(it.quantity) || 1,
            vendor: name,
            doc,
          });
        });
      }
    });

    topItems.sort((a, b) => b.total - a.total);

    const vendorDenom =
      Object.values(vendorMap).reduce((a, v) => a + v.total, 0) || totalVolume;
    const vendors = Object.keys(vendorMap)
      .map((name) => ({
        name,
        total: vendorMap[name].total,
        count: vendorMap[name].count,
        share:
          vendorDenom > 0
            ? Math.round((vendorMap[name].total / vendorDenom) * 100)
            : 0,
      }))
      .sort((a, b) => b.total - a.total);

    const rawCats = Array.isArray(raw.by_category) ? raw.by_category : [];
    const categories = rawCats
      .map((entry) => {
        const item = (entry ?? {}) as Record<string, unknown>;
        const total = Number(item.total_amount ?? item.total ?? 0) || 0;
        return {
          name: String(item.category ?? item.name ?? "Outros"),
          total,
          count: Number(item.document_count ?? item.count ?? 0) || 0,
          share: totalVolume > 0 ? Math.round((total / totalVolume) * 100) : 0,
        };
      })
      .sort((a, b) => b.total - a.total);

    const rawMonthly = Array.isArray(raw.monthly_evolution)
      ? raw.monthly_evolution
      : Array.isArray(raw.by_month)
        ? raw.by_month
        : [];
    const monthly: MonthlyPoint[] = rawMonthly.map((entry) => {
      const item = (entry ?? {}) as Record<string, unknown>;
      const rawMonth = String(item.month ?? item.period ?? "");
      return {
        rawMonth,
        label: formatMonthLabel(rawMonth, locale),
        total: Number(item.total_amount ?? item.total ?? 0) || 0,
        count: Number(item.document_count ?? item.count ?? 0) || 0,
      };
    });

    const successRate =
      totalDocs > 0 ? Math.round((processedDocs / totalDocs) * 100) : 0;
    const avgItems =
      processedDocs > 0 ? (totalItems / processedDocs).toFixed(1) : "0";

    return {
      totalVolume,
      totalDocs,
      processedDocs,
      failedDocs,
      averageTicket,
      largestInvoice,
      largestDoc: largestDoc as DocumentRecord | null,
      totalItems,
      avgItems,
      reconciledDocs,
      vendors,
      categories,
      monthly,
      topItems: topItems.slice(0, 6),
      successRate,
    };
  }, [metrics, allDocuments, locale]);

  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let runningOffset = 0;
  const donutSlices = data.categories.slice(0, 4).map((cat, idx) => {
    const ratio = data.totalVolume > 0 ? cat.total / data.totalVolume : 0;
    const gap = data.categories.length > 1 ? 3 : 0;
    const dashLen = Math.max(0, ratio * circumference - gap);
    const slice = {
      ...cat,
      color: SLICE_COLORS[idx % SLICE_COLORS.length],
      dashArray: `${dashLen} ${circumference}`,
      dashOffset: -runningOffset,
    };
    runningOffset += ratio * circumference;
    return slice;
  });

  const activeCategoryObj = selectedCategory
    ? data.categories.find((c) => c.name === selectedCategory) ?? null
    : null;

  const ringR = 20;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - Math.max(0, Math.min(100, data.successRate)) / 100);

  const jumpToCharts = (tab: ChartTab) => {
    setChartTab(tab);
    document.getElementById("insights-charts")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const ticketFormula =
    data.processedDocs > 0
      ? `${formatMoney(data.totalVolume, locale)} \u00f7 ${data.processedDocs} ${data.processedDocs === 1 ? tx("nota", "invoice") : tx("notas", "invoices")}`
      : tx("Sem notas processadas ainda", "No processed invoices yet");

  if (loading && !metrics) {
    return (
      <section id="analise" className="relative z-10 mx-auto w-full max-w-[1360px] scroll-mt-24 px-3 py-10 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="h-32 animate-pulse rounded-3xl bg-surface lg:col-span-4" />
          <div className="h-32 animate-pulse rounded-3xl bg-surface lg:col-span-8" />
        </div>
      </section>
    );
  }

  return (
    <section
      id="analise" className="relative z-10 mx-auto w-full max-w-[1360px] scroll-mt-24 px-3 py-10 sm:px-6 lg:px-8"
    >
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-[28px] font-bold tracking-[-0.03em] text-primary">
            {tx("Panorama da sess\u00e3o", "Session overview")}
          </h2>
          <p className="mt-1 text-sm text-secondary">
            {tx(
              "Clique nos indicadores, fornecedores, categorias ou itens para navegar e cruzar os dados",
              "Click any metric, vendor, category, or line item to jump directly and cross-filter the archive"
            )}
          </p>
        </div>
        {data.reconciledDocs > 0 && (
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-subtle bg-surface-paper px-3.5 py-1.5 font-mono text-[11px] font-semibold text-primary dark:border-status-ok-border dark:bg-status-ok-soft dark:text-status-ok">
            <span className="h-2 w-2 rounded-full bg-status-ok" />
            {data.reconciledDocs}/{data.processedDocs}{" "}
            {tx("notas com soma conferida", "invoices verified")}
          </span>
        )}
      </div>

      {/* 5 KPIs clicaveis com tooltip + indicador sutil */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-12">
        {/* 1. Volume consolidado - Grafite Espresso */}
        <button
          type="button"
          onClick={onClearFilters}
          title={tx(
            "Ver todas as notas da sess\u00e3o sem filtros",
            "View all session invoices without filters"
          )}
          className="dp-espresso-panel dp-card-hover group relative col-span-2 flex cursor-pointer items-center justify-between gap-4 rounded-3xl p-6 text-left lg:col-span-4"
        >
          <span className="absolute top-4 right-4 text-espresso-accent/70 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
            <ExternalArrow className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-espresso-accent">
              {tx("Volume consolidado", "Total volume")}
            </span>
            <p className="mt-1.5 truncate font-display text-[34px] leading-none font-bold tracking-[-0.035em] text-espresso-ink tabular-nums">
              {formatMoney(data.totalVolume, locale)}
            </p>
            <p className="mt-2.5 text-xs text-espresso-muted tabular-nums">
              {data.processedDocs} {tx("processadas", "processed")} {"\u00b7"}{" "}
              <span className={data.failedDocs > 0 ? "font-semibold text-[#fbbf24]" : ""}>
                {data.failedDocs} {tx("falhas", "failed")}
              </span>
            </p>
          </div>

          <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
            <svg width="56" height="56" viewBox="0 0 56 56" className="-rotate-90">
              <circle cx="28" cy="28" r={ringR} fill="none" stroke="rgba(223,185,138,0.20)" strokeWidth="4.5" />
              <circle
                cx="28"
                cy="28"
                r={ringR}
                fill="none"
                stroke={data.failedDocs > 0 ? "#fbbf24" : "var(--status-ok)"}
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={ringC}
                strokeDashoffset={ringOffset}
                className="transition-all duration-500"
              />
            </svg>
            <span className="absolute font-mono text-[11px] font-bold text-espresso-ink tabular-nums">
              {data.successRate}%
            </span>
          </div>
        </button>

        {/* 2. Ticket medio - popover com calculo real */}
        <div className="relative lg:col-span-2" ref={ticketRef}>
          <button
            type="button"
            onClick={() => setTicketOpen((prev) => !prev)}
            title={ticketFormula}
            className="dp-surface dp-card-hover group relative flex h-full w-full cursor-pointer flex-col justify-between rounded-3xl p-5 text-left"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                {tx("Ticket m\u00e9dio", "Avg invoice")}
              </span>
              <ExternalArrow className="h-3.5 w-3.5 shrink-0 text-muted transition-colors group-hover:text-accent" />
            </div>
            <div className="mt-3">
              <p className="font-display text-xl font-bold tracking-tight text-primary tabular-nums">
                {formatMoney(data.averageTicket, locale)}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                {tx("por nota processada", "per processed invoice")}
              </p>
            </div>
          </button>

          {ticketOpen && (
            <div className="dp-surface dp-fade-enter absolute top-full left-0 z-30 mt-2 w-64 rounded-2xl p-4 shadow-xl">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.1em] text-muted">
                {tx("C\u00e1lculo do ticket m\u00e9dio", "Average invoice formula")}
              </p>
              <p className="mt-1.5 font-mono text-xs text-primary tabular-nums">
                {ticketFormula}
              </p>
              <p className="mt-1 font-display text-base font-bold text-accent tabular-nums">
                = {formatMoney(data.averageTicket, locale)}
              </p>
              <button
                type="button"
                onClick={() => {
                  setTicketOpen(false);
                  onClearFilters();
                }}
                className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-espresso px-3 py-1.5 text-[11px] font-semibold text-espresso-ink transition-colors hover:opacity-90"
              >
                <span>{tx("Ver notas no arquivo", "View invoices in archive")}</span>
                <ArrowRightIcon className="h-3 w-3" />
              </button>
            </div>
          )}
        </div>

        {/* 3. Maior nota - abre dossie direto */}
        <button
          type="button"
          disabled={!data.largestDoc}
          onClick={() => {
            if (data.largestDoc) onOpenDocument(data.largestDoc);
          }}
          title={
            data.largestDoc
              ? `${data.largestDoc.issuer_name || data.largestDoc.filename} \u00b7 ${formatMoney(data.largestInvoice, locale)}`
              : tx("Nenhuma nota processada", "No processed invoice")
          }
          className="dp-surface dp-card-hover group relative flex cursor-pointer flex-col justify-between rounded-3xl p-5 text-left disabled:cursor-default disabled:opacity-60 lg:col-span-2"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
              {tx("Maior nota", "Largest invoice")}
            </span>
            <ExternalArrow className="h-3.5 w-3.5 shrink-0 text-muted transition-colors group-hover:text-accent" />
          </div>
          <div className="mt-3">
            <p className="font-display text-xl font-bold tracking-tight text-primary tabular-nums">
              {formatMoney(data.largestInvoice, locale)}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-muted">
              {data.largestDoc?.issuer_name || data.vendors[0]?.name || "\u2014"}
            </p>
          </div>
        </button>

        {/* 4. Itens lidos - rola para aba Maiores itens */}
        <button
          type="button"
          onClick={() => jumpToCharts("items")}
          title={tx(
            `${data.totalItems} itens extra\u00eddos (m\u00e9dia de ${data.avgItems} por nota processada)`,
            `${data.totalItems} line items (avg ${data.avgItems} per processed invoice)`
          )}
          className="dp-surface dp-card-hover group relative flex cursor-pointer flex-col justify-between rounded-3xl p-5 text-left lg:col-span-2"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
              {tx("Itens lidos", "Line items")}
            </span>
            <ExternalArrow className="h-3.5 w-3.5 shrink-0 text-muted transition-colors group-hover:text-accent" />
          </div>
          <div className="mt-3">
            <p className="font-display text-xl font-bold tracking-tight text-primary tabular-nums">
              {data.totalItems}
            </p>
            <p className="mt-0.5 text-[11px] text-muted">
              {tx(`m\u00e9dia ${data.avgItems}/nota`, `avg ${data.avgItems}/invoice`)}
            </p>
          </div>
        </button>

        {/* 5. Fornecedores - rola para aba Por fornecedor */}
        <button
          type="button"
          onClick={() => jumpToCharts("vendors")}
          title={
            data.vendors[0]
              ? tx(
                  `L\u00edder: ${data.vendors[0].name} (${data.vendors[0].share}% do volume)`,
                  `Top vendor: ${data.vendors[0].name} (${data.vendors[0].share}% of volume)`
                )
              : tx("Nenhum fornecedor ainda", "No vendors yet")
          }
          className="dp-surface dp-card-hover group relative flex cursor-pointer flex-col justify-between rounded-3xl p-5 text-left lg:col-span-2"
        >
          <div className="flex items-center justify-between gap-1">
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
              {tx("Fornecedores", "Vendors")}
            </span>
            <ExternalArrow className="h-3.5 w-3.5 shrink-0 text-muted transition-colors group-hover:text-accent" />
          </div>
          <div className="mt-3">
            <p className="font-display text-xl font-bold tracking-tight text-primary tabular-nums">
              {data.vendors.length}
            </p>
            <p className="mt-0.5 truncate text-[11px] text-muted">
              {data.vendors[0] ? `${tx("l\u00edder", "top")} ${data.vendors[0].share}%` : "\u2014"}
            </p>
          </div>
        </button>
      </div>

      {/* Estudo Analitico com faixas kraft de pasta suspensa */}
      <div id="insights-charts" className="mt-5 grid scroll-mt-24 grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="dp-surface flex flex-col overflow-hidden rounded-3xl lg:col-span-7">
          <div className="dp-kraft-strip flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <h3 className="font-display text-lg font-bold tracking-[-0.02em] text-primary">
              {chartTab === "vendors"
                ? tx("Peso por fornecedor", "Spend by vendor")
                : chartTab === "items"
                  ? tx("Itens mais relevantes", "Highest line items")
                  : t.metrics.chartMonthly}
            </h3>

            <div
              className="inline-flex w-fit items-center rounded-full border border-kraft-border bg-surface/90 p-1 font-mono text-[10px]"
              role="tablist"
            >
              {(
                [
                  { id: "vendors", label: tx("Fornecedores", "Vendors") },
                  { id: "items", label: tx("Maiores itens", "Top items") },
                  { id: "monthly", label: tx("Mensal", "Monthly") },
                ] as Array<{ id: ChartTab; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={chartTab === tab.id}
                  onClick={() => setChartTab(tab.id)}
                  className={`rounded-full px-3 py-1.5 transition-colors ${
                    chartTab === tab.id
                      ? "bg-espresso font-semibold text-espresso-ink"
                      : "text-secondary hover:text-primary"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-[250px] flex-1 p-5 sm:p-6">
            {chartTab === "vendors" && (
              data.vendors.length === 0 ? (
                <EmptyBox text={tx("Envie uma nota para comparar fornecedores", "Upload an invoice to compare vendors")} />
              ) : (
                <div className="space-y-3">
                  {data.vendors.slice(0, 6).map((v, idx) => (
                    <button
                      key={v.name}
                      type="button"
                      onClick={() => {
                        onFilterVendor(v.name);
                        document.getElementById("arquivo")?.scrollIntoView({ behavior: "smooth" });
                      }}
                      className="group w-full rounded-2xl border border-subtle bg-surface-paper p-4 text-left transition-all hover:border-accent-border hover:shadow-sm"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <div className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-primary group-hover:text-accent">
                            {v.name}
                          </span>
                          <span className="font-mono text-[10px] text-muted tabular-nums">
                            {v.count} {v.count === 1 ? tx("documento", "document") : tx("documentos", "documents")}
                          </span>
                        </div>
                        <div className="shrink-0 text-right">
                          <span className="block font-display text-sm font-bold text-primary tabular-nums">
                            {formatMoney(v.total, locale)}
                          </span>
                          <span className="font-mono text-[10px] font-semibold text-accent tabular-nums">
                            {v.share}%
                          </span>
                        </div>
                      </div>
                      <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.max(4, v.share)}%`,
                            backgroundColor: idx === 0 ? "var(--accent)" : "var(--bar-secondary)",
                          }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              )
            )}

            {chartTab === "items" && (
              data.topItems.length === 0 ? (
                <EmptyBox text={tx("Nenhum item extra\u00eddo ainda", "No extracted line items yet")} />
              ) : (
                <ul className="space-y-2.5">
                  {data.topItems.map((it) => (
                    <li key={it.key}>
                      <button
                        type="button"
                        onClick={() => onOpenDocument(it.doc)}
                        className="group flex w-full items-center justify-between gap-4 rounded-2xl border border-subtle bg-surface-paper px-4 py-3 text-left transition-all hover:border-accent-border hover:bg-accent-soft/40"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-primary group-hover:text-accent">
                            {it.description}
                          </p>
                          <p className="truncate font-mono text-[10px] text-muted tabular-nums">
                            {it.vendor} {"\u00b7"} {it.qty}x
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-2.5">
                          <span className="font-mono text-xs font-semibold text-primary tabular-nums">
                            {formatMoney(it.total, locale)}
                          </span>
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-muted text-muted transition-colors group-hover:bg-accent group-hover:text-accent-ink">
                            <ArrowRightIcon className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )
            )}

            {chartTab === "monthly" && (
              data.monthly.length === 0 ? (
                <EmptyBox text={tx("Sem s\u00e9rie mensal dispon\u00edvel", "No monthly history available")} />
              ) : data.monthly.length === 1 ? (
                <div className="flex h-[245px] flex-col justify-between rounded-2xl border border-subtle bg-surface-paper p-5">
                  <div className="flex flex-1 items-end justify-center border-b border-subtle pt-4">
                    <div className="flex flex-col items-center">
                      <span className="mb-2.5 rounded-full bg-espresso px-3.5 py-1 font-mono text-xs font-semibold text-espresso-accent tabular-nums">
                        {formatMoney(data.monthly[0].total, locale)}
                      </span>
                      <div className="h-28 w-24 rounded-t-2xl bg-gradient-to-t from-accent/25 to-accent/80" />
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-semibold text-primary tabular-nums">
                      {data.monthly[0].label} {"\u00b7"} {data.monthly[0].count} {t.metrics.docsUnit}
                    </span>
                    <span className="text-muted">
                      {tx(
                        "Envie notas de outro m\u00eas para formar a curva",
                        "Upload invoices from another month to draw the curve"
                      )}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="h-[245px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.monthly} margin={{ top: 10, right: 12, left: -4, bottom: 0 }}>
                      <defs>
                        <linearGradient id="dpStageArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.32} />
                          <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid vertical={false} stroke="var(--border-subtle)" strokeDasharray="3 4" />
                      <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
                      <YAxis axisLine={false} tickLine={false} width={58} tickFormatter={(v) => formatCompact(Number(v) || 0, locale)} tick={{ fill: "var(--text-muted)", fontSize: 11 }} />
                      <Tooltip cursor={{ stroke: "var(--border-strong)", strokeDasharray: "3 3" }} content={<MonthlyTooltip locale={locale} docsUnit={t.metrics.docsUnit} />} />
                      <Area
                        type="monotone"
                        dataKey="total"
                        stroke="var(--accent)"
                        strokeWidth={2.4}
                        fill="url(#dpStageArea)"
                        dot={{ r: 4, fill: "var(--surface)", stroke: "var(--accent)", strokeWidth: 2 }}
                        activeDot={{ r: 6, fill: "var(--accent)", stroke: "var(--surface)", strokeWidth: 2 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )
            )}
          </div>
        </div>

        <div className="dp-surface flex flex-col justify-between overflow-hidden rounded-3xl lg:col-span-5">
          <div>
            <div className="dp-kraft-strip flex items-center justify-between gap-2 px-5 py-3.5 sm:px-6">
              <h3 className="font-display text-lg font-bold tracking-[-0.02em] text-primary">
                {t.metrics.chartByCategory}
              </h3>
              {selectedCategory && (
                <button
                  type="button"
                  onClick={() => onSelectCategory("")}
                  className="rounded-full bg-espresso px-3 py-1 font-mono text-[10px] font-semibold uppercase text-espresso-accent transition-opacity hover:opacity-90"
                >
                  {tx("Limpar filtro", "Clear filter")}
                </button>
              )}
            </div>

            <div className="p-5 sm:p-6">
              {donutSlices.length === 0 ? (
                <EmptyBox text={tx("Nenhuma categoria classificada", "No categories classified")} />
              ) : (
                <div className="flex flex-col items-center gap-5">
                  <div className="relative flex h-38 w-38 shrink-0 items-center justify-center">
                    <svg width="152" height="152" viewBox="0 0 152 152" className="-rotate-90">
                      <circle cx="76" cy="76" r={radius} fill="none" stroke="var(--surface-muted)" strokeWidth="14" />
                      {donutSlices.map((slice) => {
                        const dimmed = Boolean(selectedCategory && selectedCategory !== slice.name);
                        return (
                          <circle
                            key={slice.name}
                            cx="76"
                            cy="76"
                            r={radius}
                            fill="none"
                            stroke={slice.color}
                            strokeWidth="14"
                            strokeDasharray={slice.dashArray}
                            strokeDashoffset={slice.dashOffset}
                            onClick={() =>
                              onSelectCategory(selectedCategory === slice.name ? "" : slice.name)
                            }
                            className="cursor-pointer transition-opacity duration-200"
                            style={{ opacity: dimmed ? 0.3 : 1 }}
                          />
                        );
                      })}
                    </svg>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="font-display text-[19px] leading-none font-bold text-primary tabular-nums">
                        {activeCategoryObj
                          ? `${activeCategoryObj.share}%`
                          : formatCompact(data.totalVolume, locale)}
                      </span>
                      <span className="mt-1 font-mono text-[10px] text-muted tabular-nums">
                        {activeCategoryObj
                          ? `${activeCategoryObj.count} ${activeCategoryObj.count === 1 ? tx("nota", "doc") : tx("notas", "docs")}`
                          : `${data.processedDocs} ${data.processedDocs === 1 ? tx("nota", "doc") : tx("notas", "docs")}`}
                      </span>
                    </div>
                  </div>

                  <ul className="w-full space-y-2">
                    {donutSlices.map((slice) => {
                      const active = selectedCategory === slice.name;
                      return (
                        <li key={slice.name}>
                          <button
                            type="button"
                            onClick={() => onSelectCategory(active ? "" : slice.name)}
                            className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-2.5 text-left transition-all ${
                              active
                                ? "border-accent bg-accent-soft ring-2 ring-accent/15"
                                : "border-subtle bg-surface-paper hover:border-strong"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <span
                                className="h-3 w-3 shrink-0 rounded-full"
                                style={{ backgroundColor: slice.color }}
                              />
                              <div className="min-w-0">
                                <span className="block truncate text-xs font-semibold text-primary">
                                  {slice.name}
                                </span>
                                <span className="font-mono text-[10px] text-muted tabular-nums">
                                  {formatMoney(slice.total, locale)} {"\u00b7"} {slice.count}{" "}
                                  {slice.count === 1 ? tx("nota", "doc") : tx("notas", "docs")}
                                </span>
                              </div>
                            </div>
                            <span className="shrink-0 rounded-full bg-surface-muted px-2.5 py-0.5 font-mono text-[11px] font-bold text-primary tabular-nums">
                              {slice.share}%
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}

              <div className="mt-5 rounded-2xl border border-kraft-border/60 bg-kraft-soft/65 px-4 py-3 text-xs leading-relaxed text-secondary">
                {data.vendors.length > 0 ? (
                  <p>
                    <span className="font-semibold text-primary">
                      {tx("Leitura r\u00e1pida:", "Quick read:")}
                    </span>{" "}
                    {tx(
                      `${data.vendors[0].name} concentra ${data.vendors[0].share}% do volume (${formatMoney(data.vendors[0].total, locale)})`,
                      `${data.vendors[0].name} accounts for ${data.vendors[0].share}% of spend (${formatMoney(data.vendors[0].total, locale)})`
                    )}
                  </p>
                ) : (
                  <p className="text-muted">
                    {tx(
                      "Envie notas para ver concentra\u00e7\u00e3o por fornecedor e concilia\u00e7\u00e3o autom\u00e1tica",
                      "Upload invoices to track vendor concentration and reconciliation"
                    )}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function EmptyBox({ text }: { text: string }) {
  return (
    <div className="flex h-[220px] items-center justify-center rounded-2xl border border-dashed border-subtle bg-surface-paper px-4 text-center text-xs text-muted">
      {text}
    </div>
  );
}