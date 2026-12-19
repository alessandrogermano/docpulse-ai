from datetime import date
from decimal import Decimal
from io import BytesIO
from unittest.mock import MagicMock
from uuid import uuid4

import docx
import pytest
from google.genai import errors as genai_errors
from reportlab.pdfgen import canvas

from app.core.config import Settings
from app.schemas.document import (
    DocumentCategory,
    InvoiceExtractionValidated,
    InvoiceItemValidated,
)
from app.services.ai_service import AIExtractionError, extract_invoice_data


def _make_valid_pdf_bytes(text: str = "Nota Fiscal NF-2026-001 Emissor Cloud Ltda") -> bytes:
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pdfVersion=(1, 4))
    pdf.drawString(72, 720, text)
    pdf.save()
    return buffer.getvalue()


def _make_scanned_pdf_bytes() -> bytes:
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pdfVersion=(1, 4))
    pdf.rect(72, 620, 200, 80, stroke=1, fill=0)
    pdf.showPage()
    pdf.save()
    return buffer.getvalue()


def _make_valid_docx_bytes() -> bytes:
    buffer = BytesIO()
    word_doc = docx.Document()
    word_doc.add_paragraph("Fatura de Serviços Cloud - Nimbus Cloud Brasil Ltda.")
    table = word_doc.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "Descrição"
    table.cell(0, 1).text = "Valor"
    table.cell(1, 0).text = "Cluster Gerenciado"
    table.cell(1, 1).text = "R$ 250,00"
    word_doc.save(buffer)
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
    assert data["demo_key_required"] is False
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


def test_upload_rejects_invalid_extension_fake_files_and_bad_session(client):
    exe_response = client.post(
        "/api/documents/upload",
        files={"file": ("payload.exe", b"MZfake", "application/octet-stream")},
    )
    assert exe_response.status_code == 400

    xlsx_response = client.post(
        "/api/documents/upload",
        files={
            "file": (
                "planilha.xlsx",
                b"PK\x03\x04fake",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert xlsx_response.status_code == 400

    fake_pdf = client.post(
        "/api/documents/upload",
        files={"file": ("falsa.pdf", b"nao-e-um-pdf-real", "application/pdf")},
    )
    assert fake_pdf.status_code == 400

    fake_png = client.post(
        "/api/documents/upload",
        files={"file": ("falsa.png", b"nao-e-um-png-real", "image/png")},
    )
    assert fake_png.status_code == 400

    fake_docx = client.post(
        "/api/documents/upload",
        files={
            "file": (
                "falso.docx",
                b"nao-e-um-docx-real",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert fake_docx.status_code == 400

    bad_session = client.get("/api/documents", headers={"X-Session-ID": "abc"})
    assert bad_session.status_code == 400


def test_upload_xml_xxe_blocked_returns_400(client):
    malicious_xml = (
        b'<?xml version="1.0" encoding="UTF-8"?>'
        b'<!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]>'
        b"<NFe><emit><xNome>&xxe;</xNome></emit></NFe>"
    )
    response = client.post(
        "/api/documents/upload",
        files={"file": ("ataque.xml", malicious_xml, "application/xml")},
    )
    assert response.status_code == 400
    assert "DTD/ENTITY" in response.json()["detail"]


def test_demo_access_key_protects_upload_and_delete(client, monkeypatch):
    monkeypatch.setenv("DEMO_ACCESS_KEY", "super-secret-demo-key")
    assert client.get("/health").json()["demo_key_required"] is True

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


def test_upload_txt_xml_docx_and_image_return_201(client, monkeypatch, fake_db):
    captured_texts: list[str] = []
    captured_media: list[tuple[bytes, str]] = []

    def _mock_text(raw_text: str):
        captured_texts.append(raw_text)
        return _sample_extraction()

    def _mock_media(media_bytes: bytes, mime_type: str):
        captured_media.append((media_bytes, mime_type))
        return _sample_extraction()

    monkeypatch.setattr("app.api.documents.extract_invoice_data", _mock_text)
    monkeypatch.setattr("app.api.documents.extract_invoice_data_from_media", _mock_media)

    txt_resp = client.post(
        "/api/documents/upload",
        files={"file": ("extrato.txt", b"Fatura Nimbus Cloud Brasil R$ 250,00", "text/plain")},
    )
    assert txt_resp.status_code == 201
    txt_dl = client.get(f"/api/documents/{txt_resp.json()['id']}/file")
    assert txt_dl.headers["content-type"].startswith("text/plain")

    nfe_xml = (
        b'<?xml version="1.0" encoding="UTF-8"?>'
        b'<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe">'
        b"<NFe><infNFe><emit><CNPJ>12345678000190</CNPJ><xNome>Nimbus Cloud</xNome></emit>"
        b"<total><ICMSTot><vNF>250.00</vNF></ICMSTot></total></infNFe>"
        b"<Signature><SignatureValue>SEGREDO_BASE64</SignatureValue></Signature>"
        b"</NFe></nfeProc>"
    )
    xml_resp = client.post(
        "/api/documents/upload",
        files={"file": ("nfe_001.xml", nfe_xml, "application/xml")},
    )
    assert xml_resp.status_code == 201
    assert any("Nimbus Cloud" in txt and "SEGREDO_BASE64" not in txt for txt in captured_texts)

    docx_resp = client.post(
        "/api/documents/upload",
        files={
            "file": (
                "fatura.docx",
                _make_valid_docx_bytes(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert docx_resp.status_code == 201
    assert any("Cluster Gerenciado" in txt for txt in captured_texts)

    png_bytes = b"\x89PNG\r\n\x1a\n" + (b"\x00" * 32)
    img_resp = client.post(
        "/api/documents/upload",
        files={"file": ("recibo.png", png_bytes, "image/png")},
    )
    assert img_resp.status_code == 201
    assert captured_media == [(png_bytes, "image/png")]
    img_dl = client.get(f"/api/documents/{img_resp.json()['id']}/file")
    assert img_dl.headers["content-type"] == "image/png"


def test_upload_scanned_pdf_falls_back_to_multimodal(client, monkeypatch):
    called_media: list[str] = []

    def _mock_media(_bytes: bytes, mime_type: str):
        called_media.append(mime_type)
        return _sample_extraction("PDF Escaneado OK")

    monkeypatch.setattr("app.api.documents.extract_invoice_data_from_media", _mock_media)

    resp = client.post(
        "/api/documents/upload",
        files={"file": ("escaneado.pdf", _make_scanned_pdf_bytes(), "application/pdf")},
    )
    assert resp.status_code == 201
    assert resp.json()["issuer_name"] == "PDF Escaneado OK"
    assert called_media == ["application/pdf"]


def test_daily_upload_limit_returns_429(client, monkeypatch):
    monkeypatch.setenv("DAILY_UPLOAD_LIMIT", "2")
    monkeypatch.setattr("app.api.documents.extract_invoice_data", lambda _text: _sample_extraction())

    for idx in range(2):
        resp = client.post(
            "/api/documents/upload",
            files={"file": (f"nota_{idx}.pdf", _make_valid_pdf_bytes(f"Nota Fiscal Quota Diaria {idx}"), "application/pdf")},
        )
        assert resp.status_code == 201

    blocked = client.post(
        "/api/documents/upload",
        files={"file": ("nota_extra.pdf", _make_valid_pdf_bytes("Quota Extra"), "application/pdf")},
    )
    assert blocked.status_code == 429
    assert "diário" in blocked.json()["detail"].lower()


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

    download_ok = client.get(f"/api/documents/{doc_id}/file", headers=session_a)
    assert download_ok.status_code == 200
    assert download_ok.headers["content-type"] == "application/pdf"
    assert download_ok.content == pdf_a

    download_denied = client.get(f"/api/documents/{doc_id}/file", headers=session_b)
    assert download_denied.status_code == 404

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


def _make_test_settings(
    primary: str = "modelo-primario",
    fallbacks: str = "modelo-fb-1,modelo-fb-2",
) -> Settings:
    return Settings(
        GEMINI_API_KEY="test-api-key",
        GEMINI_MODEL=primary,
        GEMINI_FALLBACK_MODELS=fallbacks,
    )


def test_settings_gemini_model_candidates_deduplicates():
    s = _make_test_settings(
        primary="gemini-3.1-flash-lite",
        fallbacks=" gemini-3.1-flash-lite , gemini-3.5-flash-lite , , gemini-4-helium , gemini-3.5-flash-lite ",
    )
    assert s.gemini_model_candidates == [
        "gemini-3.1-flash-lite",
        "gemini-3.5-flash-lite",
        "gemini-4-helium",
    ]


def test_gemini_fallback_on_404_and_429_switches_model(monkeypatch):
    monkeypatch.setattr("app.services.ai_service.time.sleep", lambda _s: None)
    monkeypatch.setattr(
        "app.services.ai_service.get_settings",
        lambda: _make_test_settings("modelo-primario", "modelo-fb-1,modelo-fb-2"),
    )

    called_models: list[str] = []
    outcomes = [
        genai_errors.APIError(404, {"error": {"message": "Model not found"}}, None),
        genai_errors.APIError(429, {"error": {"message": "Quota exceeded"}}, None),
        MagicMock(parsed=_sample_extraction("Fallback OK")),
    ]

    mock_client = MagicMock()

    def _fake_generate_content(*, model, **_kwargs):
        called_models.append(model)
        outcome = outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome

    mock_client.models.generate_content.side_effect = _fake_generate_content
    monkeypatch.setattr("app.services.ai_service.genai.Client", lambda **_kwargs: mock_client)

    result = extract_invoice_data("Nota Fiscal NF-200 Emissor Fallback OK")
    assert result.issuer_name == "Fallback OK"
    assert called_models == ["modelo-primario", "modelo-fb-1", "modelo-fb-2"]


def test_gemini_fails_fast_on_400_without_calling_fallback(monkeypatch):
    monkeypatch.setattr("app.services.ai_service.time.sleep", lambda _s: None)
    monkeypatch.setattr(
        "app.services.ai_service.get_settings",
        lambda: _make_test_settings("modelo-primario", "modelo-fb-1"),
    )

    mock_client = MagicMock()
    mock_client.models.generate_content.side_effect = genai_errors.APIError(
        400, {"error": {"message": "API key not valid"}}, None
    )
    monkeypatch.setattr("app.services.ai_service.genai.Client", lambda **_kwargs: mock_client)

    with pytest.raises(AIExtractionError):
        extract_invoice_data("Nota Fiscal NF-300")
    assert mock_client.models.generate_content.call_count == 1


def test_gemini_single_model_retries_transient_error(monkeypatch):
    monkeypatch.setattr("app.services.ai_service.time.sleep", lambda _s: None)
    monkeypatch.setattr(
        "app.services.ai_service.get_settings",
        lambda: _make_test_settings("modelo-unico", ""),
    )

    called_models: list[str] = []
    outcomes = [
        genai_errors.APIError(503, {"error": {"message": "High demand"}}, None),
        MagicMock(parsed=_sample_extraction("Retry Unico OK")),
    ]

    mock_client = MagicMock()

    def _fake_generate_content(*, model, **_kwargs):
        called_models.append(model)
        outcome = outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome

    mock_client.models.generate_content.side_effect = _fake_generate_content
    monkeypatch.setattr("app.services.ai_service.genai.Client", lambda **_kwargs: mock_client)

    result = extract_invoice_data("Nota Fiscal NF-400")
    assert result.issuer_name == "Retry Unico OK"
    assert called_models == ["modelo-unico", "modelo-unico"]


def test_gemini_respects_total_time_budget(monkeypatch):
    monkeypatch.setattr("app.services.ai_service.time.sleep", lambda _s: None)
    monkeypatch.setattr(
        "app.services.ai_service.get_settings",
        lambda: _make_test_settings("m1", "m2,m3"),
    )

    clock = iter([0.0, 0.0, 47.5])
    monkeypatch.setattr("app.services.ai_service.time.monotonic", lambda: next(clock))

    mock_client = MagicMock()
    mock_client.models.generate_content.side_effect = genai_errors.APIError(
        504, {"error": {"message": "Deadline expired"}}, None
    )
    monkeypatch.setattr("app.services.ai_service.genai.Client", lambda **_kwargs: mock_client)

    with pytest.raises(AIExtractionError):
        extract_invoice_data("Nota Fiscal NF-500")
    assert mock_client.models.generate_content.call_count == 1


def test_upload_runs_ai_extraction_in_threadpool(client, monkeypatch):
    from starlette.concurrency import run_in_threadpool as real_run_in_threadpool

    called_funcs: list[str] = []

    async def _spy_threadpool(func, *args, **kwargs):
        called_funcs.append(getattr(func, "__name__", repr(func)))
        return await real_run_in_threadpool(func, *args, **kwargs)

    def _mock_extract(_text: str):
        return _sample_extraction("Threadpool OK")

    monkeypatch.setattr("app.api.documents.run_in_threadpool", _spy_threadpool)
    monkeypatch.setattr("app.api.documents.extract_invoice_data", _mock_extract)

    resp = client.post(
        "/api/documents/upload",
        files={
            "file": (
                "threadpool_ok.pdf",
                _make_valid_pdf_bytes("Nota Fiscal Threadpool Concorrencia"),
                "application/pdf",
            )
        },
    )
    assert resp.status_code == 201
    assert "extract_document_payload" in called_funcs
    assert "save" in called_funcs
    assert "_mock_extract" in called_funcs
