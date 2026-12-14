import os
import sys
import uuid
from datetime import datetime, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

os.environ["DATABASE_URL"] = "postgresql://test:test@localhost:5432/docpulse_test"
os.environ["GEMINI_API_KEY"] = "test-api-key"
os.environ["DEBUG"] = "true"
os.environ["ALLOWED_ORIGINS"] = "http://localhost:3000"
os.environ["STORAGE_BACKEND"] = "local"
os.environ["DEMO_ACCESS_KEY"] = ""

from app.core.database import get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models.document import Document  # noqa: E402
from app.security import limiter  # noqa: E402


class FakeDBSession:
    def __init__(self) -> None:
        self.items: dict[uuid.UUID, Document] = {}

    def execute(self, statement):
        return None

    def add(self, instance: Document) -> None:
        now = datetime.now(timezone.utc)
        if getattr(instance, "id", None) is None:
            instance.id = uuid.uuid4()
        if getattr(instance, "created_at", None) is None:
            instance.created_at = now
        if getattr(instance, "updated_at", None) is None:
            instance.updated_at = now
        self.items[instance.id] = instance

    def commit(self) -> None:
        return None

    def rollback(self) -> None:
        return None

    def refresh(self, instance: Document) -> None:
        return None

    def get(self, model, ident: uuid.UUID):
        if model is Document:
            return self.items.get(ident)
        return None

    def delete(self, instance: Document) -> None:
        self.items.pop(instance.id, None)


class FakeStorageService:
    def __init__(self) -> None:
        self.files: dict[str, bytes] = {}

    def save(self, filename: str, content: bytes, content_type: str = "application/pdf") -> str:
        key = f"invoices/{uuid.uuid4().hex}_{filename}"
        self.files[key] = content
        return key

    def delete(self, storage_key: str) -> None:
        self.files.pop(storage_key, None)


@pytest.fixture(autouse=True)
def reset_rate_limiter():
    limiter.reset()
    yield


@pytest.fixture
def fake_db() -> FakeDBSession:
    return FakeDBSession()


@pytest.fixture
def fake_storage() -> FakeStorageService:
    return FakeStorageService()


@pytest.fixture
def client(monkeypatch, fake_db: FakeDBSession, fake_storage: FakeStorageService):
    app.dependency_overrides[get_db] = lambda: fake_db
    monkeypatch.setattr("app.api.documents.get_storage_service", lambda: fake_storage)

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()
