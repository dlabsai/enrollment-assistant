"""Per-email password-login throttle.

State is per process: each App Service worker counts on its own, which still caps online
guessing at a small multiple of MAX_FAILURES per window.
"""

import time

MAX_FAILURES = 5
WINDOW_SECONDS = 15 * 60
_MAX_TRACKED_EMAILS = 10_000

_failures: dict[str, list[float]] = {}


def _recent(email: str, now: float) -> list[float]:
    return [at for at in _failures.get(email, []) if now - at < WINDOW_SECONDS]


def is_locked(email: str) -> bool:
    return len(_recent(email, time.monotonic())) >= MAX_FAILURES


def record_failure(email: str) -> None:
    now = time.monotonic()
    if len(_failures) >= _MAX_TRACKED_EMAILS:
        for tracked in list(_failures):
            if not _recent(tracked, now):
                del _failures[tracked]
    _failures[email] = [*_recent(email, now), now]


def clear(email: str) -> None:
    _failures.pop(email, None)
