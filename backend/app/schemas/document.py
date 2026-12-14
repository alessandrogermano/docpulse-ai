from datetime import date, datetime
from decimal import Decimal, ROUND_HALF_UP
from enum import Enum
from typing import Any
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


class DocumentStatus(str, Enum):
    PROCESSED = "processed"
    FAILED = "failed"


class DocumentCategory(str, Enum):
    CLOUD = "Infraestrutura Cloud"
    SOFTWARE = "Software e Licenças"
    SERVICES = "Serviços e Consultoria"
    HARDWARE = "Hardware e Equipamentos"
    TELECOM = "Telecom e Internet"
    LOGISTICS = "Logística e Transporte"
    TAXES = "Impostos e Taxas"
    OTHER = "Outros"


class InvoiceItemAIResponse(BaseModel):
    description: str = Field(description="Descrição do produto ou serviço.")
    quantity: float = Field(default=1.0, description="Quantidade do item.")
    unit_price: float = Field(description="Valor unitário.")
    total_price: float = Field(description="Valor total do item.")


class InvoiceExtractionAIResponse(BaseModel):
    issuer_name: str = Field(description="Razão social ou nome fantasia do emissor.")
    issuer_tax_id: str | None = Field(default=None, description="CNPJ, CPF ou Tax ID do emissor.")
    invoice_number: str | None = Field(default=None, description="Número da nota fiscal ou fatura.")
    issue_date: str = Field(description="Data de emissão no formato YYYY-MM-DD.")
    category: DocumentCategory = Field(description="Categoria da despesa.")
    currency: str = Field(default="BRL", description="Código ISO da moeda (ex: BRL, USD).")
    total_amount: float = Field(description="Valor total do documento.")
    items: list[InvoiceItemAIResponse] = Field(default_factory=list)


def _quantize_money(value: float | Decimal | int) -> Decimal:
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


class InvoiceItemValidated(BaseModel):
    description: str = Field(..., min_length=1, max_length=300)
    quantity: float = Field(default=1.0, gt=0)
    unit_price: float = Field(..., ge=0)
    total_price: float = Field(..., ge=0)

    @field_validator("description")
    @classmethod
    def clean_description(cls, value: str) -> str:
        cleaned = " ".join(value.split())
        if not cleaned:
            raise ValueError("Descrição do item não pode ser vazia.")
        return cleaned

    @field_validator("unit_price", "total_price")
    @classmethod
    def round_prices(cls, value: float) -> float:
        return float(_quantize_money(value))


class InvoiceExtractionValidated(BaseModel):
    issuer_name: str = Field(..., min_length=1, max_length=255)
    issuer_tax_id: str | None = Field(default=None, max_length=64)
    invoice_number: str | None = Field(default=None, max_length=100)
    issue_date: date
    category: DocumentCategory
    currency: str = Field(default="BRL", min_length=3, max_length=10)
    total_amount: Decimal = Field(..., ge=Decimal("0.00"))
    items: list[InvoiceItemValidated] = Field(default_factory=list)

    @field_validator("issuer_name")
    @classmethod
    def clean_issuer_name(cls, value: str) -> str:
        cleaned = " ".join(value.split())
        if not cleaned:
            raise ValueError("Nome do emissor não pode ser vazio.")
        return cleaned

    @field_validator("issue_date", mode="before")
    @classmethod
    def parse_flexible_date(cls, value: Any) -> date:
        if isinstance(value, date) and not isinstance(value, datetime):
            return value
        if isinstance(value, datetime):
            return value.date()
        if isinstance(value, str):
            raw = value.strip()
            for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y", "%Y/%m/%d"):
                try:
                    return datetime.strptime(raw, fmt).date()
                except ValueError:
                    continue
        raise ValueError(f"Data de emissão inválida: {value!r}")

    @field_validator("currency")
    @classmethod
    def normalize_currency(cls, value: str) -> str:
        return value.strip().upper()

    @field_validator("total_amount", mode="before")
    @classmethod
    def validate_total_amount(cls, value: Any) -> Decimal:
        try:
            amount = _quantize_money(value)
        except Exception as exc:
            raise ValueError(f"Valor total inválido: {value!r}") from exc
        if amount < Decimal("0.00"):
            raise ValueError("Valor total não pode ser negativo.")
        return amount


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    session_id: str
    file_hash: str | None = None
    filename: str
    storage_key: str
    issuer_name: str | None = None
    issuer_tax_id: str | None = None
    invoice_number: str | None = None
    issue_date: date | None = None
    category: str | None = None
    currency: str
    total_amount: Decimal | None = None
    extracted_items: list[dict[str, Any]]
    status: str
    error_message: str | None = None
    created_at: datetime
    updated_at: datetime


class DocumentListOut(BaseModel):
    total: int
    skip: int
    limit: int
    items: list[DocumentOut]


class CategoryMetricOut(BaseModel):
    category: str
    document_count: int
    total_amount: Decimal


class MonthlyMetricOut(BaseModel):
    month: str
    document_count: int
    total_amount: Decimal


class MetricsOut(BaseModel):
    total_documents: int
    processed_documents: int
    failed_documents: int
    total_spend: Decimal
    by_category: list[CategoryMetricOut]
    monthly_evolution: list[MonthlyMetricOut]
