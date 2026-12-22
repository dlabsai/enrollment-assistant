"""Add sensitive-input allowlist registry.

Revision ID: d50e83b7c219
Revises: b27c95f0a416
Create Date: 2026-10-23 13:00:00.000000
"""

from typing import TYPE_CHECKING

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

if TYPE_CHECKING:
    from collections.abc import Sequence

revision: str = "d50e83b7c219"
down_revision: str | None = "b27c95f0a416"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "sensitive_input_allowlist_registry",
        sa.Column("key", sa.String(), nullable=False),
        sa.Column("fingerprints", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        op.f("ix_sensitive_input_allowlist_registry_key"),
        "sensitive_input_allowlist_registry",
        ["key"],
        unique=True,
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_sensitive_input_allowlist_registry_key"),
        table_name="sensitive_input_allowlist_registry",
    )
    op.drop_table("sensitive_input_allowlist_registry")
