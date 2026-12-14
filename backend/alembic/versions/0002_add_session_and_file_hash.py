"""Adiciona session_id, file_hash e constraint de idempotência na tabela documents.

Revision ID: 0002_add_session_and_file_hash
Revises: 0001_create_documents
Create Date: 2026-12-14
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_add_session_and_file_hash"
down_revision: Union[str, None] = "0001_create_documents"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "documents",
        sa.Column(
            "session_id",
            sa.String(length=64),
            nullable=False,
            server_default="default-session",
        ),
    )
    op.add_column(
        "documents",
        sa.Column("file_hash", sa.String(length=64), nullable=True),
    )
    op.create_index("ix_documents_session_id", "documents", ["session_id"])
    op.create_index("ix_documents_file_hash", "documents", ["file_hash"])
    op.create_index(
        "ix_documents_session_status_date",
        "documents",
        ["session_id", "status", "issue_date"],
    )
    op.create_unique_constraint(
        "uq_session_file_hash",
        "documents",
        ["session_id", "file_hash"],
    )


def downgrade() -> None:
    op.drop_constraint("uq_session_file_hash", "documents", type_="unique")
    op.drop_index("ix_documents_session_status_date", table_name="documents")
    op.drop_index("ix_documents_file_hash", table_name="documents")
    op.drop_index("ix_documents_session_id", table_name="documents")
    op.drop_column("documents", "file_hash")
    op.drop_column("documents", "session_id")
