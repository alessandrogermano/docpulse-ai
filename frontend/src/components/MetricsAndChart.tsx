"use client";

import React, { useEffect, useState } from "react";
import {
  BarChart3,
  FileText,
  Layers,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { useTheme } from "next-themes";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { MetricsResponse } from "@/types/document";
import { useTranslation } from "@/i18n/LanguageContext";

interface MetricsAndChartProps {
  metrics: MetricsResponse | null;
  loading: boolean;
}

export function MetricsAndChart({ metrics, loading }: MetricsAndChartProps) {
  const { locale, t } = useTranslation();
  const { resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && resolvedTheme === "dark";
  const accentColor = isDark ? "#10b981" : "#047857";
  const surfaceColor = isDark ? "#15171a" : "#fbfaf8";
  const gridColor = isDark ? "#262a30" : "#dfddd6";
  const tickColor = isDark ? "#8c8c86" : "#71716a";
  const tooltipText = isDark ? "#f2f1ee" : "#18181b";

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat(locale === "pt" ? "pt-BR" : "en-US", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const formatCompactCurrency = (value: number) => {
    if (value === 0) return "R$ 0";
    if (Math.abs(value) >= 1000) {
      const k = (value / 1000).toLocaleString(
        locale === "pt" ? "pt-BR" : "en-US",
        { maximumFractionDigits: 1 }
      );
      return `R$ ${k}k`;
    }
    return `R$ ${value.toFixed(0)}`;
  };

  const raw = (metrics ?? {}) as unknown as Record<string, unknown>;
  const totalSpend =
    Number(raw.total_spend ?? raw.total_amount ?? raw.total_volume ?? 0) || 0;
  const totalDocs = Number(raw.total_documents ?? raw.total_docs ?? 0) || 0;
  const processedDocs =
    Number(raw.processed_documents ?? raw.processed_docs ?? 0) || 0;
  const failedDocs = Number(raw.failed_documents ?? raw.failed_docs ?? 0) || 0;
  const averageTicket =
    Number(
      raw.average_ticket ??
        raw.average_amount ??
        (processedDocs > 0 ? totalSpend / processedDocs : 0)
    ) || 0;

  const rawCategories = Array.isArray(raw.by_category) ? raw.by_category : [];
  const categoryData = rawCategories.map((item: Record<string, unknown>) => ({
    name: String(
      item.category ?? item.name ?? (locale === "pt" ? "Outros" : "Other")
    ),
    total: Number(item.total_amount ?? item.total ?? 0) || 0,
    count: Number(item.document_count ?? item.count ?? 0) || 0,
  }));

  const rawMonths = Array.isArray(raw.monthly_evolution)
    ? raw.monthly_evolution
    : Array.isArray(raw.by_month)
    ? raw.by_month
    : [];
  const monthlyData = rawMonths.map((item: Record<string, unknown>) => ({
    month: String(item.month ?? ""),
    total: Number(item.total_amount ?? item.total ?? 0) || 0,
    count: Number(item.document_count ?? item.count ?? 0) || 0,
  }));

  const successRate =
    totalDocs > 0 ? Math.round((processedDocs / totalDocs) * 100) : 0;

  const topCategory = categoryData[0];
  const topCategoryShare =
    topCategory && totalSpend > 0
      ? Math.round((topCategory.total / totalSpend) * 100)
      : 0;

  if (loading && !metrics) {
    return (
      <section className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="rounded-xl border border-subtle bg-surface p-5"
            >
              <div className="h-3.5 w-24 animate-pulse rounded bg-surface-muted" />
              <div className="mt-4 h-7 w-32 animate-pulse rounded bg-surface-muted" />
              <div className="mt-3 h-3 w-28 animate-pulse rounded bg-surface-muted" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="h-72 animate-pulse rounded-xl border border-subtle bg-surface"
            />
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-4">
      {/* 4 KPIs em superficies neutras e leitura rapida */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Volume Total */}
        <div className="rounded-xl border border-subtle bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-secondary">
              {t.metrics.totalSpend}
            </span>
            <Wallet className="h-4 w-4 text-muted" />
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-primary tabular-nums">
            {formatCurrency(totalSpend)}
          </p>
          <p className="mt-2 text-xs text-muted">
            {locale === "pt"
              ? "BRL • consolidado na sessão"
              : "BRL • session total"}
          </p>
        </div>

        {/* Documentos */}
        <div className="rounded-xl border border-subtle bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-secondary">
              {t.metrics.totalDocuments}
            </span>
            <FileText className="h-4 w-4 text-muted" />
          </div>
          <div className="mt-3 flex items-baseline justify-between gap-2">
            <p className="text-2xl font-bold tracking-tight text-primary tabular-nums">
              {totalDocs}
            </p>
            {totalDocs > 0 && (
              <span className="font-mono text-xs font-medium text-accent tabular-nums">
                {successRate}%
              </span>
            )}
          </div>
          <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-accent transition-all duration-300"
              style={{ width: `${successRate}%` }}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-muted tabular-nums">
            {processedDocs} {t.metrics.processedCount}
            {" • "}
            <span className={failedDocs > 0 ? "font-medium text-danger" : ""}>
              {failedDocs} {t.metrics.failedCount}
            </span>
          </p>
        </div>

        {/* Ticket Medio */}
        <div className="rounded-xl border border-subtle bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-secondary">
              {t.metrics.averageTicket}
            </span>
            <TrendingUp className="h-4 w-4 text-muted" />
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-primary tabular-nums">
            {formatCurrency(averageTicket)}
          </p>
          <p className="mt-2 text-xs text-muted">
            {locale === "pt"
              ? "Média por nota processada"
              : "Average per processed invoice"}
          </p>
        </div>

        {/* Categoria Lider */}
        <div className="rounded-xl border border-subtle bg-surface p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-secondary">
              {locale === "pt" ? "Categoria principal" : "Top category"}
            </span>
            <Layers className="h-4 w-4 text-muted" />
          </div>
          <p
            title={topCategory?.name || "-"}
            className="mt-3 truncate text-lg font-bold tracking-tight text-primary"
          >
            {topCategory?.name || "—"}
          </p>
          <p className="mt-2 text-xs text-muted tabular-nums">
            {topCategory
              ? `${topCategory.count} ${t.metrics.docsUnit} • ${topCategoryShare}% ${
                  locale === "pt" ? "do total" : "of total"
                }`
              : `0 ${t.metrics.docsUnit}`}
          </p>
        </div>
      </div>

      {/* Graficos (cor unica esmeralda, zero arco-iris) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Por Categoria */}
        <div className="min-w-0 rounded-xl border border-subtle bg-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold tracking-tight text-primary">
                {t.metrics.chartByCategory}
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                {locale === "pt"
                  ? "Distribuição do volume por centro de custo"
                  : "Spend allocation by expense category"}
              </p>
            </div>
            <BarChart3 className="h-4 w-4 text-muted" />
          </div>

          {categoryData.length === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-lg border border-dashed border-subtle bg-canvas px-4 text-center text-xs text-muted">
              {t.metrics.noChartData}
            </div>
          ) : (
            <div className="h-60 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryData}
                  margin={{ top: 8, right: 12, left: 0, bottom: 16 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={gridColor}
                  />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: tickColor }}
                    interval={0}
                    angle={categoryData.length > 3 ? -12 : 0}
                    textAnchor={categoryData.length > 3 ? "end" : "middle"}
                    height={42}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={formatCompactCurrency}
                    tick={{ fontSize: 11, fill: tickColor }}
                    width={64}
                  />
                  <Tooltip
                    cursor={{ fill: isDark ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.03)" }}
                    formatter={(value) => [
                      formatCurrency(Number(value ?? 0)),
                      t.metrics.totalSpend,
                    ]}
                    contentStyle={{
                      borderRadius: "0.5rem",
                      border: `1px solid ${gridColor}`,
                      backgroundColor: surfaceColor,
                      color: tooltipText,
                      fontSize: "12px",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                    }}
                    labelStyle={{ color: tooltipText, fontWeight: 600 }}
                  />
                  <Bar
                    dataKey="total"
                    fill={accentColor}
                    radius={[5, 5, 0, 0]}
                    maxBarSize={44}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Evolucao Mensal */}
        <div className="min-w-0 rounded-xl border border-subtle bg-surface p-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold tracking-tight text-primary">
                {t.metrics.chartMonthly}
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                {locale === "pt"
                  ? "Competência por data de emissão da nota"
                  : "Series grouped by invoice issue month"}
              </p>
            </div>
            <TrendingUp className="h-4 w-4 text-muted" />
          </div>

          {monthlyData.length === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-lg border border-dashed border-subtle bg-canvas px-4 text-center text-xs text-muted">
              {t.metrics.noChartData}
            </div>
          ) : (
            <div className="h-60 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={monthlyData}
                  margin={{ top: 8, right: 16, left: 0, bottom: 16 }}
                >
                  <defs>
                    <linearGradient
                      id="docpulseEmeraldArea"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor={accentColor}
                        stopOpacity={isDark ? 0.24 : 0.16}
                      />
                      <stop
                        offset="95%"
                        stopColor={accentColor}
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={gridColor}
                  />
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: tickColor }}
                    height={36}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={formatCompactCurrency}
                    tick={{ fontSize: 11, fill: tickColor }}
                    width={64}
                  />
                  <Tooltip
                    formatter={(value) => [
                      formatCurrency(Number(value ?? 0)),
                      t.metrics.totalSpend,
                    ]}
                    contentStyle={{
                      borderRadius: "0.5rem",
                      border: `1px solid ${gridColor}`,
                      backgroundColor: surfaceColor,
                      color: tooltipText,
                      fontSize: "12px",
                      boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                    }}
                    labelStyle={{ color: tooltipText, fontWeight: 600 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="total"
                    stroke={accentColor}
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#docpulseEmeraldArea)"
                    dot={{
                      r: 4,
                      strokeWidth: 2,
                      stroke: accentColor,
                      fill: surfaceColor,
                    }}
                    activeDot={{
                      r: 5,
                      strokeWidth: 2,
                      stroke: surfaceColor,
                      fill: accentColor,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}