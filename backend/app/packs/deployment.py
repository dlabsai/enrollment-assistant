"""Bind a database to the pack it was first used with.

Prompt versions saved in the Instructions editor override the templates on disk, and
the knowledge base, compliance instructions and eval cases live in the database. A
second pack started on the same database would silently mix with the first, so the
first pack to use a database is recorded and any other pack is refused.
"""

from __future__ import annotations

from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app.core.db import get_session
from app.models import DeploymentMeta
from app.packs import PackError, get_pack
from app.utils import current_time_utc

_PACK_KEY = "pack"


class DeploymentPackMismatchError(PackError):
    """Raised when the active pack differs from the one this database belongs to."""


async def ensure_deployment_pack() -> None:
    """Record the active pack on first use and refuse a different pack afterwards."""
    manifest = get_pack().manifest
    now = current_time_utc()
    async with get_session() as session:
        await session.execute(
            insert(DeploymentMeta)
            .values(
                id=uuid4(),
                created_at=now,
                updated_at=now,
                key=_PACK_KEY,
                value={"id": manifest.id, "version": manifest.version},
            )
            .on_conflict_do_nothing(index_elements=[DeploymentMeta.key])
        )
        recorded = await session.scalar(
            select(DeploymentMeta.value).where(DeploymentMeta.key == _PACK_KEY)
        )

    recorded_id = recorded.get("id") if recorded is not None else None
    if recorded_id != manifest.id:
        raise DeploymentPackMismatchError(
            f"This database belongs to pack {recorded_id!r}, but PACK is {manifest.id!r}. "
            "Prompt versions, the knowledge base and compliance instructions are stored per "
            "database: use a separate database for each pack."
        )
