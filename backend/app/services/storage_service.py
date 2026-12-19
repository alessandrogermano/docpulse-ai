import re
import tempfile
import uuid
from pathlib import Path
from typing import Protocol

import boto3
from botocore.exceptions import BotoCoreError, ClientError

from app.core.config import get_settings

_ALLOWED_STORAGE_EXTENSIONS = {
    ".pdf",
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".docx",
    ".xml",
    ".txt",
}


class StorageError(Exception):
    pass


class StorageService(Protocol):
    def save(self, filename: str, content: bytes, content_type: str = "application/pdf") -> str: ...
    def delete(self, storage_key: str) -> None: ...
    def get_file_path(self, storage_key: str) -> Path | None: ...


def _build_safe_key(filename: str) -> str:
    base_name = Path(filename).name
    sanitized = re.sub(r"[^A-Za-z0-9._-]", "_", base_name)
    suffix = Path(sanitized).suffix.lower()
    if suffix not in _ALLOWED_STORAGE_EXTENSIONS:
        sanitized = f"{sanitized}.bin"
    return f"invoices/{uuid.uuid4().hex}_{sanitized}"


class LocalStorageService:
    def __init__(self, base_dir: str) -> None:
        self.base_path = Path(base_dir).resolve()
        self.base_path.mkdir(parents=True, exist_ok=True)

    def save(self, filename: str, content: bytes, content_type: str = "application/pdf") -> str:
        key = _build_safe_key(filename)
        target_path = (self.base_path / key).resolve()
        if not target_path.is_relative_to(self.base_path):
            raise StorageError("Caminho de arquivo inválido.")
        target_path.parent.mkdir(parents=True, exist_ok=True)
        target_path.write_bytes(content)
        return key

    def delete(self, storage_key: str) -> None:
        if not storage_key:
            return
        target_path = (self.base_path / storage_key).resolve()
        if target_path.is_relative_to(self.base_path) and target_path.is_file():
            target_path.unlink()

    def get_file_path(self, storage_key: str) -> Path | None:
        if not storage_key:
            return None
        target_path = (self.base_path / storage_key).resolve()
        if target_path.is_relative_to(self.base_path) and target_path.is_file():
            return target_path
        return None


class S3StorageService:
    def __init__(
        self,
        bucket_name: str,
        endpoint_url: str | None,
        access_key_id: str,
        secret_access_key: str,
        region_name: str,
    ) -> None:
        self.bucket_name = bucket_name
        self.client = boto3.client(
            "s3",
            endpoint_url=endpoint_url or None,
            aws_access_key_id=access_key_id,
            aws_secret_access_key=secret_access_key,
            region_name=region_name,
        )

    def save(self, filename: str, content: bytes, content_type: str = "application/pdf") -> str:
        key = _build_safe_key(filename)
        try:
            self.client.put_object(
                Bucket=self.bucket_name,
                Key=key,
                Body=content,
                ContentType=content_type,
            )
        except (BotoCoreError, ClientError) as exc:
            raise StorageError(f"Erro ao enviar arquivo para o bucket S3: {exc}") from exc
        return key

    def delete(self, storage_key: str) -> None:
        if not storage_key:
            return
        try:
            self.client.delete_object(Bucket=self.bucket_name, Key=storage_key)
        except (BotoCoreError, ClientError) as exc:
            raise StorageError(f"Erro ao remover arquivo do bucket S3: {exc}") from exc

    def get_file_path(self, storage_key: str) -> Path | None:
        if not storage_key:
            return None
        cache_dir = Path(tempfile.gettempdir()) / "docpulse_cache"
        cache_dir.mkdir(parents=True, exist_ok=True)
        safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", Path(storage_key).name)
        target = cache_dir / f"{uuid.uuid4().hex}_{safe_name}"
        try:
            self.client.download_file(self.bucket_name, storage_key, str(target))
        except ClientError as exc:
            if exc.response.get("Error", {}).get("Code") in {"404", "NoSuchKey"}:
                return None
            raise StorageError(f"Erro ao baixar arquivo do bucket S3: {exc}") from exc
        except BotoCoreError as exc:
            raise StorageError(f"Erro ao baixar arquivo do bucket S3: {exc}") from exc
        return target


def get_storage_service() -> StorageService:
    settings = get_settings()
    if settings.STORAGE_BACKEND == "s3":
        if not settings.S3_ACCESS_KEY_ID or not settings.S3_SECRET_ACCESS_KEY:
            raise StorageError("STORAGE_BACKEND='s3' exige credenciais S3 configuradas.")
        return S3StorageService(
            bucket_name=settings.S3_BUCKET_NAME,
            endpoint_url=settings.S3_ENDPOINT_URL,
            access_key_id=settings.S3_ACCESS_KEY_ID,
            secret_access_key=settings.S3_SECRET_ACCESS_KEY,
            region_name=settings.S3_REGION,
        )
    return LocalStorageService(settings.LOCAL_UPLOAD_DIR)