import asyncio
import hashlib
import logging
import os
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import desc, func, select
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session
from starlette.concurrency import run_in_threadpool

from app.core.config import get_settings
from app.core.database import get_db
from app.models.document import Document
from app.schemas.document import (
    CategoryMetricOut,
    DocumentCategory,
    DocumentListOut,
    DocumentOut,
    DocumentStatus,
    MetricsOut,
    MonthlyMetricOut,
)
from app.security import (
    get_session_id,
    limiter,
    validate_upload_magic_bytes,
    validate_upload_metadata,
    validate_xml_safety,
    verify_demo_access,
)
from app.services.ai_service import (
    AIExtractionError,
    extract_invoice_data,
    extract_invoice_data_from_media,
)
from app.services.document_service import DocumentExtractionError, extract_document_payload
from app.services.storage_service import StorageError, StorageService, get_storage_service

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["Documents & Metrics"])

_UPLOAD_CHUNK_SIZE = 64 * 1024
_DOWNLOAD_MEDIA_TYPES = {
    ".pdf": "application/pdf",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".xml": "application/xml",
    ".txt": "text/plain; charset=utf-8",
}

_ai_semaphore: asyncio.Semaphore | None = None
_ai_semaphore_loop: asyncio.AbstractEventLoop | None = None
_ai_semaphore_limit: int = 0


def _get_ai_semaphore(limit: int) -> asyncio.Semaphore:
    """Mantém fila assíncrona limitada de chamadas à IA vinculada ao event loop atual."""
    global _ai_semaphore, _ai_semaphore_loop, _ai_semaphore_limit
    current_loop = asyncio.get_running_loop()
    if (
        _ai_semaphore is None
        or _ai_semaphore_loop is not current_loop
        or _ai_semaphore_limit != limit
    ):
        _ai_semaphore = asyncio.Semaphore(limit)
        _ai_semaphore_loop = current_loop
        _ai_semaphore_limit = limit
    return _ai_semaphore


async def _read_upload_limited(
    file: UploadFile,
    max_bytes: int,
    max_mb: int,
    filename: str,
    content_type: str | None,
) -> tuple[bytes, str, str]:
    chunks: list[bytes] = []
    total_size = 0
    header_validated = False
    header_buf = bytearray()
    detected: tuple[str, str] | None = None

    while chunk := await file.read(_UPLOAD_CHUNK_SIZE):
        total_size += len(chunk)
        if total_size > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=f"Arquivo excede o limite de {max_mb} MB.",
            )
        if not header_validated:
            header_buf.extend(chunk[:64])
            if len(header_buf) >= 16:
                detected = validate_upload_magic_bytes(filename, content_type, bytes(header_buf))
                header_validated = True
        chunks.append(chunk)

    if not chunks:
        validate_upload_magic_bytes(filename, content_type, b"")

    data = b"".join(chunks)
    if not header_validated:
        detected = validate_upload_magic_bytes(filename, content_type, data[:64])

    assert detected is not None
    kind, mime_type = detected
    return data, kind, mime_type


def _get_daily_upload_limit(default_limit: int) -> int:
    raw = os.getenv("DAILY_UPLOAD_LIMIT")
    if raw is None or not raw.strip():
        return default_limit
    try:
        return int(raw.strip())
    except ValueError:
        return default_limit


def _enforce_daily_upload_limit(db: Session, daily_limit: int) -> None:
    if daily_limit <= 0:
        return
    start_of_day = datetime.now(timezone.utc).replace(
        hour=0, minute=0, second=0, microsecond=0
    )
    uploads_today = (
        db.scalar(select(func.count(Document.id)).where(Document.created_at >= start_of_day)) or 0
    )
    if uploads_today >= daily_limit:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=(
                f"Limite diário de {daily_limit} uploads da demonstração atingido. "
                "Tente novamente amanhã."
            ),
        )


def _cleanup_storage(storage: StorageService, storage_key: str) -> None:
    try:
        storage.delete(storage_key)
    except Exception:
        logger.exception("Falha ao remover arquivo órfão do storage: %s", storage_key)


def _get_session_document(db: Session, document_id: UUID, session_id: str) -> Document:
    document = db.scalar(
        select(Document).where(
            Document.id == document_id,
            Document.session_id == session_id,
        )
    )
    if not document:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Documento não encontrado.",
        )
    return document


@router.post("/documents/upload", response_model=DocumentOut, status_code=status.HTTP_201_CREATED)
@limiter.limit("5/minute")
async def upload_document(
    request: Request,
    file: UploadFile = File(...),
    _: None = Depends(verify_demo_access),
    session_id: str = Depends(get_session_id),
    db: Session = Depends(get_db),
) -> Document:
    settings = get_settings()
    filename = file.filename or ""
    validate_upload_metadata(filename, file.content_type)

    file_bytes, kind, mime_type = await _read_upload_limited(
        file,
        max_bytes=settings.max_upload_size_bytes,
        max_mb=settings.MAX_UPLOAD_SIZE_MB,
        filename=filename,
        content_type=file.content_type,
    )

    if kind == "xml":
        validate_xml_safety(file_bytes)

    file_hash = hashlib.sha256(file_bytes).hexdigest()

    existing = db.scalar(
        select(Document).where(
            Document.session_id == session_id,
            Document.file_hash == file_hash,
        )
    )
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Este documento já foi enviado e processado nesta sessão.",
        )

    _enforce_daily_upload_limit(db, _get_daily_upload_limit(settings.DAILY_UPLOAD_LIMIT))

    try:
        payload = await run_in_threadpool(
            extract_document_payload,
            file_bytes,
            kind=kind,
            mime_type=mime_type,
        )
    except DocumentExtractionError as exc:
        logger.warning("Falha ao ler arquivo %s (%s): %s", filename, kind, exc)
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc

    try:
        storage = get_storage_service()
        storage_key = await run_in_threadpool(
            storage.save,
            filename=filename,
            content=file_bytes,
            content_type=mime_type,
        )
    except StorageError as exc:
        logger.exception("Erro ao salvar arquivo no storage: %s", filename)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Falha ao armazenar o arquivo enviado.",
        ) from exc

    try:
        async with _get_ai_semaphore(settings.AI_MAX_CONCURRENCY):
            if payload.media_bytes is not None:
                extracted = await run_in_threadpool(
                    extract_invoice_data_from_media,
                    payload.media_bytes,
                    payload.media_mime_type or mime_type,
                )
            else:
                extracted = await run_in_threadpool(
                    extract_invoice_data,
                    payload.raw_text or "",
                )
    except AIExtractionError as exc:
        logger.error("Erro na extração via IA para %s: %s", filename, exc)
        _cleanup_storage(storage, storage_key)

        failed_doc = Document(
            session_id=session_id,
            file_hash=None,
            filename=filename,
            storage_key="",
            raw_text_preview=payload.preview_text,
            status=DocumentStatus.FAILED.value,
            error_message="Falha ao extrair dados estruturados do documento.",
        )
        try:
            db.add(failed_doc)
            db.commit()
        except SQLAlchemyError:
            db.rollback()
            logger.exception("Falha ao registrar documento com erro no banco: %s", filename)

        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Não foi possível extrair os dados do documento com o serviço de IA.",
        ) from exc

    document = Document(
        session_id=session_id,
        file_hash=file_hash,
        filename=filename,
        storage_key=storage_key,
        issuer_name=extracted.issuer_name,
        issuer_tax_id=extracted.issuer_tax_id,
        invoice_number=extracted.invoice_number,
        issue_date=extracted.issue_date,
        category=extracted.category.value,
        currency=extracted.currency,
        total_amount=extracted.total_amount,
        extracted_items=[item.model_dump() for item in extracted.items],
        raw_text_preview=payload.preview_text,
        status=DocumentStatus.PROCESSED.value,
    )
    try:
        db.add(document)
        db.commit()
        db.refresh(document)
    except IntegrityError as exc:
        db.rollback()
        _cleanup_storage(storage, storage_key)
        logger.info("Upload concorrente duplicado detectado para sessão %s", session_id)
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Este documento já foi enviado e processado nesta sessão.",
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        _cleanup_storage(storage, storage_key)
        logger.exception("Erro ao persistir documento no PostgreSQL: %s", filename)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erro interno ao salvar o documento processado.",
        ) from exc

    return document


@router.get("/documents", response_model=DocumentListOut)
def list_documents(
    status_filter: DocumentStatus | None = Query(default=None, alias="status"),
    category: DocumentCategory | None = Query(default=None),
    issuer: str | None = Query(default=None, max_length=100),
    search: str | None = Query(default=None, max_length=100),
    start_date: date | None = Query(default=None),
    end_date: date | None = Query(default=None),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=20, ge=1, le=100),
    session_id: str = Depends(get_session_id),
    db: Session = Depends(get_db),
) -> DocumentListOut:
    filters = [Document.session_id == session_id]
    if status_filter is not None:
        filters.append(Document.status == status_filter.value)
    if category is not None:
        filters.append(Document.category == category.value)
    if issuer and (issuer_clean := issuer.strip()):
        filters.append(Document.issuer_name.ilike(f"%{issuer_clean}%"))
    if search and (search_clean := search.strip()):
        term = f"%{search_clean}%"
        filters.append(
            Document.filename.ilike(term)
            | Document.issuer_name.ilike(term)
            | Document.invoice_number.ilike(term)
        )
    if start_date:
        filters.append(Document.issue_date >= start_date)
    if end_date:
        filters.append(Document.issue_date <= end_date)

    total = db.scalar(select(func.count(Document.id)).where(*filters)) or 0

    items = list(
        db.scalars(
            select(Document)
            .where(*filters)
            .order_by(desc(Document.issue_date), desc(Document.created_at))
            .offset(skip)
            .limit(limit)
        ).all()
    )

    return DocumentListOut(total=total, skip=skip, limit=limit, items=items)


@router.get("/documents/{document_id}", response_model=DocumentOut)
def get_document(
    document_id: UUID,
    session_id: str = Depends(get_session_id),
    db: Session = Depends(get_db),
) -> Document:
    return _get_session_document(db, document_id, session_id)


@router.get("/documents/{document_id}/file")
def download_document_file(
    document_id: UUID,
    session_id: str = Depends(get_session_id),
    db: Session = Depends(get_db),
) -> FileResponse:
    document = _get_session_document(db, document_id, session_id)
    if not document.storage_key:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Arquivo original não disponível para este documento.",
        )

    try:
        file_path = get_storage_service().get_file_path(document.storage_key)
    except StorageError as exc:
        logger.exception("Erro ao localizar arquivo do documento %s", document_id)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Falha ao recuperar o arquivo no armazenamento.",
        ) from exc

    if file_path is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Arquivo original não encontrado no armazenamento.",
        )

    ext = Path(document.filename).suffix.lower()
    media_type = _DOWNLOAD_MEDIA_TYPES.get(ext, "application/octet-stream")

    return FileResponse(
        path=file_path,
        media_type=media_type,
        filename=document.filename,
    )


@router.delete("/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: UUID,
    _: None = Depends(verify_demo_access),
    session_id: str = Depends(get_session_id),
    db: Session = Depends(get_db),
) -> None:
    document = _get_session_document(db, document_id, session_id)

    storage_key = document.storage_key
    try:
        db.delete(document)
        db.commit()
    except SQLAlchemyError as exc:
        db.rollback()
        logger.exception("Erro ao excluir documento %s", document_id)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Erro interno ao excluir o documento.",
        ) from exc

    if storage_key:
        _cleanup_storage(get_storage_service(), storage_key)


@router.get("/metrics", response_model=MetricsOut)
def get_metrics(
    session_id: str = Depends(get_session_id),
    db: Session = Depends(get_db),
) -> MetricsOut:
    processed = DocumentStatus.PROCESSED.value
    failed = DocumentStatus.FAILED.value
    session_filter = Document.session_id == session_id

    total_documents = db.scalar(select(func.count(Document.id)).where(session_filter)) or 0
    processed_documents = (
        db.scalar(
            select(func.count(Document.id)).where(session_filter, Document.status == processed)
        )
        or 0
    )
    failed_documents = (
        db.scalar(
            select(func.count(Document.id)).where(session_filter, Document.status == failed)
        )
        or 0
    )
    total_spend = db.scalar(
        select(func.coalesce(func.sum(Document.total_amount), Decimal("0.00"))).where(
            session_filter,
            Document.status == processed,
        )
    ) or Decimal("0.00")

    category_expr = func.coalesce(Document.category, DocumentCategory.OTHER.value)
    category_rows = db.execute(
        select(
            category_expr.label("category"),
            func.count(Document.id).label("document_count"),
            func.coalesce(func.sum(Document.total_amount), Decimal("0.00")).label("total_amount"),
        )
        .where(session_filter, Document.status == processed)
        .group_by(category_expr)
        .order_by(desc("total_amount"))
    ).all()

    by_category = [
        CategoryMetricOut(
            category=row.category,
            document_count=row.document_count,
            total_amount=row.total_amount,
        )
        for row in category_rows
    ]

    month_expr = func.to_char(Document.issue_date, "YYYY-MM")
    monthly_rows = db.execute(
        select(
            month_expr.label("month"),
            func.count(Document.id).label("document_count"),
            func.coalesce(func.sum(Document.total_amount), Decimal("0.00")).label("total_amount"),
        )
        .where(session_filter, Document.status == processed, Document.issue_date.is_not(None))
        .group_by(month_expr)
        .order_by(month_expr.asc())
    ).all()

    monthly_evolution = [
        MonthlyMetricOut(
            month=row.month,
            document_count=row.document_count,
            total_amount=row.total_amount,
        )
        for row in monthly_rows
    ]

    return MetricsOut(
        total_documents=total_documents,
        processed_documents=processed_documents,
        failed_documents=failed_documents,
        total_spend=total_spend,
        by_category=by_category,
        monthly_evolution=monthly_evolution,
    )