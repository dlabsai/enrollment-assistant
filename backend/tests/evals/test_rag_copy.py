from typing import Any
from uuid import uuid4

import pytest
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.rbac import SystemGroupSlug, get_group_for_slug
from app.core.security import get_password_hash
from app.evals.rag_copy import (
    _copy_model_rows,  # pyright: ignore[reportPrivateUsage]
    _copy_registry_rows,  # pyright: ignore[reportPrivateUsage]
)
from app.models import (
    GuardrailUrlRegistry,
    RagDocumentExclusion,
    SensitiveInputAllowlistRegistry,
    User,
)


class _FakeDestinationSession:
    def __init__(self) -> None:
        self.rows: list[Any] = []

    def add_all(self, rows: list[Any]) -> None:
        self.rows.extend(rows)

    async def flush(self) -> None:
        return None


@pytest.mark.asyncio
async def test_copy_model_rows_copies_exclusion_policy_without_runtime_user_fk(
    transactional_session: AsyncSession,
) -> None:
    group = await get_group_for_slug(transactional_session, SystemGroupSlug.ADMIN)
    user = User(
        email=f"rag-copy-{uuid4()}@example.com",
        name="RAG Copy User",
        password_hash=get_password_hash("StrongPassword123"),
        is_active=True,
        group_id=group.id,
    )
    source_key = f"copy-test:{uuid4()}"
    transactional_session.add(user)
    transactional_session.add(
        RagDocumentExclusion(
            source_key=source_key, reason="Copied exclusion", created_by_user_id=user.id
        )
    )
    await transactional_session.flush()

    destination_session = _FakeDestinationSession()
    count = await _copy_model_rows(
        transactional_session,
        destination_session,  # pyright: ignore[reportArgumentType]
        RagDocumentExclusion,
        column_overrides={"created_by_user_id": None},
        row_label_singular="document exclusion",
        row_label_plural="document exclusions",
    )

    copied_row = next(
        row
        for row in destination_session.rows
        if isinstance(row, RagDocumentExclusion) and row.source_key == source_key
    )
    assert count >= 1
    assert copied_row.reason == "Copied exclusion"
    assert copied_row.created_by_user_id is None


@pytest.mark.asyncio
async def test_copy_registry_rows_reports_and_copies_each_registry_type(
    transactional_session: AsyncSession,
) -> None:
    url_key = f"copy-url-registry:{uuid4()}"
    sensitive_input_key = f"copy-sensitive-input-registry:{uuid4()}"
    transactional_session.add_all(
        [
            GuardrailUrlRegistry(key=url_key, urls=["https://example.edu/example"]),
            SensitiveInputAllowlistRegistry(key=sensitive_input_key, fingerprints=["a" * 64]),
        ]
    )
    await transactional_session.flush()

    destination_session = _FakeDestinationSession()
    url_count, sensitive_input_count = await _copy_registry_rows(
        transactional_session,
        destination_session,  # pyright: ignore[reportArgumentType]
    )

    copied_url_registries = [
        row for row in destination_session.rows if isinstance(row, GuardrailUrlRegistry)
    ]
    copied_sensitive_input_registries = [
        row for row in destination_session.rows if isinstance(row, SensitiveInputAllowlistRegistry)
    ]
    assert url_count == len(copied_url_registries)
    assert sensitive_input_count == len(copied_sensitive_input_registries)
    assert any(row.key == url_key for row in copied_url_registries)
    assert any(row.key == sensitive_input_key for row in copied_sensitive_input_registries)
