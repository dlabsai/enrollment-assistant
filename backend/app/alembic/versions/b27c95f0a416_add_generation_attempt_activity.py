"""Add generation attempt activity.

Revision ID: b27c95f0a416
Revises: 8a41d6e3b572
Create Date: 2026-10-15 13:35:00.000000
"""

from typing import TYPE_CHECKING

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

if TYPE_CHECKING:
    from collections.abc import Sequence

revision: str = "b27c95f0a416"
down_revision: str | None = "8a41d6e3b572"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "chat_generation_attempt",
        sa.Column("active_agent_stage", sa.String(length=32), nullable=True),
    )
    op.add_column(
        "chat_generation_attempt", sa.Column("active_agent_iteration", sa.Integer(), nullable=True)
    )
    op.add_column(
        "chat_generation_attempt",
        sa.Column("active_agent_started_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "chat_generation_attempt",
        sa.Column("activity_events", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("chat_generation_attempt", "activity_events")
    op.drop_column("chat_generation_attempt", "active_agent_started_at")
    op.drop_column("chat_generation_attempt", "active_agent_iteration")
    op.drop_column("chat_generation_attempt", "active_agent_stage")
