from datetime import date
from decimal import Decimal
from io import BytesIO
from uuid import uuid4

from reportlab.pdfgen import canvas

from app.schemas.document import (
    DocumentCategory,
    InvoiceExtractionValidated,
    InvoiceItemValidated,
)


def _make_valid_pdf_bytes(text: str = "Nota Fiscal NF-2026-001 Emissor Cloud Ltda") -> bytes:
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pdfVersion=(1, 4))
    pdf.drawString(72, 720, text)
    pdf.save()
    return buffer.getvalue()


def _sample_extraction() -> InvoiceExtractionValidated:
    return InvoiceExtractionValidated(
        issuer_name="Nimbus Cloud Brasil Ltda.",
        issuer_tax_id="12.345.678/0001-90",
        invoice_number="NF-2026-001",
        issue_date=date(2026, 10, 15),
        category=DocumentCategory.CLOUD,
        currency="BRL",
        total_amount=Decimal("250.00"),
        items=[
            InvoiceItemValidated(
                description="Cluster Gerenciado",
                quantity=1.0,
                unit_price=250.0,
                total_price=250.0,
            )
        ],
    )


def test_health_check_returns_200(client):
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["database"] == "connected"


def test_security_headers_and_cors(client):
    allowed = client.options(
        "/api/documents",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type, X-Demo-Key",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:3000"
    assert allowed.headers.get("x-frame-options") == "DENY"
    assert allowed.headers.get("x-content-type-options") == "nosniff"
    assert allowed.headers.get("referrer-policy") == "strict-origin-when-cross-origin"

    blocked = client.options(
        "/api/documents",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert blocked.status_code == 400
    assert blocked.headers.get("access-control-allow-origin") is None


def test_upload_rejects_invalid_extension_and_fake_pdf(client):
    txt_response = client.post(
        "/api/documents/upload",
        files={"file": ("nota.txt", b"conteudo qualquer", "text/plain")},
    )
    assert txt_response.status_code == 400

    fake_pdf_response = client.post(
        "/api/documents/upload",
        files={"file": ("falsa.pdf", b"nao-e-um-pdf-real", "application/pdf")},
    )
    assert fake_pdf_response.status_code == 400


def test_demo_access_key_protects_upload_and_delete(client, monkeypatch):
    monkeypatch.setenv("DEMO_ACCESS_KEY", "super-secret-demo-key")
    pdf_bytes = _make_valid_pdf_bytes()

    upload_unauth = client.post(
        "/api/documents/upload",
        files={"file": ("nota.pdf", pdf_bytes, "application/pdf")},
    )
    assert upload_unauth.status_code == 401

    delete_unauth = client.delete(f"/api/documents/{uuid4()}")
    assert delete_unauth.status_code == 401

    delete_wrong_key = client.delete(
        f"/api/documents/{uuid4()}",
        headers={"X-Demo-Key": "chave-errada"},
    )
    assert delete_wrong_key.status_code == 401


def test_upload_valid_pdf_with_mocked_gemini_returns_201(client, monkeypatch, fake_storage):
    extraction = _sample_extraction()
    monkeypatch.setattr("app.api.documents.extract_invoice_data", lambda _text: extraction)

    pdf_bytes = _make_valid_pdf_bytes()
    assert pdf_bytes.startswith(b"%PDF-1.4")

    response = client.post(
        "/api/documents/upload",
        files={"file": ("nota_cloud.pdf", pdf_bytes, "application/pdf")},
    )
    assert response.status_code == 201

    body = response.json()
    assert body["filename"] == "nota_cloud.pdf"
    assert body["issuer_name"] == "Nimbus Cloud Brasil Ltda."
    assert body["invoice_number"] == "NF-2026-001"
    assert body["issue_date"] == "2026-10-15"
    assert body["category"] == "Infraestrutura Cloud"
    assert body["currency"] == "BRL"
    assert Decimal(body["total_amount"]) == Decimal("250.00")
    assert len(body["extracted_items"]) == 1
    assert body["status"] == "processed"
    assert body["storage_key"] in fake_storage.files


def test_upload_rate_limit_returns_429(client, monkeypatch):
    monkeypatch.setattr("app.api.documents.extract_invoice_data", lambda _text: _sample_extraction())
    pdf_bytes = _make_valid_pdf_bytes()

    for _ in range(5):
        resp = client.post(
            "/api/documents/upload",
            files={"file": ("nota.pdf", pdf_bytes, "application/pdf")},
        )
        assert resp.status_code == 201

    limited = client.post(
        "/api/documents/upload",
        files={"file": ("nota.pdf", pdf_bytes, "application/pdf")},
    )
    assert limited.status_code == 429
