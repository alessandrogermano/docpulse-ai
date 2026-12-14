import os
import sys
import uuid
from collections import defaultdict
from datetime import date, datetime, timezone
from decimal import Decimal
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import and_, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.sql.elements import BinaryExpression, BooleanClauseList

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


def _eval_expr(doc: Document, expr) -> bool:
    if isinstance(expr, BooleanClauseList):
        if expr.operator is and_:
            return all(_eval_expr(doc, clause) for clause in expr.clauses)
        if expr.operator is or_:
            return any(_eval_expr(doc, clause) for clause in expr.clauses)
        return all(_eval_expr(doc, clause) for clause in expr.clauses)

    if isinstance(expr, BinaryExpression):
        col_name = getattr(expr.left, "key", None)
        if col_name is None:
            return True
        doc_val = getattr(doc, col_name)
        rhs = getattr(expr.right, "value", None)
        op_name = getattr(expr.operator, "__name__", "")

        if op_name == "eq":
            return doc_val == rhs
        if op_name == "ge":
            return doc_val is not None and doc_val >= rhs
        if op_name == "le":
            return doc_val is not None and doc_val <= rhs
        if op_name == "is_not":
            return doc_val is not rhs
        if op_name == "ilike_op":
            if doc_val is None or rhs is None:
                return False
            needle = str(rhs).strip("%").lower()
            return needle in str(doc_val).lower()

    return True


class _FakeResult:
    def __init__(self, rows):
        self._rows = rows

    def all(self):
        return self._rows


class FakeDBSession:
    def __init__(self) -> None:
        self.items: dict[uuid.UUID, Document] = {}
        self._pending: list[Document] = []

    def _filter_docs(self, statement) -> list[Document]:
        docs = list(self.items.values())
        criteria = getattr(statement, "_where_criteria", ())
        for clause in criteria:
            docs = [doc for doc in docs if _eval_expr(doc, clause)]
        return docs

    def scalar(self, statement):
        col_descs = getattr(statement, "column_descriptions", [])
        docs = self._filter_docs(statement)
        if col_descs:
            first_expr = col_descs[0].get("expr")
            expr_str = str(first_expr).lower()
            if "count(" in expr_str:
                return len(docs)
            if "sum(" in expr_str:
                total = sum(
                    (d.total_amount for d in docs if d.total_amount is not None),
                    Decimal("0.00"),
                )
                return total
            if col_descs[0].get("entity") is Document:
                return docs[0] if docs else None
        return None

    def scalars(self, statement):
        docs = self._filter_docs(statement)
        docs.sort(
            key=lambda d: (
                d.issue_date or date.min,
                d.created_at or datetime.min.replace(tzinfo=timezone.utc),
            ),
            reverse=True,
        )
        offset = getattr(statement, "_offset", None) or 0
        limit = getattr(statement, "_limit", None)
        sliced = docs[offset : offset + limit] if limit is not None else docs[offset:]
        return _FakeResult(sliced)

    def execute(self, statement):
        group_by = getattr(statement, "_group_by_clauses", ())
        if not group_by:
            return _FakeResult([])

        docs = self._filter_docs(statement)
        col_names = [d.get("name") for d in statement.column_descriptions]

        if "category" in col_names:
            grouped: dict[str, list[Document]] = defaultdict(list)
            for doc in docs:
                grouped[doc.category or "Outros"].append(doc)
            rows = [
                SimpleNamespace(
                    category=cat,
                    document_count=len(group),
                    total_amount=sum(
                        (d.total_amount for d in group if d.total_amount is not None),
                        Decimal("0.00"),
                    ),
                )
                for cat, group in grouped.items()
            ]
            rows.sort(key=lambda r: r.total_amount, reverse=True)
            return _FakeResult(rows)

        if "month" in col_names:
            grouped_month: dict[str, list[Document]] = defaultdict(list)
            for doc in docs:
                if doc.issue_date is not None:
                    grouped_month[doc.issue_date.strftime("%Y-%m")].append(doc)
            rows = [
                SimpleNamespace(
                    month=month,
                    document_count=len(group),
                    total_amount=sum(
                        (d.total_amount for d in group if d.total_amount is not None),
                        Decimal("0.00"),
                    ),
                )
                for month, group in grouped_month.items()
            ]
            rows.sort(key=lambda r: r.month)
            return _FakeResult(rows)

        return _FakeResult([])

    def add(self, instance: Document) -> None:
        now = datetime.now(timezone.utc)
        if getattr(instance, "id", None) is None:
            instance.id = uuid.uuid4()
        if getattr(instance, "session_id", None) is None:
            instance.session_id = "default-session"
        if getattr(instance, "created_at", None) is None:
            instance.created_at = now
        if getattr(instance, "updated_at", None) is None:
            instance.updated_at = now
        self._pending.append(instance)

    def commit(self) -> None:
        for instance in self._pending:
            if instance.file_hash is not None:
                for existing in self.items.values():
                    if (
                        existing.id != instance.id
                        and existing.session_id == instance.session_id
                        and existing.file_hash == instance.file_hash
                    ):
                        raise IntegrityError("uq_session_file_hash", None, Exception("duplicate"))
            self.items[instance.id] = instance
        self._pending.clear()

    def rollback(self) -> None:
        self._pending.clear()

    def refresh(self, instance: Document) -> None:
        return None

    def get(self, model, ident: uuid.UUID):
        if model is Document:
            return self.items.get(ident)
        return None

    def delete(self, instance: Document) -> None:
        self.items.pop(instance.id, None)


class FakeStorageService:
    def __init__(self, base_dir: Path) -> None:
        self.base_dir = base_dir
        self.files: dict[str, Path] = {}

    def save(self, filename: str, content: bytes, content_type: str = "application/pdf") -> str:
        key = f"invoices/{uuid.uuid4().hex}_{filename}"
        target = self.base_dir / key
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(content)
        self.files[key] = target
        return key

    def delete(self, storage_key: str) -> None:
        path = self.files.pop(storage_key, None)
        if path and path.is_file():
            path.unlink()

    def get_file_path(self, storage_key: str) -> Path | None:
        path = self.files.get(storage_key)
        if path and path.is_file():
            return path
        return None


@pytest.fixture(autouse=True)
def reset_rate_limiter():
    limiter.reset()
    yield


@pytest.fixture
def fake_db() -> FakeDBSession:
    return FakeDBSession()


@pytest.fixture
def fake_storage(tmp_path: Path) -> FakeStorageService:
    return FakeStorageService(tmp_path)


@pytest.fixture
def client(monkeypatch, fake_db: FakeDBSession, fake_storage: FakeStorageService):
    app.dependency_overrides[get_db] = lambda: fake_db
    monkeypatch.setattr("app.api.documents.get_storage_service", lambda: fake_storage)

    with TestClient(app) as test_client:
        yield test_client

    app.dependency_overrides.clear()
