"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { HeroDesk } from "@/components/HeroDesk";
import { InsightsStage } from "@/components/InsightsStage";
import { DocumentsTable } from "@/components/DocumentsTable";
import { ArchitectureStrip } from "@/components/ArchitectureStrip";
import { DocumentDetailDrawer } from "@/components/DocumentDetailDrawer";
import {
  deleteDocument,
  getMetrics,
  getSessionId,
  listDocuments,
  resetSession,
} from "@/services/api";
import type {
  DocumentRecord,
  DocumentStatus,
  MetricsResponse,
} from "@/types/document";

export default function HomePage() {
  const [sessionId, setSessionId] = useState("");
  const [allDocuments, setAllDocuments] = useState([] as DocumentRecord[]);
  const [documents, setDocuments] = useState([] as DocumentRecord[]);
  const [metrics, setMetrics] = useState(null as MetricsResponse | null);

  const [loadingDocs, setLoadingDocs] = useState(true);
  const [loadingMetrics, setLoadingMetrics] = useState(true);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [statusFilter, setStatusFilter] = useState("" as DocumentStatus | "");
  const [highlightArchive, setHighlightArchive] = useState(false);

  const [selectedDocument, setSelectedDocument] = useState(
    null as DocumentRecord | null
  );

  useEffect(() => {
    setSessionId(getSessionId());
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 260);
    return () => window.clearTimeout(timer);
  }, [search]);

  const fetchMetricsAndSummary = useCallback(async () => {
    setLoadingMetrics(true);
    try {
      const [m, fullList] = await Promise.all([
        getMetrics(),
        listDocuments({ limit: 100 }),
      ]);
      setMetrics(m);
      setAllDocuments(fullList.items);
    } catch {
      setMetrics(null);
      setAllDocuments([]);
    } finally {
      setLoadingMetrics(false);
    }
  }, []);

  const fetchDocuments = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const res = await listDocuments({
        search: debouncedSearch || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        category: selectedCategory || undefined,
        status: statusFilter ? statusFilter : undefined,
        limit: 100,
      });
      setDocuments(res.items);
    } catch {
      setDocuments([]);
    } finally {
      setLoadingDocs(false);
    }
  }, [debouncedSearch, startDate, endDate, selectedCategory, statusFilter]);

  const refreshAll = useCallback(() => {
    void fetchMetricsAndSummary();
    void fetchDocuments();
  }, [fetchMetricsAndSummary, fetchDocuments]);

  useEffect(() => {
    if (!sessionId) return;
    void fetchMetricsAndSummary();
  }, [sessionId, fetchMetricsAndSummary]);

  useEffect(() => {
    if (!sessionId) return;
    void fetchDocuments();
  }, [sessionId, fetchDocuments]);

  const handleClearAndScrollArchive = useCallback(() => {
    setSearch("");
    setDebouncedSearch("");
    setStartDate("");
    setEndDate("");
    setSelectedCategory("");
    setStatusFilter("");
    document.getElementById("arquivo")?.scrollIntoView({ behavior: "smooth", block: "start" });
    setHighlightArchive(true);
    window.setTimeout(() => setHighlightArchive(false), 1500);
  }, []);

  const handleResetSession = () => {
    const freshId = resetSession();
    setSessionId(freshId);
    setSelectedDocument(null);
    setSearch("");
    setDebouncedSearch("");
    setStartDate("");
    setEndDate("");
    setSelectedCategory("");
    setStatusFilter("");
  };

  const handleDeleteDocument = async (id: string) => {
    await deleteDocument(id);
    if (selectedDocument?.id === id) {
      setSelectedDocument(null);
    }
    refreshAll();
  };

  const totalCount = metrics?.total_documents ?? allDocuments.length;
  const processedCount =
    metrics?.processed_documents ??
    allDocuments.filter((d) => d.status === "processed").length;
  const failedCount =
    metrics?.failed_documents ??
    allDocuments.filter((d) => d.status === "failed").length;

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        sessionId={sessionId}
        onResetSession={handleResetSession}
        onDemoKeyChange={refreshAll}
      />

      <main className="flex-1">
        <HeroDesk
          documents={allDocuments}
          sessionId={sessionId}
          onUploadComplete={refreshAll}
          onOpenDocument={setSelectedDocument}
        />

        <InsightsStage
          metrics={metrics}
          allDocuments={allDocuments}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          onFilterVendor={(vendor) => setSearch(vendor)}
          onClearFilters={handleClearAndScrollArchive}
          onOpenDocument={setSelectedDocument}
          loading={loadingMetrics}
        />

        <DocumentsTable
          documents={documents}
          totalCount={totalCount}
          processedCount={processedCount}
          failedCount={failedCount}
          loading={loadingDocs}
          search={search}
          onSearchChange={setSearch}
          startDate={startDate}
          onStartDateChange={setStartDate}
          endDate={endDate}
          onEndDateChange={setEndDate}
          selectedCategory={selectedCategory}
          onCategoryChange={setSelectedCategory}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          highlightArchive={highlightArchive}
          onSelectDocument={setSelectedDocument}
          onDeleteDocument={handleDeleteDocument}
        />
      </main>

      <ArchitectureStrip />

      <DocumentDetailDrawer
        documentId={selectedDocument?.id ?? null}
        initialDocument={selectedDocument}
        onClose={() => setSelectedDocument(null)}
      />
    </div>
  );
}