from io import BytesIO

import pdfplumber
from pypdf import PdfReader


class PDFExtractionError(Exception):
    pass


def _extract_with_pdfplumber(pdf_bytes: bytes) -> str:
    pages_text: list[str] = []
    with pdfplumber.open(BytesIO(pdf_bytes)) as pdf:
        for page in pdf.pages:
            text = (page.extract_text() or "").strip()
            if text:
                pages_text.append(text)
    return "\n\n".join(pages_text)


def _extract_with_pypdf(pdf_bytes: bytes) -> str:
    reader = PdfReader(BytesIO(pdf_bytes))
    pages_text: list[str] = []
    for page in reader.pages:
        text = (page.extract_text() or "").strip()
        if text:
            pages_text.append(text)
    return "\n\n".join(pages_text)


def extract_text_from_pdf(pdf_bytes: bytes) -> str:
    if not pdf_bytes:
        raise PDFExtractionError("O arquivo enviado está vazio.")

    if not pdf_bytes.lstrip().startswith(b"%PDF-"):
        raise PDFExtractionError("Assinatura de arquivo PDF inválida.")

    extracted_text = ""
    try:
        extracted_text = _extract_with_pdfplumber(pdf_bytes)
    except Exception:
        extracted_text = ""

    if not extracted_text.strip():
        try:
            extracted_text = _extract_with_pypdf(pdf_bytes)
        except Exception as exc:
            raise PDFExtractionError(f"Falha ao ler o conteúdo do PDF: {exc}") from exc

    # PostgreSQL TEXT rejeita bytes nulos (\x00).
    sanitized = extracted_text.replace("\x00", "").strip()
    if len(sanitized) < 10:
        raise PDFExtractionError("PDF sem texto selecionável.")

    return sanitized
