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

export function UploadZone({ onUploadComplete }: UploadZoneProps) {
  const { t } = useTranslation();
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const processingRef = useRef(false);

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

    let cancelled = false;
    processingRef.current = true;

    const processNext = async () => {
      setQueue((prev) =>
        prev.map((item) =>
          item.id === nextItem.id ? { ...item, status: "uploading" } : item
        )
      );

      try {
        await uploadDocument(nextItem.file);
        if (cancelled) return;
        setQueue((prev) =>
          prev.map((item) =>
            item.id === nextItem.id
              ? {
                  ...item,
                  status: "success",
                  message: t.upload.statusSuccess,
                }
              : item
          )
        );
        onUploadComplete();
      } catch (err) {
        if (cancelled) return;
        let status: QueueStatus = "error";
        let message = t.upload.statusError;

        if (err instanceof ApiError) {
          if (err.status === 409) {
            status = "duplicate";
            message = t.upload.statusDuplicate;
          } else if (err.status === 429) {
            status = "ratelimit";
            message = t.upload.statusRateLimit;
          } else if (err.status === 403) {
            status = "forbidden";
            message = t.upload.statusForbidden;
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

    processNext();

    return () => {
      cancelled = true;
    };
  }, [queue, onUploadComplete, t]);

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

  const clearCompleted = () => {
    setQueue((prev) =>
      prev.filter(
        (item) => item.status === "pending" || item.status === "uploading"
      )
    );
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            {t.upload.title}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.upload.subtitle}
          </p>
        </div>

        <a
          href="/sample-invoice.pdf"
          download="sample-invoice.pdf"
          className="inline-flex items-center justify-center gap-2 self-start rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:self-auto"
        >
          <Download className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
          <span>{t.upload.downloadSample}</span>
        </a>
      </div>

      {/* Area Drag and Drop */}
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
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
          isDragging
            ? "border-blue-500 bg-blue-50/70 dark:border-blue-400 dark:bg-blue-950/30"
            : "border-slate-300 bg-slate-50/60 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/40 dark:hover:border-slate-600 dark:hover:bg-slate-800/70"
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
        <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-950/80 dark:text-blue-400">
          <FileUp className="h-5 w-5" />
        </div>
        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
          {t.upload.dropzoneTitle}
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          {t.upload.dropzoneHint}
        </p>
      </div>

      {/* Fila de arquivos */}
      {queue.length > 0 && (
        <div className="mt-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {t.upload.queueTitle} ({queue.length})
            </span>
            {hasFinishedItems && (
              <button
                type="button"
                onClick={clearCompleted}
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <Trash2 className="h-3 w-3" />
                <span>{t.upload.clearCompleted}</span>
              </button>
            )}
          </div>

          <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-slate-50/70 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/50">
            {queue.map((item) => (
              <li
                key={item.id}
                className="flex flex-col justify-between gap-1 px-3 py-2.5 text-xs sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-2">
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
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {item.file.name}
                  </span>
                </div>

                <span
                  className={`shrink-0 font-medium ${
                    item.status === "success"
                      ? "text-emerald-700 dark:text-emerald-400"
                      : item.status === "duplicate" ||
                        item.status === "ratelimit"
                      ? "text-amber-700 dark:text-amber-400"
                      : item.status === "forbidden" || item.status === "error"
                      ? "text-rose-700 dark:text-rose-400"
                      : "text-slate-500 dark:text-slate-400"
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