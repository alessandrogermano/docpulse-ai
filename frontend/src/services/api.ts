import type {
  DocumentFilters,
  DocumentListResponse,
  DocumentRecord,
  HealthResponse,
  MetricsResponse,
} from "@/types/document";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

const SESSION_STORAGE_KEY = "docpulse_session_id";
const DEMO_KEY_STORAGE_KEY = "docpulse_demo_key";
const SESSION_ID_REGEX = /^[a-zA-Z0-9-]{8,64}$/;

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.detail = detail;
  }
}

function generateSessionUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    const val = char === "x" ? rand : (rand & 0x3) | 0x8;
    return val.toString(16);
  });
}

export function getSessionId(): string {
  if (typeof window === "undefined") {
    return "default-session";
  }
  const existing = window.localStorage.getItem(SESSION_STORAGE_KEY);
  if (existing && SESSION_ID_REGEX.test(existing)) {
    return existing;
  }
  const fresh = generateSessionUUID();
  window.localStorage.setItem(SESSION_STORAGE_KEY, fresh);
  return fresh;
}

export function resetSession(): string {
  const fresh = generateSessionUUID();
  if (typeof window !== "undefined") {
    window.localStorage.setItem(SESSION_STORAGE_KEY, fresh);
  }
  return fresh;
}

export function getDemoKey(): string {
  if (typeof window === "undefined") {
    return "";
  }
  return window.localStorage.getItem(DEMO_KEY_STORAGE_KEY) || "";
}

export function setDemoKey(key: string): void {
  if (typeof window === "undefined") {
    return;
  }
  const trimmed = key.trim();
  if (trimmed) {
    window.localStorage.setItem(DEMO_KEY_STORAGE_KEY, trimmed);
  } else {
    window.localStorage.removeItem(DEMO_KEY_STORAGE_KEY);
  }
}

function buildHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = {
    "X-Session-ID": getSessionId(),
    ...extra,
  };
  const demoKey = getDemoKey();
  if (demoKey) {
    headers["X-Demo-Key"] = demoKey;
  }
  return headers;
}

async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const data = await response.json();
      if (typeof data?.detail === "string") {
        detail = data.detail;
      }
    } catch {
      // Mantem mensagem padrao se nao houver JSON
    }
    throw new ApiError(response.status, detail);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export async function checkHealth(): Promise<HealthResponse> {
  const response = await fetch(`${API_BASE_URL}/health`, {
    method: "GET",
    cache: "no-store",
  });
  return handleResponse<HealthResponse>(response);
}

export async function uploadDocument(file: File): Promise<DocumentRecord> {
  const formData = new FormData();
  formData.append("file", file);

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 60000);

  try {
    const response = await fetch(`${API_BASE_URL}/api/documents/upload`, {
      method: "POST",
      headers: buildHeaders(),
      body: formData,
      signal: controller.signal,
    });
    return await handleResponse<DocumentRecord>(response);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw new ApiError(408, "Tempo limite excedido (60s) ao aguardar resposta da API.");
    }
    throw err;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export async function listDocuments(
  filters: DocumentFilters = {}
): Promise<DocumentListResponse> {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.category) params.set("category", filters.category);
  if (filters.issuer) params.set("issuer", filters.issuer);
  if (filters.search) params.set("search", filters.search);
  if (filters.start_date) params.set("start_date", filters.start_date);
  if (filters.end_date) params.set("end_date", filters.end_date);
  if (typeof filters.skip === "number") params.set("skip", String(filters.skip));
  if (typeof filters.limit === "number") params.set("limit", String(filters.limit));

  const query = params.toString();
  const url = `${API_BASE_URL}/api/documents${query ? `?${query}` : ""}`;

  const response = await fetch(url, {
    method: "GET",
    headers: buildHeaders(),
    cache: "no-store",
  });
  return handleResponse<DocumentListResponse>(response);
}

export async function getDocument(id: string): Promise<DocumentRecord> {
  const response = await fetch(`${API_BASE_URL}/api/documents/${id}`, {
    method: "GET",
    headers: buildHeaders(),
    cache: "no-store",
  });
  return handleResponse<DocumentRecord>(response);
}

export async function downloadDocumentFile(
  id: string,
  filename?: string
): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/documents/${id}/file`, {
    method: "GET",
    headers: buildHeaders(),
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const data = await response.json();
      if (typeof data?.detail === "string") {
        detail = data.detail;
      }
    } catch {
      // Ignora corpo nao-JSON
    }
    throw new ApiError(response.status, detail);
  }

  const blob = await response.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename || `documento-${id}.pdf`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(objectUrl);
}

export async function deleteDocument(id: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/documents/${id}`, {
    method: "DELETE",
    headers: buildHeaders(),
  });
  return handleResponse<void>(response);
}

export async function getMetrics(): Promise<MetricsResponse> {
  const response = await fetch(`${API_BASE_URL}/api/metrics`, {
    method: "GET",
    headers: buildHeaders(),
    cache: "no-store",
  });
  return handleResponse<MetricsResponse>(response);
}