"""add deployment meta

Revision ID: ef89ef54a984
Revises: d9597c206ec1
Create Date: 2026-12-09 15:20:00.000000

"""

from typing import TYPE_CHECKING

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

if TYPE_CHECKING:
    from collections.abc import Sequence

revision: str = "ef89ef54a984"
down_revision: str | None = "d9597c206ec1"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "deployment_meta",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("key", sa.String(length=64), nullable=False),
        sa.Column("value", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_deployment_meta_key"), "deployment_meta", ["key"], unique=True)


def downgrade() -> None:
    op.drop_index(op.f("ix_deployment_meta_key"), table_name="deployment_meta")
    op.drop_table("deployment_meta")
