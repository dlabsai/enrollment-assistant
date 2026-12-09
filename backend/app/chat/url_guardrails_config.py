"""URL guardrail settings supplied by the active pack."""

from __future__ import annotations

from app.packs import get_pack


def get_prompt_allowed_urls(*, is_internal: bool) -> tuple[str, ...]:
    url_guardrails = get_pack().manifest.url_guardrails
    if is_internal:
        return url_guardrails.internal_allowed_urls
    return url_guardrails.public_allowed_urls


def get_relative_url_base() -> str:
    return get_pack().manifest.url_guardrails.relative_url_base


def are_blog_urls_banned() -> bool:
    return get_pack().manifest.url_guardrails.ban_blog_urls
