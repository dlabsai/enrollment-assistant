"""Vertical packs.

A pack is a data-only directory that adapts the assistant to one domain: prompt
templates, organisation variables, the tools exposed to the model and the URL
guardrail configuration. The active pack is selected per deployment with the ``PACK``
setting. The default ``higher_ed`` pack describes the original university enrollment
assistant, so a deployment that sets nothing behaves as before.
"""

from __future__ import annotations

import re
import tomllib
from dataclasses import dataclass
from functools import cache
from pathlib import Path
from typing import TYPE_CHECKING, Any, cast

from jinja2.exceptions import UndefinedError
from pydantic import BaseModel, ConfigDict, ValidationError, field_validator

from app.core.config import settings

if TYPE_CHECKING:
    from collections.abc import Mapping

PACKS_DIR = Path(__file__).parent
DEFAULT_PACK_ID = "higher_ed"

_PACK_ID_PATTERN = re.compile(r"[a-z][a-z0-9_]*")
_MANIFEST_FILENAME = "pack.toml"
_PROFILE_FILENAME = "profile.toml"


class PackError(Exception):
    """Raised when a pack or its overlay is missing or malformed."""


class _PackModel(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class PackTools(_PackModel):
    """Names of the registered chat tools exposed to the model, in order."""

    public: tuple[str, ...]
    internal: tuple[str, ...]
    # Optional replacements for a tool's docstring, keyed by tool name.
    descriptions: dict[str, str] = {}


class PackUrlGuardrails(_PackModel):
    # Origin used to resolve relative links such as ``/admissions`` in a response.
    relative_url_base: str
    ban_blog_urls: bool = False
    # Links the prompts may use even when no indexed document contains them.
    public_allowed_urls: tuple[str, ...] = ()
    internal_allowed_urls: tuple[str, ...] = ()

    @field_validator("relative_url_base")
    @classmethod
    def _validate_relative_url_base(cls, value: str) -> str:
        normalized = value.rstrip("/")
        if re.fullmatch(r"https?://[^/\s]+", normalized) is None:
            raise ValueError("must be an http(s) origin without a path")
        return normalized


class PackManifest(_PackModel):
    id: str
    name: str
    version: str
    # Relative to the pack directory.
    templates_dir: str = "templates"
    tools: PackTools
    url_guardrails: PackUrlGuardrails


class Profile:
    """Organisation variables available to prompt templates as ``profile.<key>``.

    An unknown key raises instead of rendering as empty text, so a typo in a template
    or a value missing from a deployment cannot silently change a prompt.
    """

    def __init__(self, values: Mapping[str, str]) -> None:
        self._values = dict(values)

    def __getattr__(self, name: str) -> str:
        if name.startswith("_"):
            raise AttributeError(name)
        try:
            return self._values[name]
        except KeyError:
            raise UndefinedError(f"Unknown profile key: {name!r}") from None

    def as_dict(self) -> dict[str, str]:
        return dict(self._values)


@dataclass(frozen=True)
class Pack:
    manifest: PackManifest
    directory: Path
    templates_dir: Path
    profile: Profile


def available_pack_ids(packs_dir: Path = PACKS_DIR) -> list[str]:
    return sorted(path.parent.name for path in packs_dir.glob(f"*/{_MANIFEST_FILENAME}"))


def _read_toml(path: Path) -> dict[str, Any]:
    try:
        with path.open("rb") as file:
            return tomllib.load(file)
    except tomllib.TOMLDecodeError as error:
        raise PackError(f"{path} is not valid TOML: {error}") from error


def _read_profile(path: Path) -> dict[str, str]:
    values = _read_toml(path)
    invalid_keys = sorted(key for key, value in values.items() if not isinstance(value, str))
    if invalid_keys:
        raise PackError(
            f"{path} must be a flat table of strings; invalid keys: {', '.join(invalid_keys)}"
        )
    return cast("dict[str, str]", values)


def load_pack(
    pack_id: str, *, packs_dir: Path = PACKS_DIR, overlay_dir: Path | None = None
) -> Pack:
    """Load one pack, merging profile values from an optional private overlay directory."""
    if _PACK_ID_PATTERN.fullmatch(pack_id) is None:
        raise PackError(
            f"Invalid pack id {pack_id!r}: use lowercase letters, digits and underscores"
        )

    directory = packs_dir / pack_id
    manifest_path = directory / _MANIFEST_FILENAME
    if not manifest_path.is_file():
        available = ", ".join(available_pack_ids(packs_dir)) or "none"
        raise PackError(f"Pack {pack_id!r} not found in {packs_dir} (available: {available})")

    try:
        manifest = PackManifest.model_validate(_read_toml(manifest_path))
    except ValidationError as error:
        raise PackError(f"{manifest_path} is invalid: {error}") from error
    if manifest.id != pack_id:
        raise PackError(f"{manifest_path} declares id {manifest.id!r}, expected {pack_id!r}")

    templates_dir = (directory / manifest.templates_dir).resolve()
    if not templates_dir.is_dir():
        raise PackError(f"Templates directory {templates_dir} of pack {pack_id!r} does not exist")

    profile_values: dict[str, str] = {}
    profile_path = directory / _PROFILE_FILENAME
    if profile_path.is_file():
        profile_values.update(_read_profile(profile_path))
    if overlay_dir is not None:
        if not overlay_dir.is_dir():
            raise PackError(f"Pack overlay directory {overlay_dir} does not exist")
        overlay_profile_path = overlay_dir / _PROFILE_FILENAME
        if overlay_profile_path.is_file():
            profile_values.update(_read_profile(overlay_profile_path))

    return Pack(
        manifest=manifest,
        directory=directory,
        templates_dir=templates_dir,
        profile=Profile(profile_values),
    )


@cache
def get_pack() -> Pack:
    """Return the pack selected for this deployment."""
    overlay_dir = (
        Path(settings.PACK_OVERLAY_DIR).expanduser() if settings.PACK_OVERLAY_DIR else None
    )
    return load_pack(settings.PACK, overlay_dir=overlay_dir)
