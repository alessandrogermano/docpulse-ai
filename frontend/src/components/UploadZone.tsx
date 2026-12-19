"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { ApiError, uploadDocument } from "@/services/api";
import { useTranslation } from "@/i18n/LanguageContext";

interface UploadZoneProps {
  onUploadComplete: () => void;
}

type QueueStatus =
  | "uploading"
  | "success"
  | "duplicate"
  | "rate_limit"
  | "forbidden"
  | "error";

interface QueueItem {
  id: string;
  filename: string;
  sizeLabel: string;
  status: QueueStatus;
  step: number;
  message: string;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isPdfFile(file: File): boolean {
  return (
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  );
}

export function UploadZone({ onUploadComplete }: UploadZoneProps) {
  const { locale } = useTranslation();
  const tx = useCallback(
    (pt: string, en: string) => (locale === "pt" ? pt : en),
    [locale]
  );

  const inputRef = useRef(null as HTMLInputElement | null);
  const timersRef = useRef({} as { [id: string]: number[] });
  const [dragging, setDragging] = useState(false);
  const [queue, setQueue] = useState([] as QueueItem[]);

  const clearItemTimers = (id: string) => {
    const ids = timersRef.current[id];
    if (ids) {
      ids.forEach((timerId) => window.clearTimeout(timerId));
      delete timersRef.current[id];
    }
  };

  useEffect(() => {
    const timersMap = timersRef.current;
    return () => {
      Object.values(timersMap).forEach((ids) =>
        ids.forEach((t) => window.clearTimeout(t))
      );
      Object.keys(timersMap).forEach((k) => {
        delete timersMap[k];
      });
    };
  }, []);

  const steps = [
    tx("Validar", "Validate"),
    tx("Ler PDF", "Read PDF"),
    tx("Extrair IA", "AI Extract"),
    tx("Salvar", "Save"),
  ];

  const updateItem = useCallback((id: string, patch: Partial<QueueItem>) => {
    setQueue((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  }, []);

  const processFile = useCallback(
    async (file: File) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

      if (!isPdfFile(file)) {
        setQueue((prev) => [
          {
            id,
            filename: file.name,
            sizeLabel: formatBytes(file.size),
            status: "error",
            step: 0,
            message: tx(
              "Apenas arquivos PDF s\u00e3o aceitos.",
              "Only PDF files are accepted."
            ),
          },
          ...prev,
        ]);
        return;
      }

      setQueue((prev) => [
        {
          id,
          filename: file.name,
          sizeLabel: formatBytes(file.size),
          status: "uploading",
          step: 0,
          message: tx("Analisando documento...", "Analyzing document..."),
        },
        ...prev,
      ]);

      const t1 = window.setTimeout(() => updateItem(id, { step: 1 }), 450);
      const t2 = window.setTimeout(() => updateItem(id, { step: 2 }), 1350);
      timersRef.current[id] = [t1, t2];

      try {
        await uploadDocument(file);
        clearItemTimers(id);
        updateItem(id, {
          status: "success",
          step: 3,
          message: tx(
            "Nota extra\u00edda e auditada.",
            "Invoice extracted and recorded."
          ),
        });
        onUploadComplete();
      } catch (err) {
        clearItemTimers(id);
        if (err instanceof ApiError) {
          if (err.status === 409) {
            updateItem(id, {
              status: "duplicate",
              message: tx(
                "Documento j\u00e1 enviado nesta sess\u00e3o (409).",
                "Duplicate document in this session (409)."
              ),
            });
          } else if (err.status === 429) {
            updateItem(id, {
              status: "rate_limit",
              message: tx(
                "Limite tempor\u00e1rio atingido (429).",
                "Temporary rate limit reached (429)."
              ),
            });
          } else if (err.status === 403 || err.status === 401) {
            updateItem(id, {
              status: "forbidden",
              message:
                err.detail ||
                tx(
                  "Chave Demo inv\u00e1lida ou ausente.",
                  "Missing or invalid Demo Key."
                ),
            });
          } else {
            updateItem(id, {
              status: "error",
              message:
                err.detail ||
                tx("Falha ao processar PDF.", "Failed to process PDF."),
            });
          }
        } else {
          updateItem(id, {
            status: "error",
            message: tx(
              "Erro de conex\u00e3o com a API.",
              "Could not reach API."
            ),
          });
        }
      }
    },
    [onUploadComplete, tx, updateItem]
  );

  const handleFiles = useCallback(
    (fileList: FileList | null) => {
      if (!fileList || fileList.length === 0) return;
      Array.from(fileList).forEach((file) => {
        void processFile(file);
      });
      if (inputRef.current) inputRef.current.value = "";
    },
    [processFile]
  );

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  const dismissItem = (id: string) => {
    clearItemTimers(id);
    setQueue((prev) => prev.filter((item) => item.id !== id));
  };

  const clearCompleted = () => {
    setQueue((prev) => prev.filter((item) => item.status === "uploading"));
  };

  const isBusy = queue.some((item) => item.status === "uploading");
  const hasFinished = queue.some((item) => item.status !== "uploading");

  return (
    <section
      className={`dp-panel dp-brackets ${
        dragging || isBusy ? "dp-brackets-active" : ""
      }`}
    >
      <div className="dp-corner-b p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <span className="dp-index">
            01 / {tx("Entrada", "Intake")}
          </span>
          <span className="font-mono text-[10px] text-muted">
            PDF {"\u00b7"} SHA-256
          </span>
        </div>

        {/* Bandeja de escaneamento compacta */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setDragging(false);
            }
          }}
          onDrop={handleDrop}
          className={`rounded-[2px] border border-dashed px-3.5 py-3 transition-colors ${
            dragging
              ? "border-accent bg-accent-soft"
              : "border-strong/70 bg-surface-paper"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="application/pdf,.pdf"
            multiple
            className="hidden"
            onChange={(e) => handleFiles(e.target.files)}
          />

          <div className="flex items-start gap-2.5">
            <div
              className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-[2px] border transition-colors ${
                dragging
                  ? "border-accent-border bg-accent-soft text-accent"
                  : "border-subtle bg-surface-muted text-secondary"
              }`}
            >
              <Upload className="h-3.5 w-3.5" strokeWidth={1.85} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-primary">
                {dragging
                  ? tx("Solte o PDF para ler", "Drop PDF to scan")
                  : tx("Arraste notas fiscais em PDF", "Drop invoice PDFs here")}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-muted">
                {tx(
                  "Extra\u00e7\u00e3o validada de emissor, CNPJ, itens e totais.",
                  "Validated extraction of issuer, tax ID, items, and totals."
                )}
              </p>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex h-7 flex-1 items-center justify-center gap-1.5 rounded-[2px] bg-accent px-3 text-[11px] font-semibold text-[#eceae3] transition-colors hover:bg-accent-hover dark:text-[#051a12]"
            >
              <Upload className="h-3 w-3" strokeWidth={2.1} />
              <span>{tx("Selecionar PDF", "Select PDF")}</span>
            </button>

            <a
              href="/sample-invoice.pdf"
              download="sample-invoice.pdf"
              className="inline-flex h-7 items-center justify-center gap-1 rounded-[2px] border border-subtle bg-surface px-2.5 text-[11px] font-medium text-secondary transition-colors hover:border-strong hover:text-primary"
            >
              <Download className="h-3 w-3" strokeWidth={1.85} />
              <span>{tx("Exemplo", "Sample")}</span>
            </a>
          </div>
        </div>

        {/* Fila de leitura */}
        {queue.length > 0 && (
          <div className="mt-3 border border-subtle bg-surface-paper">
            <div className="flex items-center justify-between border-b border-subtle bg-surface-muted/60 px-2.5 py-1.5">
              <span className="font-mono text-[10px] uppercase tracking-[0.06em] text-secondary tabular-nums">
                {tx("Fila", "Queue")} ({queue.length})
              </span>
              {hasFinished && (
                <button
                  type="button"
                  onClick={clearCompleted}
                  className="font-mono text-[10px] text-muted hover:text-primary"
                >
                  {tx("limpar", "clear")}
                </button>
              )}
            </div>

            <ul className="divide-y divide-subtle">
              {queue.map((item) => {
                const isUploading = item.status === "uploading";
                const isSuccess = item.status === "success";
                const isWarn =
                  item.status === "duplicate" || item.status === "rate_limit";

                return (
                  <li key={item.id} className="px-2.5 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {isUploading ? (
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-accent" />
                        ) : isSuccess ? (
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent" />
                        ) : isWarn ? (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-warning" />
                        ) : (
                          <FileText className="h-3.5 w-3.5 shrink-0 text-danger" />
                        )}
                        <div className="min-w-0">
                          <p className="truncate font-mono text-[11px] font-medium text-primary">
                            {item.filename}
                          </p>
                          <p
                            className={`truncate text-[10px] ${
                              isSuccess
                                ? "text-accent"
                                : isWarn
                                  ? "text-warning"
                                  : isUploading
                                    ? "text-muted"
                                    : "text-danger"
                            }`}
                          >
                            {item.message}
                          </p>
                        </div>
                      </div>

                      {!isUploading && (
                        <button
                          type="button"
                          onClick={() => dismissItem(item.id)}
                          aria-label={tx("Fechar", "Dismiss")}
                          className="rounded-[2px] p-0.5 text-muted hover:bg-surface-muted hover:text-primary"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      )}
                    </div>

                    {isUploading && (
                      <div className="mt-2 space-y-1.5">
                        <div className="relative h-1 w-full overflow-hidden bg-surface-muted">
                          <div className="animate-signal-bar h-full w-1/3 bg-accent" />
                        </div>
                        <div className="grid grid-cols-4 gap-1 font-mono text-[9px] uppercase">
                          {steps.map((label, idx) => (
                            <span
                              key={label}
                              className={`truncate ${
                                idx === item.step
                                  ? "font-semibold text-accent"
                                  : idx < item.step
                                    ? "text-secondary"
                                    : "text-muted/65"
                              }`}
                            >
                              {idx + 1}.{label}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}