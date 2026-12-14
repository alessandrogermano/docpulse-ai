from collections.abc import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings

settings = get_settings()

# pool_pre_ping evita falhas em conexões serverless encerradas por inatividade.
engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,
    pool_size=5,
    max_overflow=10,
    echo=False,
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
    class_=Session,
)


class Base(DeclarativeBase):
    pass


def ensure_document_schema(db_engine: Engine = engine) -> None:
    """Garante colunas e constraint de sessão/idempotência em bancos PostgreSQL já existentes."""
    with db_engine.begin() as conn:
        table_exists = conn.execute(text("SELECT to_regclass('public.documents')")).scalar()
        if table_exists is None:
            return

        conn.execute(
            text(
                "ALTER TABLE documents "
                "ADD COLUMN IF NOT EXISTS session_id VARCHAR(64) NOT NULL DEFAULT 'default-session'"
            )
        )
        conn.execute(
            text(
                "ALTER TABLE documents "
                "ADD COLUMN IF NOT EXISTS file_hash VARCHAR(64)"
            )
        )
        conn.execute(
            text("CREATE INDEX IF NOT EXISTS ix_documents_session_id ON documents (session_id)")
        )
        conn.execute(
            text("CREATE INDEX IF NOT EXISTS ix_documents_file_hash ON documents (file_hash)")
        )
        conn.execute(
            text(
                "CREATE INDEX IF NOT EXISTS ix_documents_session_status_date "
                "ON documents (session_id, status, issue_date)"
            )
        )
        conn.execute(
            text(
                """
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM pg_constraint WHERE conname = 'uq_session_file_hash'
                    ) THEN
                        ALTER TABLE documents
                        ADD CONSTRAINT uq_session_file_hash UNIQUE (session_id, file_hash);
                    END IF;
                END
                $$;
                """
            )
        )


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
