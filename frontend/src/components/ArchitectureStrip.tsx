"use client";

import React from "react";
import { ShieldLockIcon } from "@/components/BrandIcons";
import { useTranslation } from "@/i18n/LanguageContext";

export function ArchitectureStrip() {
  const { locale } = useTranslation();
  const tx = (pt: string, en: string) => (locale === "pt" ? pt : en);

  const items = [
    {
      title: tx("Idempot\u00eancia SHA-256", "SHA-256 Idempotency"),
      desc: tx(
        "Impress\u00e3o digital criptogr\u00e1fica do PDF (hash \u00fanico na sess\u00e3o); reenvios devolvem HTTP 409 para nunca duplicar totais.",
        "Cryptographic fingerprint (unique hash) of each PDF; duplicates return HTTP 409 so totals are never double-counted."
      ),
    },
    {
      title: tx("Isolamento por sess\u00e3o", "Session Isolation"),
      desc: tx(
        "Dados segregados pelo cabe\u00e7alho X-Session-ID, permitindo iniciar testes limpos em um clique sem apagar o banco.",
        "Records are scoped by X-Session-ID, so you can start a fresh demo anytime without wiping the database."
      ),
    },
    {
      title: tx("Contrato validado (JSON)", "Validated Schema (JSON)"),
      desc: tx(
        "A sa\u00edda da extra\u00e7\u00e3o passa por Pydantic antes de salvar, pronta para APIs/ERPs e dispon\u00edvel com exemplos (cURL, Python, JS e Excel) na aba JSON Estruturado.",
        "Extraction output is checked with Pydantic before saving, ready for APIs/ERPs and available with copyable guides (cURL, Python, JS & Excel) in the Structured JSON tab."
      ),
    },
    {
      title: tx("Download protegido", "Guarded Download"),
      desc: tx(
        "O PDF original fica em armazenamento privado e sai via blob autenticado em /api/documents/{id}/file (Valet Key).",
        "Original PDFs stay in private storage with session-scoped authenticated access via /api/documents/{id}/file (Valet Key)."
      ),
    },
  ];

  return (
    <footer
      id="arquitetura"
      className="relative z-10 mx-auto mt-8 w-full max-w-[1360px] scroll-mt-24 px-3 pb-10 sm:px-6 lg:px-8"
    >
      <div className="dp-footer-kraft rounded-[32px] p-6 sm:p-8">
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-[-0.02em]">
              {tx("Por tr\u00e1s da extra\u00e7\u00e3o", "Under the hood")}
            </h2>
            <p className="mt-1 text-xs opacity-85">
              {tx(
                "Garantias reais implementadas entre o frontend Next.js e a API FastAPI",
                "Built-in guarantees wired between the Next.js interface and FastAPI backend"
              )}
            </p>
          </div>
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-espresso px-3.5 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-espresso-accent">
            <ShieldLockIcon className="h-4 w-4" />
            FastAPI {"\u00b7"} PostgreSQL {"\u00b7"} Next.js
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 border-y border-dashed border-kraft-border py-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-kraft-border/75 bg-surface/90 p-4 dark:bg-surface-paper"
            >
              <h3 className="text-xs font-bold text-primary">{item.title}</h3>
              <p className="mt-1.5 text-[12px] leading-relaxed text-secondary">
                {item.desc}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.08em] opacity-90">
          <span>
            DocPulse AI {"\u00b7"} {tx("AUDITORIA FISCAL", "INVOICE AUDIT DESK")}
          </span>
          <span>
            {tx("Atalhos:", "Shortcuts:")}{" "}
            <kbd className="rounded-full bg-espresso px-2 py-0.5 text-espresso-accent">/</kbd>{" "}
            {tx("buscar", "search")} {"\u00b7"}{" "}
            <kbd className="rounded-full bg-espresso px-2 py-0.5 text-espresso-accent">ESC</kbd>{" "}
            {tx("fechar dossi\u00ea", "close invoice")}
          </span>
        </div>
      </div>
    </footer>
  );
}