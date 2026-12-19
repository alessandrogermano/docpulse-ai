import re
import zipfile
from dataclasses import dataclass
from io import BytesIO

from defusedxml import ElementTree as DefusedET
from defusedxml.common import DefusedXmlException
from docx import Document as DocxDocument
from pypdf import PdfReader

from app.services.pdf_service import PDFExtractionError, extract_text_from_pdf

_MAX_DOCX_ENTRIES = 500
_MAX_DOCX_UNCOMPRESSED_BYTES = 30 * 1024 * 1024
_XML_UNSAFE_PATTERN = re.compile(rb"<!\s*(DOCTYPE|ENTITY)\b", re.IGNORECASE)
_SKIP_XML_TAGS = {
    "Signature",
    "SignedInfo",
    "SignatureValue",
    "KeyInfo",
    "X509Data",
    "X509Certificate",
    "DigestValue",
    "CanonicalizationMethod",
    "SignatureMethod",
    "Transforms",
}


class DocumentExtractionError(Exception):
    pass


@dataclass
class ExtractedDocumentPayload:
    raw_text: str | None
    media_bytes: bytes | None
    media_mime_type: str | None
    preview_text: str


def _local_tag(tag: str) -> str:
    return tag.split("}", 1)[1] if "}" in tag else tag


def _collect_xml_lines(element, path: list[str], out: list[str]) -> None:
    tag = _local_tag(str(element.tag))
    if tag in _SKIP_XML_TAGS:
        return
    current_path = path + [tag]
    text = (element.text or "").strip()
    if text:
        label = ".".join(current_path[-4:])
        out.append(f"{label}: {text}")
    for child in element:
        _collect_xml_lines(child, current_path, out)


def _extract_docx_text(file_bytes: bytes) -> str:
    try:
        with zipfile.ZipFile(BytesIO(file_bytes)) as zf:
            infos = zf.infolist()
            if len(infos) > _MAX_DOCX_ENTRIES:
                raise DocumentExtractionError("Arquivo DOCX excede o limite de entradas internas.")
            total_uncompressed = 0
            for info in infos:
                total_uncompressed += info.file_size
                if total_uncompressed > _MAX_DOCX_UNCOMPRESSED_BYTES:
                    raise DocumentExtractionError(
                        "Arquivo DOCX excede o limite de tamanho descompactado."
                    )
                if info.file_size > 1_000_000 and info.compress_size > 0:
                    if info.file_size / info.compress_size > 200:
                        raise DocumentExtractionError("Arquivo DOCX inválido ou suspeito.")
            if "word/document.xml" not in zf.namelist():
                raise DocumentExtractionError("Arquivo DOCX inválido (estrutura interna ausente).")
    except DocumentExtractionError:
        raise
    except (zipfile.BadZipFile, OSError) as exc:
        raise DocumentExtractionError("Não foi possível abrir o arquivo DOCX.") from exc

    try:
        doc = DocxDocument(BytesIO(file_bytes))
    except Exception as exc:
        raise DocumentExtractionError("Falha ao ler o conteúdo do arquivo DOCX.") from exc

    blocks: list[str] = []
    for paragraph in doc.paragraphs:
        text = paragraph.text.strip()
        if text:
            blocks.append(text)
    for table in doc.tables:
        for row in table.rows:
            cells = [" ".join(cell.text.split()) for cell in row.cells]
            row_line = " | ".join(cell for cell in cells if cell)
            if row_line:
                blocks.append(row_line)

    sanitized = "\n".join(blocks).replace("\x00", "").strip()
    if len(sanitized) < 10:
        raise DocumentExtractionError("O arquivo DOCX não contém texto suficiente.")
    return sanitized


def _extract_xml_text(file_bytes: bytes) -> str:
    if b"\x00" in file_bytes or _XML_UNSAFE_PATTERN.search(file_bytes):
        raise DocumentExtractionError(
            "XML bloqueado por segurança: declarações DTD/ENTITY não são permitidas."
        )

    try:
        root = DefusedET.fromstring(
            file_bytes,
            forbid_dtd=True,
            forbid_entities=True,
            forbid_external=True,
        )
    except DefusedXmlException as exc:
        raise DocumentExtractionError(
            "XML bloqueado por segurança: conteúdo externo ou entidade inválida."
        ) from exc
    except DefusedET.ParseError as exc:
        raise DocumentExtractionError("Arquivo XML malformado ou inválido.") from exc

    lines: list[str] = []
    _collect_xml_lines(root, [], lines)
    sanitized = "\n".join(lines).replace("\x00", "").strip()
    if len(sanitized) < 10:
        raise DocumentExtractionError("O arquivo XML não possui campos fiscais legíveis.")
    return sanitized


def _extract_txt_text(file_bytes: bytes) -> str:
    if b"\x00" in file_bytes:
        raise DocumentExtractionError("Arquivo TXT inválido (contém bytes binários).")
    try:
        decoded = file_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        decoded = file_bytes.decode("latin-1", errors="replace")

    sanitized = decoded.replace("\x00", "").strip()
    if len(sanitized) < 10:
        raise DocumentExtractionError("O arquivo TXT não contém texto suficiente.")
    return sanitized


def extract_document_payload(
    file_bytes: bytes, kind: str, mime_type: str
) -> ExtractedDocumentPayload:
    if not file_bytes:
        raise DocumentExtractionError("O arquivo enviado está vazio.")

    if kind == "pdf":
        try:
            text = extract_text_from_pdf(file_bytes)
            return ExtractedDocumentPayload(
                raw_text=text,
                media_bytes=None,
                media_mime_type=None,
                preview_text=text[:2000],
            )
        except PDFExtractionError as exc:
            if "sem texto selecionável" not in str(exc).lower():
                raise DocumentExtractionError(
                    "Não foi possível ler o PDF enviado. Verifique se é um PDF válido."
                ) from exc
            try:
                reader = PdfReader(BytesIO(file_bytes))
                if reader.is_encrypted or len(reader.pages) == 0:
                    raise DocumentExtractionError(
                        "O PDF está protegido por senha ou não possui páginas legíveis."
                    )
            except DocumentExtractionError:
                raise
            except Exception as inner_exc:
                raise DocumentExtractionError(
                    "Não foi possível validar o PDF escaneado."
                ) from inner_exc
            return ExtractedDocumentPayload(
                raw_text=None,
                media_bytes=file_bytes,
                media_mime_type="application/pdf",
                preview_text="[PDF escaneado enviado via leitura visual multimodal]",
            )

    if kind == "image":
        return ExtractedDocumentPayload(
            raw_text=None,
            media_bytes=file_bytes,
            media_mime_type=mime_type,
            preview_text=f"[Imagem {mime_type} enviada via leitura visual multimodal]",
        )

    if kind == "docx":
        text = _extract_docx_text(file_bytes)
        return ExtractedDocumentPayload(
            raw_text=text,
            media_bytes=None,
            media_mime_type=None,
            preview_text=text[:2000],
        )

    if kind == "xml":
        text = _extract_xml_text(file_bytes)
        return ExtractedDocumentPayload(
            raw_text=text,
            media_bytes=None,
            media_mime_type=None,
            preview_text=text[:2000],
        )

    if kind == "txt":
        text = _extract_txt_text(file_bytes)
        return ExtractedDocumentPayload(
            raw_text=text,
            media_bytes=None,
            media_mime_type=None,
            preview_text=text[:2000],
        )

    raise DocumentExtractionError("Formato de documento não suportado.")