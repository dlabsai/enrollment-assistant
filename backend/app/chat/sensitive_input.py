"""Fast, local redaction of sensitive values before internal Chat generation."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import UTC, date, datetime
from enum import StrEnum
from hashlib import sha256
from heapq import merge
from typing import TYPE_CHECKING

from pydantic_extra_types.payment import PaymentCardBrand, PaymentCardNumber
from pydantic_extra_types.routing_number import ABARoutingNumber

if TYPE_CHECKING:
    from collections.abc import Callable

SENSITIVE_INPUT_WARNING = (
    "It appears you may have entered a student's personally identifiable information (PII). "
    "To help protect student privacy and comply with applicable data protection policies, "
    "regulations, and laws, please do not enter or share sensitive information such as Social "
    "Security Numbers, student identification numbers, dates of birth, financial account "
    "information, or other confidential student records in this chat.\n"
    "If you need assistance regarding a student matter, please remove or redact any personal "
    "information and PII before submitting your question again or contact your supervisor."
)


class SensitiveInputCategory(StrEnum):
    """Stable categories returned to the internal Chat client."""

    PAYMENT_CARD = "payment_card"
    ITIN = "itin"
    SSN = "ssn"
    BANK_ROUTING_NUMBER = "bank_routing_number"
    STUDENT_ID = "student_id"
    DATE_OF_BIRTH = "date_of_birth"


class _ContextScope(StrEnum):
    LOCAL = "local"
    MESSAGE = "message"


@dataclass(frozen=True)
class SensitiveInputRedaction:
    """A safe replacement plus the categories found in the original input."""

    redacted_text: str
    categories: tuple[SensitiveInputCategory, ...]
    redaction_count: int


@dataclass(frozen=True)
class _SensitivePattern:
    category: SensitiveInputCategory
    placeholder: str
    regex: re.Pattern[str]
    validator: Callable[[re.Match[str], _ContextScope], bool] | None = None
    allowlist_eligible: bool = True


@dataclass(frozen=True)
class _SensitiveMatch:
    start: int
    end: int
    pattern: _SensitivePattern
    fingerprint: str


_CONTEXT_WINDOW = 48
_FULL_YEAR_DIGITS = 4
_EARLIEST_DATE_OF_BIRTH_YEAR = 1900
_CONTEXT_SEPARATOR_RE = re.compile(r"[\s,:#.=\-()]*(?:is[\s,:#.=\-()]*)?", re.IGNORECASE)
_ITIN_CONTEXT_RE = re.compile(
    r"\b(?:itin|individual taxpayer identification(?: number| no\.?)?)\b", re.IGNORECASE
)
_SSN_CONTEXT_RE = re.compile(r"\b(?:ssn|social security(?: number| no\.?)?)\b", re.IGNORECASE)
_BANK_ROUTING_CONTEXT_RE = re.compile(
    r"\b(?:aba|rtn|routing(?: transit)?(?: number| no\.?)?)\b", re.IGNORECASE
)
_DATE_OF_BIRTH_CONTEXT_RE = re.compile(r"\b(?:dob|birthdate|birth|born)\b", re.IGNORECASE)
_DATE_OF_BIRTH_MONTH_PATTERN = (
    r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|"
    r"jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"
)
_DATE_OF_BIRTH_DAY_PATTERN = r"(?:[1-9]|[12][0-9]|3[01])"
_MONTH_NUMBER_BY_NAME = {
    alias: month
    for month, name in enumerate(
        (
            "january",
            "february",
            "march",
            "april",
            "may",
            "june",
            "july",
            "august",
            "september",
            "october",
            "november",
            "december",
        ),
        start=1,
    )
    for alias in (name, name[:3])
}

_INVALID_SSN_EXAMPLES = frozenset({"078051120", "219099999", "457555462"})
_ITIN_GROUPS = frozenset(str(group) for group in range(70, 100) if group not in {89, 93})
_DIGIT_SEPARATOR_TRANSLATION = str.maketrans("", "", " -")


def _has_preceding_context(match: re.Match[str], context_regex: re.Pattern[str]) -> bool:
    prefix = match.string[max(0, match.start() - _CONTEXT_WINDOW) : match.start()]
    context_matches = list(context_regex.finditer(prefix))
    if not context_matches:
        return False
    return _CONTEXT_SEPARATOR_RE.fullmatch(prefix[context_matches[-1].end() :]) is not None


def _has_message_context(match: re.Match[str], context_regex: re.Pattern[str]) -> bool:
    return context_regex.search(match.string) is not None


def _is_valid_payment_card(match: re.Match[str], _context_scope: _ContextScope) -> bool:
    candidate = match.group(0)
    digits = candidate.replace(" ", "").replace("-", "")
    try:
        card = PaymentCardNumber(digits)
    except ValueError:
        return False
    return card.brand is not PaymentCardBrand.other


def _is_valid_itin(match: re.Match[str], _context_scope: _ContextScope) -> bool:
    candidate = match.group(0)
    digits = candidate.replace("-", "")
    return digits[3:5] in _ITIN_GROUPS and _has_preceding_context(match, _ITIN_CONTEXT_RE)


def _is_valid_ssn(match: re.Match[str], context_scope: _ContextScope) -> bool:
    candidate = match.group(0)
    digits = candidate.replace(" ", "").replace("-", "")
    area = digits[:3]
    group = digits[3:5]
    serial = digits[5:]
    if (
        area in {"000", "666"}
        or area.startswith("9")
        or group == "00"
        or serial == "0000"
        or digits in _INVALID_SSN_EXAMPLES
    ):
        return False
    return "-" in candidate or (
        _has_message_context(match, _SSN_CONTEXT_RE)
        if context_scope is _ContextScope.MESSAGE
        else _has_preceding_context(match, _SSN_CONTEXT_RE)
    )


def _is_valid_bank_routing_number(match: re.Match[str], _context_scope: _ContextScope) -> bool:
    if not _has_preceding_context(match, _BANK_ROUTING_CONTEXT_RE):
        return False
    try:
        ABARoutingNumber(match.group(0))
    except ValueError:
        return False
    return True


def _parse_date_of_birth(candidate: str) -> date | None:
    try:
        if "/" in candidate:
            month_text, day_text, year_text = candidate.split("/")
            month = int(month_text)
            day = int(day_text)
            year = int(year_text)
        elif "-" in candidate:
            first, second, third = candidate.split("-")
            if len(first) == _FULL_YEAR_DIGITS:
                year, month, day = int(first), int(second), int(third)
            else:
                month, day, year = int(first), int(second), int(third)
        else:
            first, second, third = candidate.replace(",", "").split()
            if first.casefold() in _MONTH_NUMBER_BY_NAME:
                month_name, day_text, year_text = first, second, third
            else:
                day_text, month_name, year_text = first, second, third
            month = _MONTH_NUMBER_BY_NAME[month_name.casefold()]
            day = int(day_text)
            year = int(year_text)
        parsed = date(year, month, day)
    except KeyError, ValueError:
        return None

    if parsed.year < _EARLIEST_DATE_OF_BIRTH_YEAR or parsed > datetime.now(UTC).date():
        return None
    return parsed


def _is_valid_date_of_birth(match: re.Match[str], context_scope: _ContextScope) -> bool:
    has_context = (
        _has_message_context(match, _DATE_OF_BIRTH_CONTEXT_RE)
        if context_scope is _ContextScope.MESSAGE
        else _has_preceding_context(match, _DATE_OF_BIRTH_CONTEXT_RE)
    )
    return has_context and _parse_date_of_birth(match.group(0)) is not None


_SENSITIVE_PATTERNS = (
    _SensitivePattern(
        category=SensitiveInputCategory.PAYMENT_CARD,
        placeholder="[REDACTED_PAYMENT_CARD]",
        regex=re.compile(
            r"(?<![A-Za-z0-9])(?<![0-9][ -])"
            r"(?:[0-9][ -]?){11,18}[0-9]"
            r"(?![A-Za-z0-9]|[ -][0-9])",
            re.ASCII,
        ),
        validator=_is_valid_payment_card,
    ),
    _SensitivePattern(
        category=SensitiveInputCategory.ITIN,
        placeholder="[REDACTED_ITIN]",
        regex=re.compile(r"(?<![A-Za-z0-9])9[0-9]{2}-[0-9]{2}-[0-9]{4}(?![A-Za-z0-9])"),
        validator=_is_valid_itin,
    ),
    _SensitivePattern(
        category=SensitiveInputCategory.SSN,
        placeholder="[REDACTED_SSN]",
        regex=re.compile(
            r"(?<![A-Za-z0-9])(?<![0-9][ -])"
            r"(?:[0-9]{3}-[0-9]{2}-[0-9]{4}|"
            r"[0-9]{3} [0-9]{2} [0-9]{4}|[0-9]{9})"
            r"(?![A-Za-z0-9]|[ -][0-9])",
            re.ASCII,
        ),
        validator=_is_valid_ssn,
    ),
    _SensitivePattern(
        category=SensitiveInputCategory.BANK_ROUTING_NUMBER,
        placeholder="[REDACTED_BANK_ROUTING_NUMBER]",
        regex=re.compile(r"(?<![A-Za-z0-9])[0-9]{9}(?![A-Za-z0-9])", re.ASCII),
        validator=_is_valid_bank_routing_number,
    ),
    _SensitivePattern(
        category=SensitiveInputCategory.STUDENT_ID,
        placeholder="[REDACTED_STUDENT_ID]",
        # Demo University format; replace it with your institution's student ID format.
        regex=re.compile(r"(?<![A-Za-z0-9])DU[0-9]{6}(?![A-Za-z0-9])", re.IGNORECASE | re.ASCII),
    ),
    _SensitivePattern(
        category=SensitiveInputCategory.DATE_OF_BIRTH,
        placeholder="[REDACTED_DATE_OF_BIRTH]",
        regex=re.compile(
            rf"(?<![A-Za-z0-9])(?:"
            rf"[0-9]{{2}}/[0-9]{{2}}/[0-9]{{4}}|"
            rf"[0-9]{{2}}-[0-9]{{2}}-[0-9]{{4}}|"
            rf"[0-9]{{4}}-[0-9]{{2}}-[0-9]{{2}}|"
            rf"{_DATE_OF_BIRTH_MONTH_PATTERN} {_DATE_OF_BIRTH_DAY_PATTERN},? [0-9]{{4}}|"
            rf"{_DATE_OF_BIRTH_DAY_PATTERN} {_DATE_OF_BIRTH_MONTH_PATTERN} [0-9]{{4}}"
            rf")(?![A-Za-z0-9]|[/-][0-9])",
            re.IGNORECASE | re.ASCII,
        ),
        validator=_is_valid_date_of_birth,
        allowlist_eligible=False,
    ),
)


def _sensitive_input_fingerprint(category: SensitiveInputCategory, value: str) -> str:
    canonical_value = (
        value.upper()
        if category is SensitiveInputCategory.STUDENT_ID
        else value.translate(_DIGIT_SEPARATOR_TRANSLATION)
    )
    return sha256(f"{category.value}\0{canonical_value}".encode()).hexdigest()


def _find_sensitive_matches(
    text: str,
    *,
    categories: frozenset[SensitiveInputCategory] | None = None,
    context_scope: _ContextScope = _ContextScope.LOCAL,
) -> list[_SensitiveMatch]:
    accepted_matches: list[_SensitiveMatch] = []

    for pattern in _SENSITIVE_PATTERNS:
        if categories is not None and pattern.category not in categories:
            continue
        pattern_matches: list[_SensitiveMatch] = []
        accepted_index = 0
        for match in pattern.regex.finditer(text):
            if pattern.validator is not None and not pattern.validator(match, context_scope):
                continue
            while (
                accepted_index < len(accepted_matches)
                and accepted_matches[accepted_index].end <= match.start()
            ):
                accepted_index += 1
            if (
                accepted_index < len(accepted_matches)
                and accepted_matches[accepted_index].start < match.end()
            ):
                continue
            pattern_matches.append(
                _SensitiveMatch(
                    start=match.start(),
                    end=match.end(),
                    pattern=pattern,
                    fingerprint=_sensitive_input_fingerprint(pattern.category, match.group(0)),
                )
            )
        accepted_matches = list(
            merge(accepted_matches, pattern_matches, key=lambda item: item.start)
        )

    return accepted_matches


def collect_sensitive_input_fingerprints(
    text: str, *, categories: frozenset[SensitiveInputCategory] | None = None
) -> frozenset[str]:
    """Return fingerprints for allowlist-eligible values in trusted content."""
    return frozenset(
        match.fingerprint
        for match in _find_sensitive_matches(text, categories=categories)
        if match.pattern.allowlist_eligible
    )


def redact_sensitive_input(
    text: str, *, allowed_fingerprints: frozenset[str] = frozenset()
) -> SensitiveInputRedaction | None:
    """Return locally redacted text, preserving eligible values approved by fingerprint."""
    blocked_matches = [
        match
        for match in _find_sensitive_matches(text, context_scope=_ContextScope.MESSAGE)
        if not match.pattern.allowlist_eligible or match.fingerprint not in allowed_fingerprints
    ]
    if not blocked_matches:
        return None

    redacted_parts: list[str] = []
    cursor = 0
    for match in blocked_matches:
        redacted_parts.append(text[cursor : match.start])
        redacted_parts.append(match.pattern.placeholder)
        cursor = match.end
    redacted_parts.append(text[cursor:])

    blocked_categories = {match.pattern.category for match in blocked_matches}
    categories = tuple(
        pattern.category
        for pattern in _SENSITIVE_PATTERNS
        if pattern.category in blocked_categories
    )
    return SensitiveInputRedaction(
        redacted_text="".join(redacted_parts),
        categories=categories,
        redaction_count=len(blocked_matches),
    )
