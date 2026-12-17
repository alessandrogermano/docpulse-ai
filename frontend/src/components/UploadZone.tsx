"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FileUp,
  Loader2,
  Trash2,
} from "lucide-react";
import { ApiError, uploadDocument } from "@/services/api";
import { useTranslation } from "@/i18n/LanguageContext";

type QueueStatus =
  | "pending"
  | "uploading"
  | "success"
  | "duplicate"
  | "ratelimit"
  | "forbidden"
  | "error";

interface QueueItem {
  id: string;
  file: File;
  status: QueueStatus;
  message?: string;
}

interface UploadZoneProps {
  onUploadComplete: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function UploadZone({ onUploadComplete }: UploadZoneProps) {
  const { locale, t } = useTranslation();
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const processingRef = useRef(false);
  const isMountedRef = useRef(true);
  const onUploadCompleteRef = useRef(onUploadComplete);
  const tRef = useRef(t);

  useEffect(() => {
    onUploadCompleteRef.current = onUploadComplete;
  }, [onUploadComplete]);

  useEffect(() => {
    tRef.current = t;
  }, [t]);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const enqueueFiles = useCallback((fileList: FileList | File[]) => {
    const incoming = Array.from(fileList).filter(
      (f) =>
        f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf")
    );
    if (incoming.length === 0) return;

    const newItems: QueueItem[] = incoming.map((file) => ({
      id: `${file.name}-${file.size}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)}`,
      file,
      status: "pending",
    }));

    setQueue((prev) => [...prev, ...newItems]);
  }, []);

  useEffect(() => {
    if (processingRef.current) return;
    const nextItem = queue.find((item) => item.status === "pending");
    if (!nextItem) return;

    processingRef.current = true;

    const processNext = async () => {
      setQueue((prev) =>
        prev.map((item) =>
          item.id === nextItem.id ? { ...item, status: "uploading" } : item
        )
      );

      try {
        await uploadDocument(nextItem.file);
        if (!isMountedRef.current) return;
        setQueue((prev) =>
          prev.map((item) =>
            item.id === nextItem.id
              ? {
                  ...item,
                  status: "success",
                  message: tRef.current.upload.statusSuccess,
                }
              : item
          )
        );
        onUploadCompleteRef.current();
      } catch (err) {
        if (!isMountedRef.current) return;
        const dict = tRef.current.upload;
        let status: QueueStatus = "error";
        let message = dict.statusError;

        if (err instanceof ApiError) {
          if (err.status === 409) {
            status = "duplicate";
            message = dict.statusDuplicate;
          } else if (err.status === 429) {
            status = "ratelimit";
            message = dict.statusRateLimit;
          } else if (err.status === 403) {
            status = "forbidden";
            message = dict.statusForbidden;
          } else if (err.detail) {
            message = err.detail;
          }
        }

        setQueue((prev) =>
          prev.map((item) =>
            item.id === nextItem.id ? { ...item, status, message } : item
          )
        );
      } finally {
        processingRef.current = false;
      }
    };

    void processNext();
  }, [queue]);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      enqueueFiles(e.dataTransfer.files);
    }
  };

  const hasFinishedItems = queue.some(
    (item) => item.status !== "pending" && item.status !== "uploading"
  );
  const isProcessing = queue.some((item) => item.status === "uploading");

  const clearCompleted = () => {
    setQueue((prev) =>
      prev.filter(
        (item) => item.status === "pending" || item.status === "uploading"
      )
    );
  };

  const pipelineSteps = [
    t.upload.stepValidate,
    t.upload.stepExtract,
    t.upload.stepAnalyze,
    t.upload.stepSave,
  ];

  return (
    <section className="rounded-xl border border-subtle bg-surface p-5">
      <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-primary">
            {t.upload.title}
          </h2>
          <p className="mt-0.5 text-xs text-muted">{t.upload.subtitle}</p>
        </div>

        <a
          href="/sample-invoice.pdf"
          download="sample-invoice.pdf"
          className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-lg border border-subtle bg-canvas px-3 py-1.5 text-xs font-medium text-secondary transition hover:border-strong hover:text-primary sm:self-auto"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{t.upload.downloadSample}</span>
        </a>
      </div>

      {/* Dropzone compacto e direto */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex cursor-pointer flex-col items-start justify-between gap-3 rounded-lg border border-dashed px-4 py-4 transition sm:flex-row sm:items-center sm:px-5 ${
          isDragging
            ? "border-accent bg-accent-soft"
            : "border-strong bg-canvas hover:border-accent/60 hover:bg-surface-muted/70"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              enqueueFiles(e.target.files);
              e.target.value = "";
            }
          }}
        />

        <div className="flex min-w-0 items-center gap-3.5">
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border transition ${
              isDragging
                ? "border-accent-border bg-surface text-accent"
                : "border-subtle bg-surface text-secondary"
            }`}
          >
            <FileUp className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-primary">
              {t.upload.dropzoneTitle}
            </p>
            <p className="mt-0.5 text-xs text-muted">{t.upload.compactHint}</p>
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center rounded-lg bg-accent px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-accent-hover dark:text-[#0e0f11]">
          {locale === "pt" ? "Selecionar PDF" : "Select PDF"}
        </span>
      </div>

      {/* Stepper visivel apenas enquanto um envio real esta acontecendo */}
      {isProcessing && (
        <div className="mt-4 rounded-lg border border-accent-border bg-accent-soft px-4 py-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-medium text-accent">
            <span>
              {locale === "pt"
                ? "Processando documento na API"
                : "Processing document in API"}
            </span>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-secondary">
              {pipelineSteps.map((step, index) => (
                <React.Fragment key={step}>
                  <span>{step}</span>
                  {index < pipelineSteps.length - 1 && (
                    <span aria-hidden="true" className="text-muted">
                      /
                    </span>
                  )}
                </React.Fragment>
              ))}
            </div>
          </div>
          <div className="h-1 w-full overflow-hidden rounded-full bg-surface">
            <div className="animate-signal-bar h-full w-1/3 rounded-full bg-accent" />
          </div>
        </div>
      )}

      {/* Fila de uploads */}
      {queue.length > 0 && (
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
              {t.upload.queueTitle} ({queue.length})
            </span>
            {hasFinishedItems && (
              <button
                type="button"
                onClick={clearCompleted}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted transition hover:bg-surface-muted hover:text-primary"
              >
                <Trash2 className="h-3 w-3" />
                <span>{t.upload.clearCompleted}</span>
              </button>
            )}
          </div>

          <ul className="divide-y divide-subtle overflow-hidden rounded-lg border border-subtle bg-canvas">
            {queue.map((item) => (
              <li
                key={item.id}
                className="flex flex-col justify-between gap-1.5 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {item.status === "pending" && (
                    <Clock className="h-3.5 w-3.5 shrink-0 text-muted" />
                  )}
                  {item.status === "uploading" && (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-accent" />
                  )}
                  {item.status === "success" && (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                  )}
                  {(item.status === "duplicate" ||
                    item.status === "ratelimit") && (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-secondary" />
                  )}
                  {(item.status === "forbidden" || item.status === "error") && (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0 text-danger" />
                  )}
                  <span className="truncate font-medium text-primary">
                    {item.file.name}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-muted tabular-nums">
                    {formatFileSize(item.file.size)}
                  </span>
                </div>

                <span
                  className={`shrink-0 self-start rounded-md px-2 py-0.5 text-[11px] font-medium sm:self-auto ${
                    item.status === "success"
                      ? "bg-accent-soft text-accent"
                      : item.status === "forbidden" || item.status === "error"
                      ? "bg-danger-soft text-danger"
                      : "bg-surface-muted text-secondary"
                  }`}
                >
                  {item.status === "pending"
                    ? t.upload.statusPending
                    : item.status === "uploading"
                    ? t.upload.statusUploading
                    : item.message}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}