"""URL guardrail settings supplied by the active pack."""

from __future__ import annotations

from app.packs import get_pack


def get_prompt_allowed_urls(*, is_internal: bool) -> tuple[str, ...]:
    pack = get_pack()
    url_guardrails = pack.manifest.url_guardrails
    if is_internal:
        urls = url_guardrails.internal_allowed_urls
        profile_keys = url_guardrails.internal_allowed_profile_keys
    else:
        urls = url_guardrails.public_allowed_urls
        profile_keys = url_guardrails.public_allowed_profile_keys
    return (*urls, *(getattr(pack.profile, key) for key in profile_keys))


def get_relative_url_base() -> str:
    return get_pack().manifest.url_guardrails.relative_url_base


def are_blog_urls_banned() -> bool:
    return get_pack().manifest.url_guardrails.ban_blog_urls
