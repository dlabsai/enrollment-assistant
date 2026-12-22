"""Persisted knowledge-base exceptions for sensitive-input preflight."""

from __future__ import annotations

import asyncio
import time
from dataclasses import dataclass
from uuid import uuid4

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import AsyncSession

from app.chat.sensitive_input import SensitiveInputCategory, collect_sensitive_input_fingerprints
from app.models import Document, SensitiveInputAllowlistRegistry
from app.utils import current_time_utc

_SENSITIVE_INPUT_ALLOWLIST_REGISTRY_VERSION = "v2"
SENSITIVE_INPUT_ALLOWLIST_REGISTRY_KEY = (
    f"all_internal_{_SENSITIVE_INPUT_ALLOWLIST_REGISTRY_VERSION}"
)
_SENSITIVE_INPUT_ALLOWLIST_CACHE_TTL_SECONDS = 60.0
_MIN_MARKDOWN_TABLE_CELLS_FOR_ASSOCIATION = 2
_MARKDOWN_TABLE_ASSOCIATED_CATEGORIES = frozenset(
    {
        SensitiveInputCategory.ITIN,
        SensitiveInputCategory.SSN,
        SensitiveInputCategory.BANK_ROUTING_NUMBER,
    }
)


type _SensitiveInputAllowlistCacheKey = tuple[str, str]


@dataclass(frozen=True, slots=True)
class _SensitiveInputAllowlistCacheEntry:
    fingerprints: frozenset[str]
    loaded_at: float


_sensitive_input_allowlist_cache: dict[
    _SensitiveInputAllowlistCacheKey, _SensitiveInputAllowlistCacheEntry
] = {}
_sensitive_input_allowlist_cache_locks: dict[_SensitiveInputAllowlistCacheKey, asyncio.Lock] = {}
_sensitive_input_allowlist_cache_generation = 0


def _markdown_table_registry_scan_rows(markdown_content: str) -> list[str]:
    """Join non-empty cells within each pipe-wrapped Markdown table row."""
    normalized_rows: list[str] = []
    for line in markdown_content.splitlines():
        stripped_line = line.strip()
        if not (stripped_line.startswith("|") and stripped_line.endswith("|")):
            continue
        non_empty_cells = [cell.strip() for cell in stripped_line[1:-1].split("|") if cell.strip()]
        if len(non_empty_cells) >= _MIN_MARKDOWN_TABLE_CELLS_FOR_ASSOCIATION:
            normalized_rows.append(" ".join(non_empty_cells))
    return normalized_rows


async def build_sensitive_input_allowlist_registry(session: AsyncSession) -> frozenset[str]:
    """Fingerprint accepted values from every indexed internal knowledge document."""
    fingerprints: set[str] = set()
    rows = await session.stream(select(Document.title, Document.markdown_content))
    async for title, markdown_content in rows:
        fingerprints.update(collect_sensitive_input_fingerprints(title))
        fingerprints.update(collect_sensitive_input_fingerprints(markdown_content))
        for table_row in _markdown_table_registry_scan_rows(markdown_content):
            fingerprints.update(
                collect_sensitive_input_fingerprints(
                    table_row, categories=_MARKDOWN_TABLE_ASSOCIATED_CATEGORIES
                )
            )
    return frozenset(fingerprints)


async def _upsert_sensitive_input_allowlist_registry(
    session: AsyncSession, *, key: str, fingerprints: frozenset[str]
) -> None:
    sorted_fingerprints = sorted(fingerprints)
    now = current_time_utc()
    await session.execute(
        insert(SensitiveInputAllowlistRegistry)
        .values(
            id=uuid4(), created_at=now, updated_at=now, key=key, fingerprints=sorted_fingerprints
        )
        .on_conflict_do_update(
            index_elements=[SensitiveInputAllowlistRegistry.key],
            set_={"fingerprints": sorted_fingerprints, "updated_at": now},
        )
    )


async def load_sensitive_input_allowlist_registry(
    session: AsyncSession, *, key: str
) -> frozenset[str] | None:
    fingerprints = (
        await session.execute(
            select(SensitiveInputAllowlistRegistry.fingerprints).where(
                SensitiveInputAllowlistRegistry.key == key
            )
        )
    ).scalar_one_or_none()
    if fingerprints is None:
        return None
    return frozenset(fingerprints)


def _sensitive_input_allowlist_cache_key(
    session: AsyncSession, *, registry_key: str
) -> _SensitiveInputAllowlistCacheKey:
    bind = session.get_bind()
    engine = bind.engine if isinstance(bind, Connection) else bind
    database_namespace = engine.url.render_as_string(hide_password=True)
    return database_namespace, registry_key


def clear_sensitive_input_allowlist_cache() -> None:
    """Invalidate process-local exception registries without disturbing active loaders."""
    global _sensitive_input_allowlist_cache_generation  # noqa: PLW0603

    _sensitive_input_allowlist_cache_generation += 1
    _sensitive_input_allowlist_cache.clear()


async def get_sensitive_input_allowlist(session: AsyncSession) -> frozenset[str]:
    """Return the cached registry, failing closed when no persisted registry exists."""
    registry_key = SENSITIVE_INPUT_ALLOWLIST_REGISTRY_KEY
    cache_key = _sensitive_input_allowlist_cache_key(session, registry_key=registry_key)
    now = time.monotonic()
    cached = _sensitive_input_allowlist_cache.get(cache_key)
    if cached is not None and now - cached.loaded_at < _SENSITIVE_INPUT_ALLOWLIST_CACHE_TTL_SECONDS:
        return cached.fingerprints

    lock = _sensitive_input_allowlist_cache_locks.setdefault(cache_key, asyncio.Lock())
    async with lock:
        while True:
            now = time.monotonic()
            cached = _sensitive_input_allowlist_cache.get(cache_key)
            if (
                cached is not None
                and now - cached.loaded_at < _SENSITIVE_INPUT_ALLOWLIST_CACHE_TTL_SECONDS
            ):
                return cached.fingerprints

            generation = _sensitive_input_allowlist_cache_generation
            persisted_registry = await load_sensitive_input_allowlist_registry(
                session, key=registry_key
            )
            if generation != _sensitive_input_allowlist_cache_generation:
                continue

            fingerprints = persisted_registry or frozenset()
            _sensitive_input_allowlist_cache[cache_key] = _SensitiveInputAllowlistCacheEntry(
                fingerprints=fingerprints, loaded_at=now
            )
            return fingerprints


async def refresh_sensitive_input_allowlist_registry(session: AsyncSession) -> None:
    fingerprints = await build_sensitive_input_allowlist_registry(session)
    await _upsert_sensitive_input_allowlist_registry(
        session, key=SENSITIVE_INPUT_ALLOWLIST_REGISTRY_KEY, fingerprints=fingerprints
    )
