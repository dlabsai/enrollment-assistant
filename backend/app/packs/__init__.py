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
from typing import TYPE_CHECKING, Any, Literal, cast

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
    # Optional replacements for a tool's docstring, keyed by tool name. Entries in
    # internal_descriptions win for internal conversations, so the public wording never
    # has to mention internal documents.
    descriptions: dict[str, str] = {}
    internal_descriptions: dict[str, str] = {}

    def descriptions_for(self, *, is_internal: bool) -> dict[str, str]:
        if is_internal:
            return {**self.descriptions, **self.internal_descriptions}
        return dict(self.descriptions)


class PackUrlGuardrails(_PackModel):
    # Origin used to resolve relative links such as ``/admissions`` in a response.
    relative_url_base: str
    ban_blog_urls: bool = False
    # Links the prompts may use even when no indexed document contains them.
    public_allowed_urls: tuple[str, ...] = ()
    internal_allowed_urls: tuple[str, ...] = ()
    # Profile keys whose values (URLs or e-mail addresses) are allowed as well, so an
    # overlay that changes a contact detail does not have to repeat it here.
    public_allowed_profile_keys: tuple[str, ...] = ()
    internal_allowed_profile_keys: tuple[str, ...] = ()

    @field_validator("relative_url_base")
    @classmethod
    def _validate_relative_url_base(cls, value: str) -> str:
        normalized = value.rstrip("/")
        if re.fullmatch(r"https?://[^/\s]+", normalized) is None:
            raise ValueError("must be an http(s) origin without a path")
        return normalized


class PackCorpus(_PackModel):
    # "demo_university" generates the built-in higher-education sample corpus.
    # "manifest" indexes the Markdown files listed in a corpus manifest.
    source: Literal["demo_university", "manifest"]
    # Relative to the pack directory; used when source is "manifest".
    manifest: str = "corpus/manifest.toml"
    # Internal documents have no public URL; links to them are shown under this prefix.
    internal_documents_url_prefix: str

    @field_validator("internal_documents_url_prefix")
    @classmethod
    def _validate_internal_documents_url_prefix(cls, value: str) -> str:
        if re.fullmatch(r"https?://[^/\s]+(/\S*)?", value) is None:
            raise ValueError("must be an http(s) URL")
        return value if value.endswith("/") else f"{value}/"


class PackEvals(_PackModel):
    # How the eval judges refer to the assistant and to the organisation whose rules
    # the guardrails enforce.
    assistant_label: str
    organization_name: str
    # JSON files with the pack's eval cases, relative to the pack directory. When a
    # suite has no file, the built-in higher-education cases are used.
    chatbot_cases: str | None = None
    guardrails_cases: str | None = None


class PackManifest(_PackModel):
    id: str
    name: str
    version: str
    # Relative to the pack directory.
    templates_dir: str = "templates"
    # Shown instead of an answer that guardrails rejected on every attempt. May refer
    # to profile values as {key}.
    guardrails_blocked_message: str
    tools: PackTools
    url_guardrails: PackUrlGuardrails
    corpus: PackCorpus
    evals: PackEvals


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
    overlay_dir: Path | None = None

    @property
    def guardrails_blocked_message(self) -> str:
        """Return the canned blocked-answer reply with profile values filled in."""
        try:
            return self.manifest.guardrails_blocked_message.format_map(self.profile.as_dict())
        except (KeyError, IndexError, ValueError) as error:
            raise PackError(
                f"guardrails_blocked_message of pack {self.manifest.id!r} refers to an "
                f"unknown profile key or is malformed: {error}"
            ) from error

    def resolve_file(self, relative_path: str) -> Path:
        """Return a pack file, preferring the overlay's copy when it has one."""
        if self.overlay_dir is not None:
            overlay_path = self.overlay_dir / relative_path
            if overlay_path.is_file():
                return overlay_path
        return self.directory / relative_path

    @property
    def corpus_manifest_path(self) -> Path | None:
        """Return the corpus manifest to index, or None for the built-in sample corpus.

        A corpus in the overlay replaces the pack's corpus, so a prospect's documents
        can be loaded without touching the repository.
        """
        corpus = self.manifest.corpus
        if self.overlay_dir is not None:
            overlay_manifest = self.overlay_dir / corpus.manifest
            if overlay_manifest.is_file():
                return overlay_manifest
        if corpus.source == "manifest":
            return self.directory / corpus.manifest
        return None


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
        overlay_dir=overlay_dir,
    )


@cache
def get_pack() -> Pack:
    """Return the pack selected for this deployment."""
    overlay_dir = (
        Path(settings.PACK_OVERLAY_DIR).expanduser() if settings.PACK_OVERLAY_DIR else None
    )
    return load_pack(settings.PACK, overlay_dir=overlay_dir)


def get_rag_data_dir() -> Path:
    """Return the directory for the generated knowledge-base source files.

    The default pack keeps the original location, whose files are tracked in the
    repository. Other packs get their own untracked subdirectory, so one pack's or one
    prospect's documents never overwrite another's.
    """
    if settings.RAG_DATA_DIR:
        return Path(settings.RAG_DATA_DIR).expanduser()
    default_dir = PACKS_DIR.parent / "rag" / "data"
    pack_id = get_pack().manifest.id
    return default_dir if pack_id == DEFAULT_PACK_ID else default_dir / pack_id


def get_guardrails_blocked_message() -> str:
    """Return the canned reply for a blocked answer; the setting overrides the pack."""
    return settings.GUARDRAILS_BLOCKED_MESSAGE or get_pack().guardrails_blocked_message
