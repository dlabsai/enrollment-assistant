"""add user update read

Revision ID: 8a41d6e3b572
Revises: f843aed85607
Create Date: 2026-10-02 09:00:00.000000

"""

from typing import TYPE_CHECKING

import sqlalchemy as sa
from alembic import op

if TYPE_CHECKING:
    from collections.abc import Sequence

revision: str = "8a41d6e3b572"
down_revision: str | None = "f843aed85607"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "user_update_read",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("update_id", sa.String(length=64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["user.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(
        "ix_user_update_read_user_update", "user_update_read", ["user_id", "update_id"], unique=True
    )


def downgrade() -> None:
    op.drop_index("ix_user_update_read_user_update", table_name="user_update_read")
    op.drop_table("user_update_read")
