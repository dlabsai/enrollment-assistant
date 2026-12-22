from __future__ import annotations

from typing import TYPE_CHECKING, Literal

import pytest

from app.core.config import Settings

if TYPE_CHECKING:
    from pathlib import Path


def test_debug_is_honored_locally() -> None:
    assert Settings(ENVIRONMENT="local", DEBUG=True).DEBUG is True


@pytest.mark.parametrize("environment", ["staging", "production"])
def test_debug_is_forced_off_outside_local(environment: Literal["staging", "production"]) -> None:
    assert Settings(ENVIRONMENT=environment, DEBUG=True).DEBUG is False


def test_debug_is_off_when_environment_is_unset(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.chdir(tmp_path)  # no ../.env to read
    monkeypatch.delenv("ENVIRONMENT", raising=False)

    assert Settings(DEBUG=True).DEBUG is False
