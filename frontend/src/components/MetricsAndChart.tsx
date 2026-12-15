"use client";

import React from "react";
import {
  BarChart3,
  DollarSign,
  FileSpreadsheet,
  Layers,
  TrendingUp,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DocumentRecord, MetricsResponse } from "@/types/document";
import { useTranslation } from "@/i18n/LanguageContext";

interface MetricsAndChartProps {
  metrics: MetricsResponse | null;
  documents: DocumentRecord[];
  loading: boolean;
  isProcessing?: boolean;
}

export function MetricsAndChart({
  metrics,
  documents,
  loading,
  isProcessing = false,
}: MetricsAndChartProps) {
  const { locale, t } = useTranslation();

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat(locale === "pt" ? "pt-BR" : "en-US", {
      style: "currency",
      currency: "BRL",
    }).format(value);
  };

  const formatCompactCurrency = (value: number) => {
    if (value === 0) return locale === "pt" ? "R$ 0" : "R$0";
    if (Math.abs(value) >= 1000) {
      const k = (value / 1000).toLocaleString(
        locale === "pt" ? "pt-BR" : "en-US",
        { maximumFractionDigits: 1 }
      );
      return locale === "pt" ? `R$ ${k}k` : `R$${k}k`;
    }
    return `R$ ${value.toFixed(0)}`;
  };

  const raw = (metrics ?? {}) as Record<string, unknown>;

  const processedList = documents.filter((d) => d.status === "processed");
  const failedList = documents.filter((d) => d.status === "failed");
  const docsSumAmount = processedList.reduce((acc, doc) => {
    const num = Number(doc.total_amount ?? 0);
    return acc + (Number.isFinite(num) ? num : 0);
  }, 0);

  const apiTotalSpend = Number(
    raw.total_spend ?? raw.total_amount ?? raw.total_volume ?? 0
  );
  const totalVolume =
    Number.isFinite(apiTotalSpend) && apiTotalSpend > 0
      ? apiTotalSpend
      : docsSumAmount;

  const totalDocs =
    Number(raw.total_documents ?? raw.total_docs ?? documents.length) || 0;
  const processedDocs =
    Number(
      raw.processed_documents ?? raw.processed_docs ?? processedList.length
    ) || 0;
  const failedDocs =
    Number(raw.failed_documents ?? raw.failed_docs ?? failedList.length) || 0;

  const apiAvg = Number(
    raw.average_spend ?? raw.average_ticket ?? raw.average_amount ?? 0
  );
  const averageTicket =
    Number.isFinite(apiAvg) && apiAvg > 0
      ? apiAvg
      : processedDocs > 0
      ? totalVolume / processedDocs
      : 0;

  const rawCategories = Array.isArray(raw.by_category) ? raw.by_category : [];
  const categoryData = rawCategories.map((item: Record<string, unknown>) => {
    const catName = String(item.category ?? item.name ?? "Outros");
    const catTotal =
      Number(item.total_spend ?? item.total_amount ?? item.total ?? 0) || 0;
    const rawCount = Number(item.document_count ?? item.count ?? 0) || 0;
    const fallbackCount = processedList.filter(
      (d) => (d.category || "Outros") === catName
    ).length;

    return {
      name: catName,
      total: catTotal,
      count: rawCount > 0 ? rawCount : fallbackCount || (catTotal > 0 ? 1 : 0),
    };
  });

  const rawMonths = Array.isArray(raw.monthly_spend)
    ? raw.monthly_spend
    : Array.isArray(raw.by_month)
    ? raw.by_month
    : [];

  let monthlyData = rawMonths.map((item: Record<string, unknown>) => ({
    month: String(item.month ?? item.period ?? ""),
    total:
      Number(item.total_spend ?? item.total_amount ?? item.total ?? 0) || 0,
    count: Number(item.document_count ?? item.count ?? 0) || 0,
  }));

  if (monthlyData.length === 0 && processedList.length > 0) {
    const byMonthMap = new Map<string, { total: number; count: number }>();
    for (const doc of processedList) {
      if (!doc.issue_date || doc.issue_date.length < 7) continue;
      const monthKey = doc.issue_date.slice(0, 7);
      const val = Number(doc.total_amount ?? 0) || 0;
      const current = byMonthMap.get(monthKey) ?? { total: 0, count: 0 };
      byMonthMap.set(monthKey, {
        total: current.total + val,
        count: current.count + 1,
      });
    }
    monthlyData = Array.from(byMonthMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, data]) => ({
        month,
        total: data.total,
        count: data.count,
      }));
  }

  const successRate =
    totalDocs > 0 ? Math.round((processedDocs / totalDocs) * 100) : 0;

  const topCategory = categoryData[0];
  const topCategoryShare =
    topCategory && totalVolume > 0
      ? Math.round((topCategory.total / totalVolume) * 100)
      : 0;

  if (loading || isProcessing) {
    return (
      <section className="space-y-5">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm dark:border-slate-800/90 dark:bg-[#0b1222]/95"
            >
              <div className="animate-pulse">
                <div className="flex items-center justify-between">
                  <div className="h-3.5 w-28 rounded-md bg-slate-200 dark:bg-slate-700/80" />
                  <div className="h-8 w-8 rounded-xl bg-slate-200 dark:bg-slate-700/80" />
                </div>
                <div className="mt-4 h-7 w-36 rounded-lg bg-slate-300/90 dark:bg-slate-700" />
                <div className="mt-3.5 flex items-center gap-2">
                  <div className="h-3 w-12 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-3 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {[1, 2].map((chartIdx) => (
            <div
              key={chartIdx}
              className="rounded-2xl border border-slate-200/90 bg-white/95 p-6 shadow-sm dark:border-slate-800/90 dark:bg-[#0b1222]/95"
            >
              <div className="animate-pulse">
                <div className="mb-6 flex items-center justify-between">
                  <div className="space-y-2">
                    <div className="h-4 w-40 rounded-md bg-slate-300/90 dark:bg-slate-700" />
                    <div className="h-3 w-56 rounded-md bg-slate-200 dark:bg-slate-800" />
                  </div>
                  <div className="h-5 w-5 rounded-md bg-slate-200 dark:bg-slate-700/80" />
                </div>

                <div className="relative flex h-60 flex-col justify-between rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50">
                  <div className="border-b border-dashed border-slate-200 dark:border-slate-800" />
                  <div className="border-b border-dashed border-slate-200 dark:border-slate-800" />
                  <div className="border-b border-dashed border-slate-200 dark:border-slate-800" />

                  <div className="flex h-36 items-end justify-around gap-4 px-4 pt-4">
                    <div className="h-20 w-10 rounded-t-lg bg-slate-300/80 dark:bg-slate-700/80" />
                    <div className="h-32 w-10 rounded-t-lg bg-slate-300 dark:bg-slate-700" />
                    <div className="h-24 w-10 rounded-t-lg bg-slate-300/80 dark:bg-slate-700/80" />
                    <div className="h-36 w-10 rounded-t-lg bg-slate-300 dark:bg-slate-700" />
                    <div className="h-16 w-10 rounded-t-lg bg-slate-300/70 dark:bg-slate-700/70" />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-5">
      {/* KPIs Executivos */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Volume Financeiro */}
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm ring-1 ring-slate-950/[0.02] transition hover:border-blue-300/80 dark:border-slate-800/90 dark:bg-[#0b1222]/95 dark:ring-white/[0.03] dark:hover:border-blue-500/30">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.metrics.totalSpend}
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-500/15 dark:bg-blue-950/80 dark:text-blue-400 dark:ring-blue-400/20">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
            {formatCurrency(totalVolume)}
          </p>
          <div className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex rounded-md bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700 dark:bg-blue-950/80 dark:text-blue-300">
              BRL
            </span>
            <span>
              {locale === "pt"
                ? "Consolidado na sessão"
                : "Consolidated in session"}
            </span>
          </div>
        </div>

        {/* Card 2: Documentos na Sessao */}
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm ring-1 ring-slate-950/[0.02] transition hover:border-emerald-300/80 dark:border-slate-800/90 dark:bg-[#0b1222]/95 dark:ring-white/[0.03] dark:hover:border-emerald-500/30">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.metrics.totalDocuments}
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-500/15 dark:bg-emerald-950/80 dark:text-emerald-400 dark:ring-emerald-400/20">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <p className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
              {totalDocs}
            </p>
            {totalDocs > 0 && (
              <span className="text-xs font-semibold text-emerald-600 tabular-nums dark:text-emerald-400">
                {successRate}% {locale === "pt" ? "sucesso" : "success"}
              </span>
            )}
          </div>
          <div className="mt-2.5 space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                style={{ width: `${successRate}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              {processedDocs} {t.metrics.processedCount} • {failedDocs}{" "}
              {t.metrics.failedCount}
            </p>
          </div>
        </div>

        {/* Card 3: Ticket Medio */}
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm ring-1 ring-slate-950/[0.02] transition hover:border-indigo-300/80 dark:border-slate-800/90 dark:bg-[#0b1222]/95 dark:ring-white/[0.03] dark:hover:border-indigo-500/30">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.metrics.averageTicket}
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 ring-1 ring-indigo-500/15 dark:bg-indigo-950/80 dark:text-indigo-400 dark:ring-indigo-400/20">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-2xl font-bold tracking-tight text-slate-900 tabular-nums dark:text-white">
            {formatCurrency(averageTicket)}
          </p>
          <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
            {locale === "pt"
              ? "Média por fatura processada"
              : "Average per processed invoice"}
          </p>
        </div>

        {/* Card 4: Categoria Lider */}
        <div className="group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 p-5 shadow-sm ring-1 ring-slate-950/[0.02] transition hover:border-violet-300/80 dark:border-slate-800/90 dark:bg-[#0b1222]/95 dark:ring-white/[0.03] dark:hover:border-violet-500/30">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.metrics.chartByCategory}
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-600 ring-1 ring-violet-500/15 dark:bg-violet-950/80 dark:text-violet-400 dark:ring-violet-400/20">
              <Layers className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 truncate text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            {topCategory?.name || "—"}
          </p>
          <p className="mt-2.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
            {topCategory
              ? `${topCategory.count} ${t.metrics.docsUnit} • ${topCategoryShare}% ${
                  locale === "pt" ? "do volume" : "of volume"
                }`
              : `0 ${t.metrics.docsUnit}`}
          </p>
        </div>
      </div>

      {/* Graficos Analiticos */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Por Categoria */}
        <div className="min-w-0 rounded-2xl border border-slate-200/90 bg-white/95 p-6 shadow-sm ring-1 ring-slate-950/[0.02] dark:border-slate-800/90 dark:bg-[#0b1222]/95 dark:ring-white/[0.03]">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                {t.metrics.chartByCategory}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {locale === "pt"
                  ? "Alocação financeira agrupada por centro de custo"
                  : "Financial allocation grouped by expense category"}
              </p>
            </div>
            <BarChart3 className="h-4 w-4 text-blue-500/70" />
          </div>

          {categoryData.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
              {t.metrics.noChartData}
            </div>
          ) : (
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categoryData}
                  margin={{ top: 10, right: 16, left: 0, bottom: 18 }}
                >
                  <defs>
                    <linearGradient
                      id="categoryBarGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.95} />
                      <stop
                        offset="100%"
                        stopColor="#6366f1"
                        stopOpacity={0.75}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#94a3b8"
                    strokeOpacity={0.18}
                  />
                  <XAxis
                    dataKey="name"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    interval={0}
                    angle={-10}
                    textAnchor="end"
                    height={46}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={formatCompactCurrency}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    width={62}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
                    formatter={(value) => [
                      formatCurrency(Number(value ?? 0)),
                      t.metrics.totalSpend,
                    ]}
                    contentStyle={{
                      borderRadius: "0.75rem",
                      border: "1px solid rgba(148, 163, 184, 0.25)",
                      backgroundColor: "rgba(15, 23, 42, 0.94)",
                      color: "#f8fafc",
                      fontSize: "12px",
                      boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.3)",
                    }}
                    itemStyle={{ color: "#93c5fd", fontWeight: 600 }}
                  />
                  <Bar
                    dataKey="total"
                    fill="url(#categoryBarGradient)"
                    radius={[8, 8, 2, 2]}
                    maxBarSize={52}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Evolucao Mensal */}
        <div className="min-w-0 rounded-2xl border border-slate-200/90 bg-white/95 p-6 shadow-sm ring-1 ring-slate-950/[0.02] dark:border-slate-800/90 dark:bg-[#0b1222]/95 dark:ring-white/[0.03]">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold tracking-tight text-slate-900 dark:text-white">
                {t.metrics.chartMonthly}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {locale === "pt"
                  ? "Série histórica por competência de emissão"
                  : "Historical series by invoice issue month"}
              </p>
            </div>
            <TrendingUp className="h-4 w-4 text-teal-500/70" />
          </div>

          {monthlyData.length === 0 ? (
            <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
              {t.metrics.noChartData}
            </div>
          ) : (
            <div className="h-64 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={monthlyData}
                  margin={{ top: 10, right: 16, left: 0, bottom: 18 }}
                >
                  <defs>
                    <linearGradient
                      id="monthlyBarGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#14b8a6" stopOpacity={0.95} />
                      <stop
                        offset="100%"
                        stopColor="#0d9488"
                        stopOpacity={0.75}
                      />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="#94a3b8"
                    strokeOpacity={0.18}
                  />
                  <XAxis
                    dataKey="month"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    height={36}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={formatCompactCurrency}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    width={62}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
                    formatter={(value) => [
                      formatCurrency(Number(value ?? 0)),
                      t.metrics.totalSpend,
                    ]}
                    contentStyle={{
                      borderRadius: "0.75rem",
                      border: "1px solid rgba(148, 163, 184, 0.25)",
                      backgroundColor: "rgba(15, 23, 42, 0.94)",
                      color: "#f8fafc",
                      fontSize: "12px",
                      boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.3)",
                    }}
                    itemStyle={{ color: "#5eead4", fontWeight: 600 }}
                  />
                  <Bar
                    dataKey="total"
                    fill="url(#monthlyBarGradient)"
                    radius={[8, 8, 2, 2]}
                    maxBarSize={52}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}