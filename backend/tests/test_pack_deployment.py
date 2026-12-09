from __future__ import annotations

from typing import TYPE_CHECKING

import pytest
from sqlalchemy import select

from app.core.db import get_session
from app.models import DeploymentMeta
from app.packs import deployment, get_pack, load_pack
from app.packs.deployment import DeploymentPackMismatchError, ensure_deployment_pack

if TYPE_CHECKING:
    from sqlalchemy.ext.asyncio import AsyncEngine


@pytest.mark.asyncio
async def test_database_is_bound_to_the_first_pack_that_uses_it(
    db_engine: AsyncEngine, monkeypatch: pytest.MonkeyPatch
) -> None:
    del db_engine  # only needed for the migrated schema

    await ensure_deployment_pack()
    await ensure_deployment_pack()

    async with get_session() as session:
        recorded = await session.scalar(
            select(DeploymentMeta.value).where(DeploymentMeta.key == "pack")
        )
    manifest = get_pack().manifest
    assert recorded == {"id": manifest.id, "version": manifest.version}

    medtech = load_pack("medtech")
    monkeypatch.setattr(deployment, "get_pack", lambda: medtech)
    with pytest.raises(DeploymentPackMismatchError, match="belongs to pack 'higher_ed'"):
        await ensure_deployment_pack()
