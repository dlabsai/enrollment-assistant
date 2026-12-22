"""In-app changelog content.

Publishing an update means appending an entry to ``updates.json`` and deploying.
"""

from __future__ import annotations

import json
from datetime import date  # noqa: TC003
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, ConfigDict, TypeAdapter

from app.core.rbac import PermissionKey

UPDATES_PATH = Path(__file__).with_name("updates.json")

UpdateType = Literal["new_feature", "improvement", "bug_fix", "maintenance"]


class UpdateMedia(BaseModel):
    model_config = ConfigDict(extra="forbid")

    url: str
    alt: str
    kind: Literal["image", "gif", "video"]


class UpdateHowItWorks(BaseModel):
    model_config = ConfigDict(extra="forbid")

    steps: list[str]
    examples: list[str]
    media: UpdateMedia | None = None


class Update(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str
    published_at: date
    type: UpdateType
    required_permissions: tuple[PermissionKey, ...]
    title: str
    summary: str
    goal: str
    how_it_works: UpdateHowItWorks
    location: str

    def matches(self, query: str) -> bool:
        parts = [
            self.title,
            self.summary,
            self.goal,
            *self.how_it_works.steps,
            *self.how_it_works.examples,
            self.location,
        ]
        return query.casefold() in "\n".join(parts).casefold()


@lru_cache(maxsize=1)
def load_updates() -> tuple[Update, ...]:
    """Return all updates, newest first."""
    raw = json.loads(UPDATES_PATH.read_text(encoding="utf-8"))
    updates = TypeAdapter(list[Update]).validate_python(raw)
    ids = [update.id for update in updates]
    if len(ids) != len(set(ids)):
        raise ValueError("updates.json contains duplicate ids")
    return tuple(sorted(updates, key=lambda update: update.published_at, reverse=True))
