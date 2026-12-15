"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FileUp,
  Loader2,
  Sparkles,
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
  onProcessingChange?: (isProcessing: boolean) => void;
}

export function UploadZone({
  onUploadComplete,
  onProcessingChange,
}: UploadZoneProps) {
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

  const isProcessing = queue.some(
    (item) => item.status === "pending" || item.status === "uploading"
  );

  useEffect(() => {
    onProcessingChange?.(isProcessing);
  }, [isProcessing, onProcessingChange]);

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
        onUploadCompleteRef.current();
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

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const hasFinishedItems = queue.some(
    (item) => item.status !== "pending" && item.status !== "uploading"
  );

  const clearCompleted = () => {
    setQueue((prev) =>
      prev.filter(
        (item) => item.status === "pending" || item.status === "uploading"
      )
    );
  };

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white/95 p-6 shadow-sm ring-1 ring-slate-950/[0.02] dark:border-slate-800/90 dark:bg-[#0b1222]/95 dark:ring-white/[0.03]">
      <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              {t.upload.title}
            </h2>
            <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-950/80 dark:text-blue-300">
              <Sparkles className="h-3 w-3" />
              <span>Gemini AI</span>
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {t.upload.subtitle}
          </p>
        </div>

        <a
          href="/sample-invoice.pdf"
          download="sample-invoice.pdf"
          className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-slate-50/90 px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-blue-300 hover:bg-blue-50/60 hover:text-blue-700 dark:border-slate-700/80 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:border-blue-500/40 dark:hover:bg-blue-950/40 dark:hover:text-blue-300 sm:self-auto"
        >
          <Download className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          <span>{t.upload.downloadSample}</span>
        </a>
      </div>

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
        className={`group relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border-2 border-dashed px-4 py-9 text-center transition-all duration-200 ${
          isDragging
            ? "scale-[1.005] border-blue-500 bg-blue-50/80 dark:border-blue-400 dark:bg-blue-950/30"
            : "border-slate-300/90 bg-gradient-to-b from-slate-50/80 to-slate-100/40 hover:border-blue-400/80 hover:from-blue-50/30 hover:to-slate-50/80 dark:border-slate-700/80 dark:from-slate-900/60 dark:to-slate-900/30 dark:hover:border-blue-500/50 dark:hover:from-blue-950/20 dark:hover:to-slate-900/60"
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
        <div className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-500/15 to-indigo-500/15 text-blue-600 ring-1 ring-blue-500/20 transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:scale-105 dark:from-blue-500/20 dark:to-indigo-500/20 dark:text-blue-400 dark:ring-blue-400/25">
          <FileUp className="h-5 w-5" />
        </div>
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t.upload.dropzoneTitle}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {t.upload.dropzoneHint}
        </p>
        <div className="mt-3 flex items-center gap-2 text-[11px] font-medium text-slate-400 dark:text-slate-500">
          <span className="rounded-md bg-white px-2 py-0.5 ring-1 ring-slate-200/80 dark:bg-slate-800/80 dark:ring-slate-700/80">
            PDF
          </span>
          <span>•</span>
          <span>
            {locale === "pt"
              ? "Extração automática de itens e impostos (3–6s por arquivo)"
              : "Automated line-item & tax extraction (3–6s per file)"}
          </span>
        </div>
      </div>

      {queue.length > 0 && (
        <div className="mt-5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t.upload.queueTitle} ({queue.length})
            </span>
            {hasFinishedItems && (
              <button
                type="button"
                onClick={clearCompleted}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <Trash2 className="h-3 w-3" />
                <span>{t.upload.clearCompleted}</span>
              </button>
            )}
          </div>

          {isProcessing && (
            <div className="overflow-hidden rounded-xl border border-blue-200/80 bg-blue-50/70 px-3.5 py-2.5 dark:border-blue-500/30 dark:bg-blue-950/35">
              <div className="flex items-center justify-between text-xs font-medium text-blue-800 dark:text-blue-200">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 dark:text-blue-400" />
                  <span>
                    {locale === "pt"
                      ? "Analisando estrutura do PDF com Gemini AI..."
                      : "Analyzing PDF structure with Gemini AI..."}
                  </span>
                </span>
                <span className="font-mono text-[11px] text-blue-600 dark:text-blue-300">
                  ~3–6s
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-blue-200/70 dark:bg-blue-900/70">
                <div className="h-full w-2/3 animate-pulse rounded-full bg-gradient-to-r from-blue-600 via-indigo-500 to-blue-400" />
              </div>
            </div>
          )}

          <ul className="divide-y divide-slate-200/80 overflow-hidden rounded-xl border border-slate-200/90 bg-slate-50/70 dark:divide-slate-800/80 dark:border-slate-800 dark:bg-slate-950/60">
            {queue.map((item) => (
              <li
                key={item.id}
                className="flex flex-col justify-between gap-1.5 px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  {item.status === "pending" && (
                    <Clock className="h-4 w-4 shrink-0 text-slate-400" />
                  )}
                  {item.status === "uploading" && (
                    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-blue-600 dark:text-blue-400" />
                  )}
                  {item.status === "success" && (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  )}
                  {(item.status === "duplicate" ||
                    item.status === "ratelimit") && (
                    <AlertCircle className="h-4 w-4 shrink-0 text-amber-500" />
                  )}
                  {(item.status === "forbidden" || item.status === "error") && (
                    <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  )}
                  <span className="truncate font-semibold text-slate-800 dark:text-slate-200">
                    {item.file.name}
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-slate-400 dark:text-slate-500">
                    {formatFileSize(item.file.size)}
                  </span>
                </div>

                <span
                  className={`inline-flex shrink-0 items-center self-start rounded-full px-2.5 py-0.5 text-[11px] font-semibold sm:self-auto ${
                    item.status === "success"
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                      : item.status === "duplicate" ||
                        item.status === "ratelimit"
                      ? "bg-amber-50 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300"
                      : item.status === "forbidden" || item.status === "error"
                      ? "bg-rose-50 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300"
                      : item.status === "uploading"
                      ? "bg-blue-50 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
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