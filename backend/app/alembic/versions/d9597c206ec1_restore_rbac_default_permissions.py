"""Restore RBAC default permissions omitted by the OSS squashed initial schema.

Revision ID: d9597c206ec1
Revises: f843aed85607
Create Date: 2026-12-09 10:47:35.742896

"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import TYPE_CHECKING
from uuid import uuid4

import sqlalchemy as sa
from alembic import op

if TYPE_CHECKING:
    from collections.abc import Sequence

    from sqlalchemy.engine import Connection

revision: str = "d9597c206ec1"
down_revision: str | None = "f843aed85607"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# System groups and their default grants, frozen from app.core.rbac at this revision.
SYSTEM_GROUPS: tuple[tuple[str, str], ...] = (
    ("user", "Standard staff access"),
    ("admin", "Administrative access"),
    ("dev", "Developer access"),
)
DEFAULT_GROUP_PERMISSIONS: dict[str, tuple[str, ...]] = {
    "user": (
        "access_resources",
        "chat_duration_tooltip",
        "chat_model_selection",
        "chat_regenerate",
        "chat_view_activity",
        "chat_view_sources",
        "chat_view_trace",
        "chats_view_own",
    ),
    "admin": (
        "access_analytics",
        "access_chat_insights",
        "access_chats",
        "access_evals",
        "access_instructions",
        "access_public_analytics",
        "access_rag",
        "access_rag_exclusions",
        "access_rag_viewer",
        "access_resources",
        "access_settings",
        "access_traces",
        "access_usage",
        "chat_duration_tooltip",
        "chat_model_selection",
        "chat_regenerate",
        "chat_view_activity",
        "chat_view_sources",
        "chat_view_trace",
        "chats_view_admins",
        "chats_view_cost_column",
        "chats_view_devs",
        "chats_view_own",
        "chats_view_trace",
        "chats_view_users",
        "manage_chat_insight_categories",
        "run_chat_insights",
    ),
    "dev": (
        "access_adoption",
        "access_analytics",
        "access_chat_insights",
        "access_chats",
        "access_compliance",
        "access_evals",
        "access_instructions",
        "access_investigations",
        "access_messages",
        "access_public_analytics",
        "access_rag",
        "access_rag_exclusions",
        "access_rag_viewer",
        "access_rbac",
        "access_resources",
        "access_settings",
        "access_traces",
        "access_usage",
        "chat_duration_tooltip",
        "chat_model_selection",
        "chat_regenerate",
        "chat_view_activity",
        "chat_view_guardrails_failures",
        "chat_view_response_cost",
        "chat_view_sources",
        "chat_view_tools",
        "chat_view_trace",
        "chats_view_admins",
        "chats_view_cost_column",
        "chats_view_devs",
        "chats_view_own",
        "chats_view_trace",
        "chats_view_users",
        "edit_compliance_instructions",
        "manage_chat_insight_categories",
        "run_chat_insights",
    ),
}

# Group grants that post-squash migrations insert on their own. When every group grant
# is one of these, the database never received the RBAC seed data.
_POST_SQUASH_MIGRATION_GRANTS: tuple[str, ...] = (
    "access_adoption",
    "access_chat_insights",
    "access_compliance",
    "access_resources",
    "edit_compliance_instructions",
    "manage_chat_insight_categories",
    "run_chat_insights",
)

_HAS_SEED_DATA_SQL = sa.text(
    """
    SELECT EXISTS (
        SELECT 1
        FROM rbac_group_permission
        WHERE permission_key <> ALL(:post_squash_grants)
    )
    """
).bindparams(
    sa.bindparam(
        "post_squash_grants", value=list(_POST_SQUASH_MIGRATION_GRANTS), type_=sa.ARRAY(sa.String())
    )
)

_ENSURE_SYSTEM_GROUP_SQL = sa.text(
    """
    INSERT INTO rbac_group (id, slug, name, description, is_system, created_at, updated_at)
    VALUES (gen_random_uuid(), :slug, :slug, :description, true, :now, :now)
    ON CONFLICT (slug) DO NOTHING
    """
)

_PERMISSION_TABLE = sa.table(
    "rbac_group_permission",
    sa.column("id", sa.Uuid()),
    sa.column("group_id", sa.Uuid()),
    sa.column("permission_key", sa.String()),
    sa.column("created_at", sa.DateTime(timezone=True)),
    sa.column("updated_at", sa.DateTime(timezone=True)),
)


def seed_default_group_permissions(connection: Connection) -> bool:
    """Seed the RBAC system groups and their default grants when seed data is missing.

    The squashed initial schema creates the RBAC tables without seed data, so on
    databases created from it the system groups only hold the few grants that later
    migrations insert. Any other group grant means the seed data exists (pre-squash
    history) or RBAC is operator-managed, so the database is left untouched and
    revoked defaults are not granted again. User overrides are not considered: the
    compliance migration adds some for its service account on every database.

    Returns:
        True when the default grants were seeded.
    """
    if connection.execute(_HAS_SEED_DATA_SQL).scalar_one():
        return False

    now = datetime.now(UTC)
    for slug, description in SYSTEM_GROUPS:
        connection.execute(
            _ENSURE_SYSTEM_GROUP_SQL, {"slug": slug, "description": description, "now": now}
        )

    group_ids = {
        row.slug: row.id
        for row in connection.execute(
            sa.text("SELECT slug, id FROM rbac_group WHERE slug = ANY(:slugs)").bindparams(
                sa.bindparam(
                    "slugs",
                    value=[slug for slug, _description in SYSTEM_GROUPS],
                    type_=sa.ARRAY(sa.String()),
                )
            )
        )
    }
    existing_grants = {
        (row.group_id, row.permission_key)
        for row in connection.execute(
            sa.text("SELECT group_id, permission_key FROM rbac_group_permission")
        )
    }
    permission_rows = [
        {
            "id": uuid4(),
            "group_id": group_ids[slug],
            "permission_key": permission_key,
            "created_at": now,
            "updated_at": now,
        }
        for slug, permission_keys in DEFAULT_GROUP_PERMISSIONS.items()
        for permission_key in permission_keys
        if (group_ids[slug], permission_key) not in existing_grants
    ]
    if permission_rows:
        connection.execute(sa.insert(_PERMISSION_TABLE), permission_rows)
    return True


def upgrade() -> None:
    seed_default_group_permissions(op.get_bind())


def downgrade() -> None:
    # Seeded grants cannot be told apart from operator-managed ones, and removing them
    # would lock users out again, so downgrading leaves them in place.
    pass
