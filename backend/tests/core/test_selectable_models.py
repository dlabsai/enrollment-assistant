import pytest

from app.core.config import Settings

_SETTINGS = Settings(ENVIRONMENT="local", MODELS="azure/gpt-5.5, openrouter/*")


@pytest.mark.parametrize("model", ["azure/gpt-5.5", "openrouter/vendor/model"])
def test_configured_models_are_selectable(model: str) -> None:
    assert _SETTINGS.is_selectable_model(model)


@pytest.mark.parametrize("model", ["azure/gpt-unlisted", "openrouter"])
def test_unconfigured_models_are_not_selectable(model: str) -> None:
    assert not _SETTINGS.is_selectable_model(model)


def test_stress_models_are_selectable_only_outside_production() -> None:
    assert Settings(ENVIRONMENT="staging", MODELS="").is_selectable_model("stress/chatbot/0")
    assert not Settings(ENVIRONMENT="production", MODELS="").is_selectable_model("stress/chatbot/0")
