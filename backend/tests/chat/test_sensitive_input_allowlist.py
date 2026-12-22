from __future__ import annotations

from hashlib import sha256
from typing import TYPE_CHECKING

import pytest
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.chat import sensitive_input_allowlist
from app.chat.sensitive_input import collect_sensitive_input_fingerprints, redact_sensitive_input
from app.chat.sensitive_input_allowlist import (
    SENSITIVE_INPUT_ALLOWLIST_REGISTRY_KEY,
    build_sensitive_input_allowlist_registry,
    clear_sensitive_input_allowlist_cache,
    get_sensitive_input_allowlist,
    refresh_sensitive_input_allowlist_registry,
)
from app.models import Document, DocumentType, RagDocumentExclusion, SensitiveInputAllowlistRegistry
from app.rag.constants import EMBEDDING_VECTOR_DIMENSIONS

if TYPE_CHECKING:
    from collections.abc import Generator


@pytest.fixture(autouse=True)
def reset_sensitive_input_allowlist_cache() -> Generator[None]:
    clear_sensitive_input_allowlist_cache()
    yield
    clear_sensitive_input_allowlist_cache()


async def _delete_persisted_registry(session: AsyncSession) -> None:
    await session.execute(
        delete(SensitiveInputAllowlistRegistry).where(
            SensitiveInputAllowlistRegistry.key == SENSITIVE_INPUT_ALLOWLIST_REGISTRY_KEY
        )
    )
    await session.flush()


def _document(
    *, document_type: DocumentType, id_: int, title: str, markdown_content: str
) -> Document:
    return Document(
        type=document_type,
        id_=id_,
        source_key=f"sensitive-input-allowlist:{document_type.value}:{id_}",
        title=title,
        url=f"https://example.com/{document_type.value}/{id_}",
        markdown_content=markdown_content,
        token_count=len(markdown_content.split()),
        character_count=len(markdown_content),
        title_embedding=[0.0] * EMBEDDING_VECTOR_DIMENSIONS,
    )


@pytest.mark.asyncio
async def test_build_registry_fingerprints_all_documents_including_excluded_rows(
    session: AsyncSession,
) -> None:
    await session.execute(delete(Document))
    website_document = _document(
        document_type=DocumentType.WEBSITE_PAGE,
        id_=81001,
        title="Student DU123456",
        markdown_content="Public card example 4111 1111 1111 1111.",
    )
    training_document = _document(
        document_type=DocumentType.TRAINING_MATERIAL,
        id_=81002,
        title="Internal payment reference",
        markdown_content="SSN, 123456789 and routing number, 021000021.",
    )
    session.add_all(
        [
            website_document,
            training_document,
            RagDocumentExclusion(
                source_key=training_document.source_key,
                reason="Still contributes to sensitive-input exceptions",
            ),
        ]
    )
    await session.flush()

    registry = await build_sensitive_input_allowlist_registry(session)

    expected = (
        collect_sensitive_input_fingerprints(website_document.title)
        | collect_sensitive_input_fingerprints(website_document.markdown_content)
        | collect_sensitive_input_fingerprints(training_document.title)
        | collect_sensitive_input_fingerprints(training_document.markdown_content)
    )
    assert registry == expected
    assert (
        redact_sensitive_input(
            "Student DU123456; card 4111-1111-1111-1111; "
            "SSN, 123-45-6789; routing number, 021000021.",
            allowed_fingerprints=registry,
        )
        is None
    )


@pytest.mark.asyncio
async def test_build_registry_scans_each_pipe_wrapped_table_row_independently(
    session: AsyncSession,
) -> None:
    await session.execute(delete(Document))
    document = _document(
        document_type=DocumentType.TRAINING_MATERIAL,
        id_=81005,
        title="Wire instructions",
        markdown_content=(
            "| Field | Value |\n"
            "| --- | --- |\n"
            "| Routing/ABA#: | | 221970443 |\n"
            "| Routing/ABA#: |\n"
            "| Unrelated value | 021200025 |\n"
            "| 30 | 8400 | 860 | 1500 | 10760 | 0 |"
        ),
    )
    session.add(document)
    await session.flush()

    registry = await build_sensitive_input_allowlist_registry(session)

    table_row_fingerprint = collect_sensitive_input_fingerprints("Routing/ABA#: 221970443")
    cross_row_fingerprint = collect_sensitive_input_fingerprints("Routing/ABA#: 021200025")
    synthesized_card_fingerprint = collect_sensitive_input_fingerprints("30 8400 860 1500 10760 0")
    assert cross_row_fingerprint
    assert synthesized_card_fingerprint
    assert registry == table_row_fingerprint
    assert redact_sensitive_input("ABA 221970443", allowed_fingerprints=registry) is None


@pytest.mark.asyncio
async def test_build_registry_excludes_dates_of_birth(session: AsyncSession) -> None:
    await session.execute(delete(Document))
    session.add(
        _document(
            document_type=DocumentType.TRAINING_MATERIAL,
            id_=81006,
            title="DOB: 01/15/2000",
            markdown_content="Date of birth: January 15, 2000",
        )
    )
    await session.flush()

    registry = await build_sensitive_input_allowlist_registry(session)

    assert registry == frozenset()


def test_fingerprint_is_sha256_of_category_and_canonical_value() -> None:
    expected = sha256(b"student_id\0DU123456").hexdigest()

    assert collect_sensitive_input_fingerprints("Student du123456") == frozenset({expected})


@pytest.mark.asyncio
async def test_refresh_persists_registry_and_cache_reuses_one_immutable_value(
    session: AsyncSession,
) -> None:
    document = _document(
        document_type=DocumentType.TRAINING_MATERIAL,
        id_=81003,
        title="Known example",
        markdown_content="ITIN, 912-90-3456",
    )
    session.add(document)
    await session.flush()

    await refresh_sensitive_input_allowlist_registry(session)
    await session.flush()

    first = await get_sensitive_input_allowlist(session)
    second = await get_sensitive_input_allowlist(session)
    persisted = (
        await session.execute(
            select(SensitiveInputAllowlistRegistry).where(
                SensitiveInputAllowlistRegistry.key == SENSITIVE_INPUT_ALLOWLIST_REGISTRY_KEY
            )
        )
    ).scalar_one()

    assert collect_sensitive_input_fingerprints(document.markdown_content) <= first
    assert persisted.fingerprints == sorted(first)
    assert second is first


@pytest.mark.asyncio
async def test_missing_registry_fails_closed_without_building_on_request(
    session: AsyncSession,
) -> None:
    document = _document(
        document_type=DocumentType.WEBSITE_PAGE,
        id_=81004,
        title="Student DU654321",
        markdown_content="The source document contains a detectable exception candidate.",
    )
    session.add(document)
    await session.flush()
    expected = collect_sensitive_input_fingerprints(document.title)
    await _delete_persisted_registry(session)

    registry = await get_sensitive_input_allowlist(session)

    persisted = (
        await session.execute(
            select(SensitiveInputAllowlistRegistry).where(
                SensitiveInputAllowlistRegistry.key == SENSITIVE_INPUT_ALLOWLIST_REGISTRY_KEY
            )
        )
    ).scalar_one_or_none()
    assert expected
    assert registry == frozenset()
    assert expected.isdisjoint(registry)
    assert persisted is None


@pytest.mark.asyncio
async def test_cache_reloads_persisted_registry_after_ttl(
    session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    await _delete_persisted_registry(session)
    persisted = SensitiveInputAllowlistRegistry(
        key=SENSITIVE_INPUT_ALLOWLIST_REGISTRY_KEY, fingerprints=["first"]
    )
    session.add(persisted)
    await session.flush()

    first = await get_sensitive_input_allowlist(session)
    persisted.fingerprints = ["second"]
    await session.flush()

    still_cached = await get_sensitive_input_allowlist(session)
    monkeypatch.setattr(
        sensitive_input_allowlist, "_SENSITIVE_INPUT_ALLOWLIST_CACHE_TTL_SECONDS", 0.0
    )
    refreshed = await get_sensitive_input_allowlist(session)

    assert first == frozenset({"first"})
    assert still_cached is first
    assert refreshed == frozenset({"second"})
    assert refreshed is not first


@pytest.mark.asyncio
async def test_cache_clear_discards_in_flight_load(
    session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    load_count = 0

    async def clear_during_first_load(_session: AsyncSession, *, key: str) -> frozenset[str]:
        nonlocal load_count
        del key
        load_count += 1
        if load_count == 1:
            clear_sensitive_input_allowlist_cache()
        return frozenset({f"load-{load_count}"})

    monkeypatch.setattr(
        sensitive_input_allowlist,
        "load_sensitive_input_allowlist_registry",
        clear_during_first_load,
    )

    registry = await get_sensitive_input_allowlist(session)
    cached_registry = await get_sensitive_input_allowlist(session)

    assert registry == frozenset({"load-2"})
    assert cached_registry is registry
    assert load_count == 2
