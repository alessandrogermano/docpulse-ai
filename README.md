# DocPulse AI

API e pipeline de processamento para extração estruturada de notas fiscais e faturas em PDF, com persistência relacional em PostgreSQL e consolidação de métricas financeiras.

## Objetivo

Automatizar a leitura de documentos fiscais em PDF, converter o conteúdo não estruturado em JSON tipado via Google Gemini (Structured Outputs), validar os dados com Pydantic e disponibilizar consultas e agregações analíticas via API REST.

## Stack Técnica

- **Back-end:** Python 3.12, FastAPI, Pydantic v2, pydantic-settings
- **IA:** SDK `google-genai` (`gemini-2.5-flash` com `response_schema`)
- **Leitura de PDF:** `pdfplumber` com fallback em `pypdf`
- **Banco de Dados:** PostgreSQL, SQLAlchemy 2.0 (`psycopg` v3), Alembic
- **Armazenamento:** Sistema de arquivos local ou bucket S3-compatível via `boto3` (Cloudflare R2, AWS S3, Supabase Storage)
- **Front-end (Fase 2):** Next.js (App Router), TypeScript, Tailwind CSS, Recharts

## Arquitetura Resumida

```mermaid
flowchart LR
    C["Cliente / Swagger / Next.js"] -->|POST PDF| API["FastAPI"]
    API -->|Valida tamanho e PDF| PDF["PDF Parser"]
    API -->|Salva arquivo| ST["Storage (Local / S3)"]
    PDF -->|Texto extraído| AI["Gemini API (JSON Schema)"]
    AI -->|Dados validados| DB[("PostgreSQL (JSONB + Colunas)")]
    API -->|Listagem e métricas| C
```

1. O upload é lido em blocos de 64 KB para limitar uso de memória e rejeitar arquivos acima de `MAX_UPLOAD_SIZE_MB`.
2. O arquivo é validado quanto à assinatura `%PDF-` e o texto é extraído antes do envio ao storage e à IA.
3. Em caso de falha na extração da IA ou no `commit` do banco, o arquivo recém-gravado é removido do storage para evitar órfãos.

## Endpoints (Fase 1)

| Método | Rota | Descrição |
| :--- | :--- | :--- |
| `GET` | `/health` | Verifica disponibilidade da API e conexão com o PostgreSQL |
| `POST` | `/api/documents/upload` | Recebe PDF, extrai dados via Gemini, valida e salva no banco |
| `GET` | `/api/documents` | Lista documentos com filtros (`status`, `category`, `issuer`, `search`, `start_date`, `end_date`) |
| `GET` | `/api/documents/{document_id}` | Retorna os detalhes de um documento pelo UUID |
| `GET` | `/api/metrics` | Retorna totais gerais, soma por categoria e evolução mensal (`YYYY-MM`) |

### Exemplo de resposta: `POST /api/documents/upload` (`201 Created`)

```json
{
  "id": "8f3c2d1a-4b7e-4c9a-9f12-3e4a5b6c7d8e",
  "filename": "nf_01_cloud_hosting.pdf",
  "storage_key": "invoices/4b9d7e1a2c3f4a5b6c7d8e9f0a1b2c3d_nf_01_cloud_hosting.pdf",
  "issuer_name": "Nimbus Cloud Brasil Servicos Ltda.",
  "issuer_tax_id": "12.345.678/0001-90",
  "invoice_number": "NF-2026-00142",
  "issue_date": "2026-10-15",
  "category": "Infraestrutura Cloud",
  "currency": "BRL",
  "total_amount": "2260.00",
  "extracted_items": [
    {
      "description": "Cluster Kubernetes Gerenciado (3 nos vCPU-4)",
      "quantity": 1.0,
      "unit_price": 1450.0,
      "total_price": 1450.0
    },
    {
      "description": "Banco PostgreSQL Gerenciado + Backups Automaticos",
      "quantity": 1.0,
      "unit_price": 620.5,
      "total_price": 620.5
    },
    {
      "description": "Armazenamento S3 Object Storage (500 GB) + Egress",
      "quantity": 1.0,
      "unit_price": 189.5,
      "total_price": 189.5
    }
  ],
  "status": "processed",
  "error_message": null,
  "created_at": "2026-12-11T22:45:10.123456Z",
  "updated_at": "2026-12-11T22:45:10.123456Z"
}
```

## Configuração e Execução Local

### 1. Variáveis de ambiente

Copie o arquivo modelo na raiz de `docpulse-ai/` e preencha `DATABASE_URL` e `GEMINI_API_KEY`:

```powershell
cd c:\VSCode\docpulse-ai
Copy-Item .env.example .env
```

### 2. Ambiente virtual e dependências

```powershell
cd c:\VSCode\docpulse-ai\backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install --upgrade pip
pip install -r requirements.txt
```

### 3. Migrações do banco de dados

Com o PostgreSQL acessível (local ou Neon/Supabase), execute:

```powershell
alembic upgrade head
```

### 4. Geração dos PDFs de exemplo

```powershell
python ..\sample_docs\generate_samples.py
```

### 5. Execução da API

```powershell
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

Documentação interativa disponível em `http://127.0.0.1:8000/docs`.
