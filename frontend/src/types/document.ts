export type DocumentStatus = "processed" | "failed";

export type DocumentCategory =
  | "Infraestrutura Cloud"
  | "Software e Licenças"
  | "Serviços e Consultoria"
  | "Hardware e Equipamentos"
  | "Telecom e Internet"
  | "Logística e Transporte"
  | "Impostos e Taxas"
  | "Outros";

export interface InvoiceItem {
  description: string;
  quantity: number;
  unit_price: number;
  total_price: number;
}

export interface DocumentRecord {
  id: string;
  session_id: string;
  file_hash: string | null;
  filename: string;
  storage_key: string;
  issuer_name: string | null;
  issuer_tax_id: string | null;
  invoice_number: string | null;
  issue_date: string | null;
  category: string | null;
  currency: string;
  total_amount: string | number | null;
  extracted_items: InvoiceItem[];
  status: DocumentStatus | string;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentListResponse {
  total: number;
  skip: number;
  limit: number;
  items: DocumentRecord[];
}

export interface CategoryMetric {
  category: string;
  document_count: number;
  total_amount: string | number;
}

export interface MonthlyMetric {
  month: string;
  document_count: number;
  total_amount: string | number;
}

export interface MetricsResponse {
  total_documents: number;
  processed_documents: number;
  failed_documents: number;
  total_spend: string | number;
  by_category: CategoryMetric[];
  monthly_evolution: MonthlyMetric[];
}

export interface HealthResponse {
  status: string;
  database: string;
  environment: string;
  demo_key_required?: boolean;
  daily_upload_limit?: number;
}

export interface DocumentFilters {
  status?: DocumentStatus | "";
  category?: string;
  issuer?: string;
  search?: string;
  start_date?: string;
  end_date?: string;
  skip?: number;
  limit?: number;
}