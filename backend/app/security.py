import os
import re
import secrets

from fastapi import Header, HTTPException, Request, status
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.middleware.base import BaseHTTPMiddleware

limiter = Limiter(key_func=get_remote_address)

_SESSION_ID_PATTERN = re.compile(r"^[A-Za-z0-9-]{8,64}$")
DEFAULT_SESSION_ID = "default-session"


async def rate_limit_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
        content={"detail": "Limite de requisições excedido. Aguarde um minuto e tente novamente."},
    )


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


def validate_pdf_magic_bytes(header_bytes: bytes) -> None:
    if not header_bytes.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Arquivo inválido: a assinatura binária não corresponde a um PDF real.",
        )


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        return response
