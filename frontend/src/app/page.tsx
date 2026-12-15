"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { UploadZone } from "@/components/UploadZone";
import { MetricsAndChart } from "@/components/MetricsAndChart";
import { DocumentsTable } from "@/components/DocumentsTable";
import { DocumentDetailDrawer } from "@/components/DocumentDetailDrawer";
import {
  deleteDocument,
  getMetrics,
  getSessionId,
  listDocuments,
  resetSession,
} from "@/services/api";
import type { DocumentRecord, MetricsResponse } from "@/types/document";

export default function HomePage() {
  const [sessionId, setSessionId] = useState<string>("");
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);

  const [loadingDocs, setLoadingDocs] = useState<boolean>(true);
  const [loadingMetrics, setLoadingMetrics] = useState<boolean>(true);

  const [search, setSearch] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");

  const [selectedDocument, setSelectedDocument] =
    useState<DocumentRecord | null>(null);

  useEffect(() => {
    setSessionId(getSessionId());
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  const fetchMetrics = useCallback(async () => {
    setLoadingMetrics(true);
    try {
      const data = await getMetrics();
      setMetrics(data);
    } catch {
      setMetrics(null);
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
        limit: 100,
      });
      setDocuments(res.items);
    } catch {
      setDocuments([]);
    } finally {
      setLoadingDocs(false);
    }
  }, [debouncedSearch, startDate, endDate]);

  const refreshAll = useCallback(() => {
    void fetchMetrics();
    void fetchDocuments();
  }, [fetchMetrics, fetchDocuments]);

  useEffect(() => {
    if (!sessionId) return;
    void fetchMetrics();
  }, [sessionId, fetchMetrics]);

  useEffect(() => {
    if (!sessionId) return;
    void fetchDocuments();
  }, [sessionId, fetchDocuments]);

  const handleResetSession = () => {
    const freshId = resetSession();
    setSessionId(freshId);
    setSelectedDocument(null);
    setSearch("");
    setDebouncedSearch("");
    setStartDate("");
    setEndDate("");
  };

  const handleDeleteDocument = async (id: string) => {
    await deleteDocument(id);
    if (selectedDocument?.id === id) {
      setSelectedDocument(null);
    }
    refreshAll();
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        sessionId={sessionId}
        onResetSession={handleResetSession}
        onDemoKeyChange={refreshAll}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-7 sm:px-6 lg:px-8">
        <UploadZone
          key={sessionId || "initial"}
          onUploadComplete={refreshAll}
        />

        <MetricsAndChart metrics={metrics} loading={loadingMetrics} />

        <DocumentsTable
          documents={documents}
          loading={loadingDocs}
          search={search}
          onSearchChange={setSearch}
          startDate={startDate}
          onStartDateChange={setStartDate}
          endDate={endDate}
          onEndDateChange={setEndDate}
          onSelectDocument={setSelectedDocument}
          onDeleteDocument={handleDeleteDocument}
        />
      </main>

      <DocumentDetailDrawer
        documentId={selectedDocument?.id ?? null}
        initialDocument={selectedDocument}
        onClose={() => setSelectedDocument(null)}
      />
    </div>
  );
}