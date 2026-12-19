import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from slowapi.errors import RateLimitExceeded
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.documents import router as documents_router
from app.core.config import get_settings
from app.core.database import ensure_document_schema, get_db
from app.core.observability import RequestIDMiddleware
from app.security import (
    SecurityHeadersMiddleware,
    is_demo_key_required,
    limiter,
    rate_limit_handler,
)

_BASE_DIR = Path(__file__).resolve().parents[1]
load_dotenv(_BASE_DIR.parent / ".env", override=False)
load_dotenv(_BASE_DIR / ".env", override=False)

settings = get_settings()
logger = logging.getLogger(__name__)

logging.basicConfig(
    level=getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO),
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)

allowed_origins = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
    if origin.strip()
] or ["http://localhost:3000"]


@asynccontextmanager
async def lifespan(fastapi_app: FastAPI):
    if get_db not in fastapi_app.dependency_overrides:
        try:
            ensure_document_schema()
        except Exception:
            logger.exception("Falha ao verificar schema da tabela documents na inicialização.")
    yield


app = FastAPI(
    title=settings.APP_NAME,
    description="API para extração estruturada de notas fiscais, faturas e comprovantes (PDF, imagens, DOCX, XML e TXT).",
    version="0.2.0",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, rate_limit_handler)
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-Demo-Key", "X-Session-ID"],
    expose_headers=["X-Request-ID"],
)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RequestIDMiddleware)

app.include_router(documents_router)


@app.get("/health", tags=["Health"])
def health_check(db: Session = Depends(get_db)) -> dict[str, str | bool]:
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        logger.exception("Falha ao verificar conexão com o PostgreSQL.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Banco de dados indisponível.",
        ) from exc

    return {
        "status": "ok",
        "database": "connected",
        "environment": settings.APP_ENV,
        "demo_key_required": is_demo_key_required(),
    }