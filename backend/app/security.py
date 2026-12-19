import os
import re
import secrets
from pathlib import Path

from fastapi import Header, HTTPException, Request, status
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.middleware.base import BaseHTTPMiddleware

limiter = Limiter(key_func=get_remote_address)

_SESSION_ID_PATTERN = re.compile(r"^[A-Za-z0-9-]{8,64}$")
_XML_UNSAFE_PATTERN = re.compile(rb"<!\s*(DOCTYPE|ENTITY)\b", re.IGNORECASE)
DEFAULT_SESSION_ID = "default-session"

GENERIC_BINARY_TYPES = {"application/octet-stream", "binary/octet-stream"}

UPLOAD_SPECS: dict[str, dict[str, object]] = {
    ".pdf": {
        "kind": "pdf",
        "mime": "application/pdf",
        "allowed_types": {"application/pdf"} | GENERIC_BINARY_TYPES,
    },
    ".jpg": {
        "kind": "image",
        "mime": "image/jpeg",
        "allowed_types": {"image/jpeg", "image/jpg"} | GENERIC_BINARY_TYPES,
    },
    ".jpeg": {
        "kind": "image",
        "mime": "image/jpeg",
        "allowed_types": {"image/jpeg", "image/jpg"} | GENERIC_BINARY_TYPES,
    },
    ".png": {
        "kind": "image",
        "mime": "image/png",
        "allowed_types": {"image/png"} | GENERIC_BINARY_TYPES,
    },
    ".webp": {
        "kind": "image",
        "mime": "image/webp",
        "allowed_types": {"image/webp"} | GENERIC_BINARY_TYPES,
    },
    ".docx": {
        "kind": "docx",
        "mime": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "allowed_types": {
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        }
        | GENERIC_BINARY_TYPES,
    },
    ".xml": {
        "kind": "xml",
        "mime": "application/xml",
        "allowed_types": {"application/xml", "text/xml", "text/plain"} | GENERIC_BINARY_TYPES,
    },
    ".txt": {
        "kind": "txt",
        "mime": "text/plain",
        "allowed_types": {"text/plain"} | GENERIC_BINARY_TYPES,
    },
}

ALLOWED_UPLOAD_EXTENSIONS = tuple(UPLOAD_SPECS.keys())


async def rate_limit_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        content={"detail": "Limite de requisições excedido. Aguarde um minuto e tente novamente."},
    )


def is_demo_key_required() -> bool:
    return bool(os.getenv("DEMO_ACCESS_KEY", "").strip())


def verify_demo_access(x_demo_key: str | None = Header(default=None)) -> None:
    expected_key = os.getenv("DEMO_ACCESS_KEY", "").strip()
    if not expected_key:
        return
    if not x_demo_key or not secrets.compare_digest(x_demo_key, expected_key):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Chave de demonstração inválida ou ausente no cabeçalho X-Demo-Key.",
        )


def get_session_id(x_session_id: str | None = Header(default=None)) -> str:
    if x_session_id is None:
        return DEFAULT_SESSION_ID
    cleaned = x_session_id.strip()
    if not _SESSION_ID_PATTERN.fullmatch(cleaned):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cabeçalho X-Session-ID inválido. Use entre 8 e 64 caracteres alfanuméricos ou hífens.",
        )
    return cleaned


def validate_upload_metadata(filename: str | None, content_type: str | None) -> tuple[str, str, str]:
    if not filename:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nome do arquivo ausente.",
        )
    ext = Path(filename).suffix.lower()
    spec = UPLOAD_SPECS.get(ext)
    if spec is None:
        allowed_label = ", ".join(ALLOWED_UPLOAD_EXTENSIONS)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Formato não suportado. Envie um arquivo: {allowed_label}.",
        )

    allowed_types = spec["allowed_types"]
    assert isinstance(allowed_types, set)
    if content_type and content_type.split(";", 1)[0].strip().lower() not in allowed_types:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Tipo MIME incompatível com a extensão {ext}.",
        )

    return ext, str(spec["kind"]), str(spec["mime"])


def validate_pdf_magic_bytes(header_bytes: bytes) -> None:
    if not header_bytes.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Arquivo inválido: a assinatura binária não corresponde a um PDF real.",
        )


def validate_upload_magic_bytes(
    filename: str, content_type: str | None, header_bytes: bytes
) -> tuple[str, str]:
    ext, kind, mime_type = validate_upload_metadata(filename, content_type)
    if not header_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Arquivo vazio ou ilegível.",
        )

    if ext == ".pdf":
        validate_pdf_magic_bytes(header_bytes)
    elif ext in {".jpg", ".jpeg"}:
        if not header_bytes.startswith(b"\xff\xd8\xff"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Arquivo inválido: a assinatura binária não corresponde a uma imagem JPEG real.",
            )
    elif ext == ".png":
        if not header_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Arquivo inválido: a assinatura binária não corresponde a uma imagem PNG real.",
            )
    elif ext == ".webp":
        if len(header_bytes) < 12 or header_bytes[:4] != b"RIFF" or header_bytes[8:12] != b"WEBP":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Arquivo inválido: a assinatura binária não corresponde a uma imagem WebP real.",
            )
    elif ext == ".docx":
        if not header_bytes.startswith(b"PK\x03\x04"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Arquivo inválido: a assinatura binária não corresponde a um documento DOCX real.",
            )
    elif ext == ".xml":
        if b"\x00" in header_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Arquivo XML inválido (contém bytes nulos).",
            )
        stripped = header_bytes.lstrip(b"\xef\xbb\xbf \t\r\n")
        if not stripped.startswith(b"<"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Arquivo inválido: o conteúdo não parece ser um XML válido.",
            )
    elif ext == ".txt":
        if b"\x00" in header_bytes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Arquivo TXT inválido (contém bytes binários).",
            )

    return kind, mime_type


def validate_xml_safety(xml_bytes: bytes) -> None:
    if b"\x00" in xml_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Arquivo XML inválido (contém bytes nulos).",
        )
    if _XML_UNSAFE_PATTERN.search(xml_bytes):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="XML bloqueado por segurança: declarações DTD/ENTITY não são permitidas.",
        )


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        return response