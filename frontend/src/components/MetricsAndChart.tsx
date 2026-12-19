"use client";

import React, { useMemo } from "react";
import { BarChart3, TrendingUp } from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DocumentRecord, MetricsResponse } from "@/types/document";
import { useTranslation } from "@/i18n/LanguageContext";

interface ParsedCategory {
  name: string;
  total: number;
  count: number;
  share: number;
}

interface ParsedVendor {
  name: string;
  total: number;
  count: number;
  share: number;
}

interface MonthlyPoint {
  rawMonth: string;
  label: string;
  total: number;
  count: number;
}

interface ParsedSummary {
  totalVolume: number;
  totalDocs: number;
  processedDocs: number;
  failedDocs: number;
  averageTicket: number;
  largestInvoice: number;
  totalItems: number;
  successRate: number;
  periodLabel: string;
  categories: ParsedCategory[];
  topCategory: ParsedCategory | null;
  vendors: ParsedVendor[];
  monthlyData: MonthlyPoint[];
}

const PT_MONTHS = [
  "Jan",
  "Fev",
  "Mar",
  "Abr",
  "Mai",
  "Jun",
  "Jul",
  "Ago",
  "Set",
  "Out",
  "Nov",
  "Dez",
];

const EN_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function formatMonthLabel(raw: string, locale: "pt" | "en"): string {
  const match = raw.match(/^(\d{4})-(\d{2})/);
  if (!match) return raw;
  const year = match[1].slice(2);
  const monthIdx = Math.max(0, Math.min(11, Number(match[2]) - 1));
  const names = locale === "pt" ? PT_MONTHS : EN_MONTHS;
  return locale === "pt"
    ? `${names[monthIdx]}/${year}`
    : `${names[monthIdx]} '${year}`;
}

function formatMoney(value: number, locale: "pt" | "en"): string {
  try {
    return new Intl.NumberFormat(locale === "pt" ? "pt-BR" : "en-US", {
      style: "currency",
      currency: "BRL",
      maximumFractionDigits: 2,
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
    const formatted = k >= 10 ? k.toFixed(0) : k.toFixed(1);
    return `R$ ${formatted.replace(".", locale === "pt" ? "," : ".")}k`;
  }
  return `R$ ${Math.round(value)}`;
}

function useParsedSummary(
  metrics: MetricsResponse | null,
  allDocuments: DocumentRecord[],
  locale: "pt" | "en"
): ParsedSummary {
  return useMemo(() => {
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
    let totalItems = 0;
    const vendorMap: { [name: string]: { total: number; count: number } } = {};

    allDocuments.forEach((doc) => {
      if (doc.status === "processed") {
        const amt = Number(doc.total_amount ?? 0) || 0;
        if (amt > largestInvoice) largestInvoice = amt;
        const name = (doc.issuer_name || doc.filename || "Desconhecido").trim();
        if (!vendorMap[name]) {
          vendorMap[name] = { total: 0, count: 0 };
        }
        vendorMap[name].total += amt;
        vendorMap[name].count += 1;
      }
      if (Array.isArray(doc.extracted_items)) {
        totalItems += doc.extracted_items.length;
      }
    });

    const vendorSum = Object.values(vendorMap).reduce(
      (acc, v) => acc + v.total,
      0
    );
    const vendors: ParsedVendor[] = Object.keys(vendorMap)
      .map((name) => {
        const info = vendorMap[name];
        const denom = vendorSum > 0 ? vendorSum : totalVolume;
        return {
          name,
          total: info.total,
          count: info.count,
          share: denom > 0 ? Math.round((info.total / denom) * 100) : 0,
        };
      })
      .sort((a, b) => b.total - a.total);

    const rawCategories = Array.isArray(raw.by_category) ? raw.by_category : [];
    const categories: ParsedCategory[] = rawCategories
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
      : Array.isArray(raw.monthly)
        ? raw.monthly
        : Array.isArray(raw.by_month)
          ? raw.by_month
          : [];

    const monthlyData: MonthlyPoint[] = rawMonthly.map((entry) => {
      const item = (entry ?? {}) as Record<string, unknown>;
      const rawMonth = String(item.month ?? item.period ?? "");
      return {
        rawMonth,
        label: formatMonthLabel(rawMonth, locale),
        total: Number(item.total_amount ?? item.total ?? 0) || 0,
        count: Number(item.document_count ?? item.count ?? 0) || 0,
      };
    });

    const periodLabel =
      monthlyData.length === 0
        ? "\u2014"
        : monthlyData.length === 1
          ? monthlyData[0].label
          : `${monthlyData[0].label} \u2192 ${monthlyData[monthlyData.length - 1].label}`;

    const successRate =
      totalDocs > 0 ? Math.round((processedDocs / totalDocs) * 100) : 0;

    return {
      totalVolume,
      totalDocs,
      processedDocs,
      failedDocs,
      averageTicket,
      largestInvoice,
      totalItems,
      successRate,
      periodLabel,
      categories,
      topCategory: categories[0] ?? null,
      vendors,
      monthlyData,
    };
  }, [metrics, allDocuments, locale]);
}

function ProgressRing({
  percent,
  hasFailures,
}: {
  percent: number;
  hasFailures: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 21;
  const circumference = 2 * Math.PI * r;
  const offset = circumference * (1 - clamped / 100);
  const strokeColor = hasFailures ? "var(--warning)" : "var(--accent)";

  return (
    <div className="relative flex h-13 w-13 shrink-0 items-center justify-center">
      <svg width="52" height="52" viewBox="0 0 52 52" className="-rotate-90">
        <circle
          cx="26"
          cy="26"
          r={r}
          fill="none"
          stroke="var(--surface-muted)"
          strokeWidth="4.5"
        />
        <circle
          cx="26"
          cy="26"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="4.5"
          strokeLinecap="butt"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-500"
        />
      </svg>
      <span className="absolute font-mono text-[11px] font-semibold text-primary tabular-nums">
        {clamped}%
      </span>
    </div>
  );
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ value?: number; payload?: MonthlyPoint }>;
  locale: "pt" | "en";
  docsUnit: string;
}

function MonthlyTooltip({
  active,
  payload,
  locale,
  docsUnit,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  return (
    <div className="dp-paper px-3 py-2 text-xs shadow-md">
      <p className="font-mono text-[10px] font-semibold uppercase text-muted">
        {point.rawMonth}
      </p>
      <p className="mt-0.5 text-sm font-semibold text-primary tabular-nums">
        {formatMoney(point.total, locale)}
      </p>
      <p className="text-[11px] text-secondary tabular-nums">
        {point.count} {docsUnit}
      </p>
    </div>
  );
}

/* 02 / EXTRATO - Coluna esquerda 4/12 com linhas pontilhadas + anel SVG + rodape serrilhado */
export function ExtratoCard({
  metrics,
  allDocuments,
  sessionId,
  loading,
}: {
  metrics: MetricsResponse | null;
  allDocuments: DocumentRecord[];
  sessionId: string;
  loading: boolean;
}) {
  const { locale, t } = useTranslation();
  const tx = (pt: string, en: string) => (locale === "pt" ? pt : en);
  const s = useParsedSummary(metrics, allDocuments, locale);

  const stampText =
    s.totalDocs === 0
      ? tx("AGUARDANDO PDF", "AWAITING PDF")
      : s.failedDocs > 0
        ? tx("REVISAR FALHAS", "REVIEW ERRORS")
        : tx("CONSOLIDADO", "RECONCILED");

  const stampClass =
    s.totalDocs === 0
      ? "border-subtle bg-surface-muted/70 text-muted"
      : s.failedDocs > 0
        ? "border-warning-border bg-warning-soft text-warning"
        : "border-accent-border bg-accent-soft text-accent";

  if (loading && !metrics) {
    return (
      <section className="dp-paper animate-pulse p-4">
        <div className="h-3 w-28 bg-surface-muted" />
        <div className="mt-4 h-9 w-40 bg-surface-muted" />
        <div className="mt-5 space-y-2.5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-3 w-full bg-surface-muted/75" />
          ))}
        </div>
      </section>
    );
  }

  const rows: Array<{ label: string; value: string; tone?: string }> = [
    {
      label: tx("Documentos processados", "Processed documents"),
      value: String(s.processedDocs),
      tone: "text-accent",
    },
    {
      label: tx("Falhas de leitura", "Failed reads"),
      value: String(s.failedDocs),
      tone: s.failedDocs > 0 ? "text-danger" : "text-primary",
    },
    {
      label: tx("Ticket m\u00e9dio", "Average ticket"),
      value: formatMoney(s.averageTicket, locale),
    },
    {
      label: tx("Maior nota", "Largest invoice"),
      value: formatMoney(s.largestInvoice, locale),
    },
    {
      label: tx("Itens extra\u00eddos", "Extracted items"),
      value: String(s.totalItems),
    },
    {
      label: tx("Per\u00edodo ativo", "Active period"),
      value: s.periodLabel,
    },
    {
      label: tx("Categoria l\u00edder", "Top category"),
      value: s.topCategory?.name || "\u2014",
    },
  ];

  return (
    <section className="relative">
      <div className="dp-paper border-b-0 p-4 pb-5">
        {/* Cabecalho do Extrato */}
        <div className="flex items-center justify-between gap-2 border-b border-dashed border-subtle pb-2.5">
          <span className="dp-index">
            02 / {tx("Extrato", "Summary Slip")}
          </span>
          <span className="font-mono text-[10px] text-muted">
            #{sessionId ? sessionId.slice(0, 8) : "--------"}
          </span>
        </div>

        {/* Volume total + anel de taxa de sucesso */}
        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-muted">
                {tx("Volume total", "Total volume")}
              </span>
              <span className="rounded-[2px] border border-subtle bg-surface-muted px-1 py-0.5 font-mono text-[9px] font-semibold text-secondary">
                BRL
              </span>
            </div>
            <p className="mt-1 truncate text-[28px] leading-none font-semibold tracking-[-0.03em] text-primary tabular-nums">
              {formatMoney(s.totalVolume, locale)}
            </p>
            <p className="mt-1.5 text-[11px] text-muted tabular-nums">
              {s.totalDocs} {t.metrics.docsUnit} {"\u00b7"}{" "}
              {s.totalDocs > 0
                ? tx("taxa de leitura ok", "read success rate")
                : tx("sess\u00e3o vazia", "empty session")}
            </p>
          </div>

          <ProgressRing
            percent={s.successRate}
            hasFailures={s.failedDocs > 0}
          />
        </div>

        {/* Linhas pontilhadas de livro-razao */}
        <div className="mt-5 space-y-2.5 border-t border-dashed border-subtle pt-4">
          {rows.map((row) => (
            <div
              key={row.label}
              className="flex items-baseline text-[11px] leading-snug"
            >
              <span className="shrink-0 text-secondary">{row.label}</span>
              <span className="dp-leader" aria-hidden="true" />
              <span
                className={`max-w-[46%] truncate font-mono text-[11px] font-semibold tabular-nums ${
                  row.tone || "text-primary"
                }`}
                title={row.value}
              >
                {row.value}
              </span>
            </div>
          ))}
        </div>

        {/* Rodape com carimbo tecnico */}
        <div className="mt-5 flex items-center justify-between border-t border-dashed border-subtle pt-3">
          <span className="font-mono text-[9px] uppercase tracking-[0.10em] text-muted">
            {tx("Status da sess\u00e3o", "Session status")}
          </span>
          <span className={`dp-stamp ${stampClass}`}>{stampText}</span>
        </div>
      </div>

      {/* Borda inferior serrilhada de cupom fiscal */}
      <div className="border-x border-subtle bg-surface-paper">
        <div className="dp-receipt-edge-canvas" aria-hidden="true" />
      </div>
    </section>
  );
}

/* 03 / SINAIS - Coluna direita 8/12 (pulso de 1 mes corrigido + barras clicaveis + Top Fornecedores) */
export function SignalsPanel({
  metrics,
  allDocuments,
  selectedCategory,
  onSelectCategory,
  loading,
}: {
  metrics: MetricsResponse | null;
  allDocuments: DocumentRecord[];
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  loading: boolean;
}) {
  const { locale, t } = useTranslation();
  const tx = (pt: string, en: string) => (locale === "pt" ? pt : en);
  const s = useParsedSummary(metrics, allDocuments, locale);

  if (loading && !metrics) {
    return (
      <section className="dp-panel p-4">
        <div className="h-3 w-24 animate-pulse bg-surface-muted" />
        <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="h-[196px] animate-pulse bg-surface-muted/60 lg:col-span-6" />
          <div className="h-[196px] animate-pulse bg-surface-muted/60 lg:col-span-6" />
        </div>
      </section>
    );
  }

  const singleMonth = s.monthlyData.length === 1 ? s.monthlyData[0] : null;

  return (
    <section className="dp-panel p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="dp-index">03 / {tx("Sinais", "Signals")}</span>
          <span className="hidden h-3 w-px bg-subtle sm:inline-block" />
          <span className="hidden text-[11px] text-muted sm:inline-block">
            {tx(
              "Clique em uma categoria para filtrar os registros abaixo",
              "Click a category bar to filter records below"
            )}
          </span>
        </div>

        {selectedCategory && (
          <button
            type="button"
            onClick={() => onSelectCategory("")}
            className="dp-stamp border-accent-border bg-accent-soft text-accent transition-colors hover:bg-accent hover:text-[#eceae3] dark:hover:text-[#051a12]"
          >
            {selectedCategory} {"\u00d7"}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        {/* Esquerda: Evolucao Mensal */}
        <div className="flex min-w-0 flex-col border border-subtle bg-surface-paper p-3.5 lg:col-span-6">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-xs font-semibold text-primary">
                {t.metrics.chartMonthly}
              </h2>
              <p className="text-[10px] text-muted">
                {tx("Por compet\u00eancia de emiss\u00e3o", "By invoice issue month")}
              </p>
            </div>
            <TrendingUp className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
          </div>

          {s.monthlyData.length === 0 ? (
            <div className="flex h-[156px] items-center justify-center border border-dashed border-subtle text-center text-[11px] text-muted">
              {tx("Sem s\u00e9rie mensal ainda.", "No monthly data yet.")}
            </div>
          ) : singleMonth ? (
            /* Fix para 1 unico mes: haste de pulso vertical + pilula de valor */
            <div className="flex h-[156px] flex-col justify-between pt-1">
              <div className="relative flex flex-1 items-end justify-center border-b border-subtle pb-0">
                {/* Linhas horizontais de referencia sutis */}
                <div className="pointer-events-none absolute inset-x-0 top-3 border-b border-dashed border-subtle/80" />
                <div className="pointer-events-none absolute inset-x-0 top-1/2 border-b border-dashed border-subtle/80" />

                <div className="relative z-10 flex flex-col items-center">
                  <span className="mb-1.5 rounded-[2px] border border-accent-border bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-accent tabular-nums">
                    {formatMoney(singleMonth.total, locale)}
                  </span>
                  <div className="h-3 w-3 rounded-full border-2 border-accent bg-surface-paper" />
                  <div className="h-16 w-px border-l border-dashed border-accent" />
                </div>
              </div>

              <div className="mt-2 flex items-center justify-between text-[10px]">
                <span className="font-mono font-semibold text-primary">
                  {singleMonth.label} {"\u00b7"} {singleMonth.count}{" "}
                  {t.metrics.docsUnit}
                </span>
                <span className="text-muted">
                  {tx(
                    "Envie outro m\u00eas para tra\u00e7ar curva",
                    "Add another month for curve"
                  )}
                </span>
              </div>
            </div>
          ) : (
            <div className="h-[156px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={s.monthlyData}
                  margin={{ top: 8, right: 10, left: -8, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="dpAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.28} />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--border-subtle)"
                    strokeDasharray="2 3"
                  />
                  <XAxis
                    dataKey="label"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    width={54}
                    tickFormatter={(v) => formatCompact(Number(v) || 0, locale)}
                    tick={{ fill: "var(--text-muted)", fontSize: 10 }}
                  />
                  <Tooltip
                    cursor={{ stroke: "var(--border-strong)", strokeDasharray: "3 3" }}
                    content={
                      <MonthlyTooltip
                        locale={locale}
                        docsUnit={t.metrics.docsUnit}
                      />
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke="var(--accent)"
                    strokeWidth={2}
                    fill="url(#dpAreaFill)"
                    dot={{
                      r: 3.5,
                      fill: "var(--surface-paper)",
                      stroke: "var(--accent)",
                      strokeWidth: 2,
                    }}
                    activeDot={{
                      r: 5,
                      fill: "var(--accent)",
                      stroke: "var(--surface-paper)",
                      strokeWidth: 2,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Direita: Categorias clicaveis + Top Fornecedores */}
        <div className="flex min-w-0 flex-col border border-subtle bg-surface-paper p-3.5 lg:col-span-6">
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-xs font-semibold text-primary">
                {t.metrics.chartByCategory}
              </h2>
              <p className="text-[10px] text-muted">
                {tx("Peso no volume consolidado", "Share of consolidated spend")}
              </p>
            </div>
            <BarChart3 className="h-3.5 w-3.5 text-muted" strokeWidth={1.75} />
          </div>

          {s.categories.length === 0 ? (
            <div className="flex h-[156px] items-center justify-center border border-dashed border-subtle text-center text-[11px] text-muted">
              {tx("Sem categorias registradas.", "No categories recorded yet.")}
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-3">
              <ul className="space-y-2">
                {s.categories.slice(0, 4).map((cat, idx) => {
                  const isActive = selectedCategory === cat.name;
                  return (
                    <li key={cat.name}>
                      <button
                        type="button"
                        onClick={() =>
                          onSelectCategory(isActive ? "" : cat.name)
                        }
                        className={`w-full rounded-[2px] border px-2 py-1.5 text-left transition-colors ${
                          isActive
                            ? "border-accent-border bg-accent-soft"
                            : "border-transparent hover:border-subtle hover:bg-surface-muted/60"
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2 text-[11px]">
                          <span className="truncate font-medium text-primary">
                            {cat.name}
                          </span>
                          <span className="shrink-0 font-mono font-semibold text-primary tabular-nums">
                            {formatMoney(cat.total, locale)}{" "}
                            <span className="text-[10px] font-normal text-muted">
                              {cat.share}%
                            </span>
                          </span>
                        </div>
                        <div className="mt-1 h-1.5 w-full overflow-hidden bg-surface-muted">
                          <div
                            className="h-full transition-all duration-300"
                            style={{
                              width: `${Math.max(4, cat.share)}%`,
                              backgroundColor:
                                isActive || idx === 0
                                  ? "var(--accent)"
                                  : "var(--bar-secondary)",
                            }}
                          />
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {/* Ranking compacto de fornecedores quando ha poucas categorias */}
              {s.categories.length <= 2 && s.vendors.length > 0 && (
                <div className="border-t border-dashed border-subtle pt-2.5">
                  <p className="mb-1.5 font-mono text-[9px] font-semibold uppercase tracking-[0.10em] text-muted">
                    {tx("Principais fornecedores", "Top vendors")}
                  </p>
                  <div className="space-y-1.5">
                    {s.vendors.slice(0, 3).map((v) => (
                      <div
                        key={v.name}
                        className="flex items-center gap-2 text-[11px]"
                      >
                        <span className="min-w-0 flex-1 truncate text-secondary">
                          {v.name}
                        </span>
                        <div className="h-1 w-14 shrink-0 overflow-hidden bg-surface-muted">
                          <div
                            className="h-full bg-strong"
                            style={{ width: `${Math.max(6, v.share)}%` }}
                          />
                        </div>
                        <span className="w-8 shrink-0 text-right font-mono text-[10px] font-semibold text-primary tabular-nums">
                          {v.share}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}