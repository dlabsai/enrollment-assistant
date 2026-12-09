import asyncio
from typing import TYPE_CHECKING, Any, cast

from jinja2 import BaseLoader, Environment, FileSystemLoader
from sqlalchemy import select

from app.core.db import get_session
from app.models import PromptSetScope, PromptSetTemplate, PromptSetVersion
from app.packs import get_pack

if TYPE_CHECKING:
    from collections.abc import Callable
    from pathlib import Path
    from uuid import UUID

    from sqlalchemy.ext.asyncio import AsyncSession

    from app.packs import Profile


class InternalTemplateLoader(BaseLoader):
    """Prefer `_internal.j2` templates when internal mode is enabled."""

    def __init__(self, template_dir: Path, *, is_internal: bool = False) -> None:
        self.template_dir = template_dir
        self.is_internal = is_internal
        self.fallback_loader = FileSystemLoader(template_dir)

    def get_source(
        self, environment: Environment, template: str
    ) -> tuple[str, str | None, Callable[[], bool] | None]:
        if self.is_internal and template.endswith(".j2"):
            if template.endswith("_internal.j2"):
                return self.fallback_loader.get_source(environment, template)

            internal_template = template[:-3] + "_internal.j2"
            return self.fallback_loader.get_source(environment, internal_template)

        return self.fallback_loader.get_source(environment, template)

    def list_templates(self) -> list[str]:
        return self.fallback_loader.list_templates()


class DatabaseOverrideLoader(BaseLoader):
    """Load root prompt templates from DB overrides for the selected prompt set."""

    def __init__(
        self, template_dir: Path, db_templates: dict[str, str], *, is_internal: bool = False
    ) -> None:
        self.template_dir = template_dir
        self.db_templates = db_templates
        self.is_internal = is_internal
        self.fallback_loader = InternalTemplateLoader(template_dir, is_internal=is_internal)

    def get_source(
        self, environment: Environment, template: str
    ) -> tuple[str, str | None, Callable[[], bool] | None]:
        if "/" not in template and template.endswith(".j2"):
            if self.is_internal:
                internal_template = (
                    template
                    if template.endswith("_internal.j2")
                    else template[:-3] + "_internal.j2"
                )
                if internal_template in self.db_templates:
                    return self.db_templates[internal_template], None, lambda: False
                return self.fallback_loader.get_source(environment, template)

            if template in self.db_templates:
                return self.db_templates[template], None, lambda: False
            return self.fallback_loader.get_source(environment, template)

        return self.fallback_loader.get_source(environment, template)

    def list_templates(self) -> list[str]:
        disk_templates = set(self.fallback_loader.list_templates())
        db_templates = set(self.db_templates.keys())
        return list(disk_templates | db_templates)


def with_profile(environment: Environment, profile: Profile) -> Environment:
    """Expose organisation variables to the environment's templates as ``profile``."""
    cast("dict[str, Any]", environment.globals)["profile"] = profile
    return environment


def create_jinja_environment(template_dir: Path, *, is_internal: bool = False) -> Environment:
    return with_profile(
        Environment(loader=InternalTemplateLoader(template_dir, is_internal=is_internal)),
        get_pack().profile,
    )


def create_jinja_environment_with_db(
    template_dir: Path, db_templates: dict[str, str], *, is_internal: bool = False
) -> Environment:
    return with_profile(
        Environment(
            loader=DatabaseOverrideLoader(template_dir, db_templates, is_internal=is_internal)
        ),
        get_pack().profile,
    )


_jinja_environments: dict[tuple[Path, bool], Environment] = {}
_deployed_templates_cache: dict[tuple[bool, PromptSetScope], dict[str, str]] = {}
_version_templates_cache: dict[UUID, dict[str, str]] = {}
_deployed_template_load_locks: dict[tuple[bool, PromptSetScope], asyncio.Lock] = {}
_version_template_load_locks: dict[UUID, asyncio.Lock] = {}
_template_cache_generation = 0


def get_jinja_environment(template_dir: Path, *, is_internal: bool = False) -> Environment:
    key = (template_dir, is_internal)
    if key not in _jinja_environments:
        _jinja_environments[key] = create_jinja_environment(template_dir, is_internal=is_internal)
    return _jinja_environments[key]


async def load_deployed_templates(
    session: AsyncSession, *, is_internal: bool, scope: PromptSetScope
) -> tuple[UUID | None, dict[str, str]]:
    version = await session.scalar(
        select(PromptSetVersion)
        .where(PromptSetVersion.is_deployed == True)  # noqa: E712
        .where(PromptSetVersion.is_internal == is_internal)
        .where(PromptSetVersion.scope == scope)
        .limit(1)
    )
    if version is None:
        return None, {}
    prompts = (
        await session.scalars(
            select(PromptSetTemplate).where(PromptSetTemplate.prompt_set_version_id == version.id)
        )
    ).all()
    return version.id, {prompt.filename: prompt.content for prompt in prompts}


async def get_deployed_templates(*, is_internal: bool, scope: PromptSetScope) -> dict[str, str]:
    cache_key = (is_internal, scope)
    cached = _deployed_templates_cache.get(cache_key)
    if cached is not None:
        return dict(cached)

    lock = _deployed_template_load_locks.setdefault(cache_key, asyncio.Lock())
    async with lock:
        while True:
            cached = _deployed_templates_cache.get(cache_key)
            if cached is not None:
                return dict(cached)

            generation = _template_cache_generation
            async with get_session() as session:
                version_id, templates = await load_deployed_templates(
                    session, is_internal=is_internal, scope=scope
                )

            if generation != _template_cache_generation:
                continue

            _deployed_templates_cache[cache_key] = dict(templates)
            if version_id is not None:
                _version_templates_cache[version_id] = dict(templates)
            return dict(templates)


async def get_templates_for_version(version_id: UUID) -> dict[str, str]:
    cached = _version_templates_cache.get(version_id)
    if cached is not None:
        return dict(cached)

    lock = _version_template_load_locks.setdefault(version_id, asyncio.Lock())
    async with lock:
        while True:
            cached = _version_templates_cache.get(version_id)
            if cached is not None:
                return dict(cached)

            generation = _template_cache_generation
            async with get_session() as session:
                templates_stmt = select(PromptSetTemplate).where(
                    PromptSetTemplate.prompt_set_version_id == version_id
                )
                prompts = (await session.execute(templates_stmt)).scalars().all()

            templates = {prompt.filename: prompt.content for prompt in prompts}
            if generation != _template_cache_generation:
                continue

            _version_templates_cache[version_id] = dict(templates)
            return dict(templates)


async def get_runtime_jinja_environment(
    template_dir: Path,
    *,
    is_internal: bool = False,
    scope: PromptSetScope = PromptSetScope.ASSISTANT,
    prompt_set_version_id: UUID | None = None,
    template_overrides: dict[str, str] | None = None,
) -> Environment:
    if template_overrides is not None:
        return create_jinja_environment_with_db(
            template_dir, template_overrides, is_internal=is_internal
        )

    if prompt_set_version_id is not None:
        db_templates = await get_templates_for_version(prompt_set_version_id)
    else:
        db_templates = await get_deployed_templates(is_internal=is_internal, scope=scope)

    if db_templates:
        return create_jinja_environment_with_db(template_dir, db_templates, is_internal=is_internal)
    return get_jinja_environment(template_dir, is_internal=is_internal)


def clear_deployed_templates_cache() -> None:
    global _template_cache_generation  # noqa: PLW0603

    _template_cache_generation += 1
    _deployed_templates_cache.clear()
    _version_templates_cache.clear()
    _jinja_environments.clear()
