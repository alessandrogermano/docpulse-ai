from datetime import date
from decimal import Decimal
from io import BytesIO
from unittest.mock import MagicMock
from uuid import uuid4

from google.genai import errors as genai_errors
from reportlab.pdfgen import canvas

from app.schemas.document import (
    DocumentCategory,
    InvoiceExtractionValidated,
    InvoiceItemValidated,
)
from app.services.ai_service import extract_invoice_data


def _make_valid_pdf_bytes(text: str = "Nota Fiscal NF-2026-001 Emissor Cloud Ltda") -> bytes:
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pdfVersion=(1, 4))
    pdf.drawString(72, 720, text)
    pdf.save()
    return buffer.getvalue()


def _sample_extraction(issuer: str = "Nimbus Cloud Brasil Ltda.") -> InvoiceExtractionValidated:
    return InvoiceExtractionValidated(
        issuer_name=issuer,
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


def test_health_check_and_request_id_header(client):
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["database"] == "connected"
    assert response.headers.get("x-request-id")

    custom_id = "req-trace-12345"
    echoed = client.get("/health", headers={"X-Request-ID": custom_id})
    assert echoed.headers.get("x-request-id") == custom_id


def test_security_headers_and_cors(client):
    allowed = client.options(
        "/api/documents",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "Content-Type, X-Demo-Key, X-Session-ID",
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


def test_upload_rejects_invalid_extension_fake_pdf_and_bad_session(client):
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

    bad_session = client.get("/api/documents", headers={"X-Session-ID": "abc"})
    assert bad_session.status_code == 400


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
    assert body["session_id"] == "default-session"
    assert body["file_hash"]
    assert body["issuer_name"] == "Nimbus Cloud Brasil Ltda."
    assert body["invoice_number"] == "NF-2026-001"
    assert body["issue_date"] == "2026-10-15"
    assert body["category"] == "Infraestrutura Cloud"
    assert body["currency"] == "BRL"
    assert Decimal(body["total_amount"]) == Decimal("250.00")
    assert len(body["extracted_items"]) == 1
    assert body["status"] == "processed"
    assert body["storage_key"] in fake_storage.files


def test_duplicate_upload_same_session_returns_409_and_allows_other_session(client, monkeypatch):
    monkeypatch.setattr("app.api.documents.extract_invoice_data", lambda _text: _sample_extraction())
    pdf_bytes = _make_valid_pdf_bytes("Nota Fiscal Idempotencia")
    session_a = {"X-Session-ID": "session-alpha-01"}
    session_b = {"X-Session-ID": "session-beta-002"}

    first = client.post(
        "/api/documents/upload",
        headers=session_a,
        files={"file": ("nota.pdf", pdf_bytes, "application/pdf")},
    )
    assert first.status_code == 201

    duplicate = client.post(
        "/api/documents/upload",
        headers=session_a,
        files={"file": ("nota_copia.pdf", pdf_bytes, "application/pdf")},
    )
    assert duplicate.status_code == 409

    other_session = client.post(
        "/api/documents/upload",
        headers=session_b,
        files={"file": ("nota.pdf", pdf_bytes, "application/pdf")},
    )
    assert other_session.status_code == 201
    assert other_session.json()["session_id"] == "session-beta-002"


def test_race_condition_integrity_error_returns_409_and_cleans_storage(
    client, monkeypatch, fake_db, fake_storage
):
    from sqlalchemy.exc import IntegrityError

    monkeypatch.setattr("app.api.documents.extract_invoice_data", lambda _text: _sample_extraction())

    def _raise_integrity_error():
        raise IntegrityError("uq_session_file_hash", None, Exception("duplicate key"))

    monkeypatch.setattr(fake_db, "commit", _raise_integrity_error)

    pdf_bytes = _make_valid_pdf_bytes("Nota Concorrencia")
    response = client.post(
        "/api/documents/upload",
        headers={"X-Session-ID": "session-race-001"},
        files={"file": ("nota_race.pdf", pdf_bytes, "application/pdf")},
    )
    assert response.status_code == 409
    assert len(fake_storage.files) == 0


def test_session_isolation_across_list_download_metrics_and_delete(client, monkeypatch):
    monkeypatch.setattr("app.api.documents.extract_invoice_data", lambda _text: _sample_extraction())
    session_a = {"X-Session-ID": "session-owner-01"}
    session_b = {"X-Session-ID": "session-other-02"}

    pdf_a = _make_valid_pdf_bytes("Documento Sessao A")
    upload_a = client.post(
        "/api/documents/upload",
        headers=session_a,
        files={"file": ("doc_a.pdf", pdf_a, "application/pdf")},
    )
    assert upload_a.status_code == 201
    doc_id = upload_a.json()["id"]

    # Listagem e métricas isoladas
    list_a = client.get("/api/documents", headers=session_a).json()
    list_b = client.get("/api/documents", headers=session_b).json()
    assert list_a["total"] == 1
    assert list_b["total"] == 0

    metrics_a = client.get("/api/metrics", headers=session_a).json()
    metrics_b = client.get("/api/metrics", headers=session_b).json()
    assert metrics_a["processed_documents"] == 1
    assert Decimal(metrics_a["total_spend"]) == Decimal("250.00")
    assert metrics_b["processed_documents"] == 0
    assert Decimal(metrics_b["total_spend"]) == Decimal("0.00")

    # Valet Key download autorizado apenas para a sessão dona
    download_ok = client.get(f"/api/documents/{doc_id}/file", headers=session_a)
    assert download_ok.status_code == 200
    assert download_ok.headers["content-type"] == "application/pdf"
    assert download_ok.content == pdf_a

    download_denied = client.get(f"/api/documents/{doc_id}/file", headers=session_b)
    assert download_denied.status_code == 404

    # Exclusão isolada
    delete_denied = client.delete(f"/api/documents/{doc_id}", headers=session_b)
    assert delete_denied.status_code == 404

    delete_ok = client.delete(f"/api/documents/{doc_id}", headers=session_a)
    assert delete_ok.status_code == 204
    assert client.get(f"/api/documents/{doc_id}/file", headers=session_a).status_code == 404


def test_upload_rate_limit_returns_429(client, monkeypatch):
    monkeypatch.setattr("app.api.documents.extract_invoice_data", lambda _text: _sample_extraction())

    for idx in range(5):
        pdf_bytes = _make_valid_pdf_bytes(f"Nota Rate Limit {idx}")
        resp = client.post(
            "/api/documents/upload",
            files={"file": (f"nota_{idx}.pdf", pdf_bytes, "application/pdf")},
        )
        assert resp.status_code == 201

    pdf_extra = _make_valid_pdf_bytes("Nota Rate Limit Excedido")
    limited = client.post(
        "/api/documents/upload",
        files={"file": ("nota_6.pdf", pdf_extra, "application/pdf")},
    )
    assert limited.status_code == 429


def test_gemini_retries_transient_failure_then_succeeds(monkeypatch):
    monkeypatch.setattr("app.services.ai_service.time.sleep", lambda _s: None)

    mock_client = MagicMock()
    mock_client.models.generate_content.side_effect = [
        genai_errors.APIError(503, {"error": {"message": "Temporarily unavailable"}}, None),
        MagicMock(parsed=_sample_extraction("Fornecedor Retry OK")),
    ]
    monkeypatch.setattr("app.services.ai_service.genai.Client", lambda **_kwargs: mock_client)

    result = extract_invoice_data("Nota Fiscal NF-100 Emissor Fornecedor Retry OK")
    assert result.issuer_name == "Fornecedor Retry OK"
    assert mock_client.models.generate_content.call_count == 2
