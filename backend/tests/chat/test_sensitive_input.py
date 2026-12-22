from __future__ import annotations

from hashlib import sha256

import pytest

from app.chat.sensitive_input import (
    SensitiveInputCategory,
    collect_sensitive_input_fingerprints,
    redact_sensitive_input,
)


@pytest.mark.parametrize(
    ("student_id", "expected"),
    [
        ("DU123456", "Student [REDACTED_STUDENT_ID] needs help."),
        ("du123456", "Student [REDACTED_STUDENT_ID] needs help."),
    ],
)
def test_redacts_student_id_formats(student_id: str, expected: str) -> None:
    result = redact_sensitive_input(f"Student {student_id} needs help.")

    assert result is not None
    assert result.redacted_text == expected
    assert result.categories == (SensitiveInputCategory.STUDENT_ID,)
    assert result.redaction_count == 1


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("4111111111111111", "[REDACTED_PAYMENT_CARD]"),
        ("Card 5555 5555 5555 4444", "Card [REDACTED_PAYMENT_CARD]"),
        ("Card 3782-822463-10005", "Card [REDACTED_PAYMENT_CARD]"),
    ],
)
def test_redacts_recognized_luhn_valid_payment_cards(text: str, expected: str) -> None:
    result = redact_sensitive_input(text)

    assert result is not None
    assert result.redacted_text == expected
    assert result.categories == (SensitiveInputCategory.PAYMENT_CARD,)
    assert result.redaction_count == 1


@pytest.mark.parametrize(
    "text",
    [
        "Card 4111111111111112",
        "Card 1234567890123452",
        "Card 41111111111",
        "Card 4111 1111 1111 1111 2222",
        "Card X4111111111111111",
        "Card 4111111111111111X",
    ],
)
def test_does_not_redact_invalid_or_unrecognized_payment_cards(text: str) -> None:
    assert redact_sensitive_input(text) is None


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("123-45-6789", "[REDACTED_SSN]"),
        ("SSN-123-45-6789", "SSN-[REDACTED_SSN]"),
        ("SSN: 123456789", "SSN: [REDACTED_SSN]"),
        ("SSN, 123456789", "SSN, [REDACTED_SSN]"),
        ("SSN; 123456789", "SSN; [REDACTED_SSN]"),
        ("SSN / 123456789", "SSN / [REDACTED_SSN]"),
        ("123456789 might be the SSN", "[REDACTED_SSN] might be the SSN"),
        (
            "social security number for applicant maybe 123 45 6789",
            "social security number for applicant maybe [REDACTED_SSN]",
        ),
    ],
)
def test_redacts_structurally_valid_ssns(text: str, expected: str) -> None:
    result = redact_sensitive_input(text)

    assert result is not None
    assert result.redacted_text == expected
    assert result.categories == (SensitiveInputCategory.SSN,)
    assert result.redaction_count == 1


@pytest.mark.parametrize(
    "text",
    [
        "Reference 123456789",
        "Reference 123 45 6789",
        "SSN 000-12-3456",
        "SSN 666-12-3456",
        "SSN 900-12-3456",
        "SSN 123-00-3456",
        "SSN 123-12-0000",
        "SSN 078-05-1120",
        "SSN 219-09-9999",
        "SSN 457-55-5462",
        "Ansbach 011-49-9802-83-2817",
        "Brussels (Benelux) 011-32-6575-7426",
        "Grafenwoehr 011-49-9641-70-569-4803",
        "Hohenfels 011-49-9472-708-2259",
        "Vicenza 011-39-444-71-4820",
        "Phone 011 82 123 45 6789",
        "Reference 123-45-6789-12",
    ],
)
def test_does_not_redact_ambiguous_or_invalid_ssns(text: str) -> None:
    assert redact_sensitive_input(text) is None


def test_ssn_cue_qualifies_all_valid_candidates_in_the_chat_message() -> None:
    result = redact_sensitive_input("SSN 123456789 and reference 234567890")

    assert result is not None
    assert result.redacted_text == ("SSN [REDACTED_SSN] and reference [REDACTED_SSN]")
    assert result.categories == (SensitiveInputCategory.SSN,)
    assert result.redaction_count == 2


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("ITIN: 912-90-3456", "ITIN: [REDACTED_ITIN]"),
        ("ITIN, 912-90-3456", "ITIN, [REDACTED_ITIN]"),
        (
            "individual taxpayer identification number is 912-70-3456",
            "individual taxpayer identification number is [REDACTED_ITIN]",
        ),
    ],
)
def test_redacts_context_qualified_itins(text: str, expected: str) -> None:
    result = redact_sensitive_input(text)

    assert result is not None
    assert result.redacted_text == expected
    assert result.categories == (SensitiveInputCategory.ITIN,)
    assert result.redaction_count == 1


@pytest.mark.parametrize(
    "text",
    [
        "Reference 912-90-3456",
        "ITIN / 912-90-3456",
        "ITIN 912-69-3456",
        "ITIN 912-89-3456",
        "ITIN 912-93-3456",
    ],
)
def test_does_not_redact_ambiguous_or_invalid_itins(text: str) -> None:
    assert redact_sensitive_input(text) is None


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Routing number: 021000021", "Routing number: [REDACTED_BANK_ROUTING_NUMBER]"),
        ("Routing number, 021000021", "Routing number, [REDACTED_BANK_ROUTING_NUMBER]"),
        ("ABA (021000021)", "ABA ([REDACTED_BANK_ROUTING_NUMBER])"),
    ],
)
def test_redacts_context_qualified_aba_routing_numbers(text: str, expected: str) -> None:
    result = redact_sensitive_input(text)

    assert result is not None
    assert result.redacted_text == expected
    assert result.categories == (SensitiveInputCategory.BANK_ROUTING_NUMBER,)
    assert result.redaction_count == 1


@pytest.mark.parametrize(
    "text",
    [
        "Reference 021000021",
        "Routing number / 021000021",
        "| Routing/ABA#: | | 221970443 |",
        "Routing number: 123456789",
        "Routing number: 021000022",
    ],
)
def test_does_not_redact_ambiguous_or_invalid_aba_routing_numbers(text: str) -> None:
    assert redact_sensitive_input(text) is None


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("DOB: 01/15/2000", "DOB: [REDACTED_DATE_OF_BIRTH]"),
        ("DOB: 02/29/2000", "DOB: [REDACTED_DATE_OF_BIRTH]"),
        ("date of birth is 01-15-2000", "date of birth is [REDACTED_DATE_OF_BIRTH]"),
        ("birth date (2000-01-15)", "birth date ([REDACTED_DATE_OF_BIRTH])"),
        ("birthdate, January 15, 2000", "birthdate, [REDACTED_DATE_OF_BIRTH]"),
        ("DOB: Jan 15, 2000", "DOB: [REDACTED_DATE_OF_BIRTH]"),
        ("date of birth: 15 January 2000", "date of birth: [REDACTED_DATE_OF_BIRTH]"),
        ("DOB: 15 Jan 2000", "DOB: [REDACTED_DATE_OF_BIRTH]"),
        ("DOB; 01/15/2000", "DOB; [REDACTED_DATE_OF_BIRTH]"),
        ("DOB / 01/15/2000", "DOB / [REDACTED_DATE_OF_BIRTH]"),
        ("| DOB | 01/15/2000 |", "| DOB | [REDACTED_DATE_OF_BIRTH] |"),
        (
            "Students born after 01/15/2000 follow a different policy.",
            "Students born after [REDACTED_DATE_OF_BIRTH] follow a different policy.",
        ),
        ("January 15, 2000 is when I was born", "[REDACTED_DATE_OF_BIRTH] is when I was born"),
        ("i ws born january 15 2000", "i ws born [REDACTED_DATE_OF_BIRTH]"),
        ("data of birth maybe 01/15/2000", "data of birth maybe [REDACTED_DATE_OF_BIRTH]"),
        (
            "Date of birth for this example is 01/15/2000",
            "Date of birth for this example is [REDACTED_DATE_OF_BIRTH]",
        ),
    ],
)
def test_redacts_context_qualified_dates_of_birth(text: str, expected: str) -> None:
    result = redact_sensitive_input(text)

    assert result is not None
    assert result.redacted_text == expected
    assert result.categories == (SensitiveInputCategory.DATE_OF_BIRTH,)
    assert result.redaction_count == 1


@pytest.mark.parametrize(
    "text",
    [
        "The appointment is on 01/15/2000.",
        "Birthday celebration: January 15, 2000",
        "DOB: 02/30/2000",
        "DOB: 02/29/2001",
        "DOB: 01/15/1899",
        "DOB: 01/15/3000",
        "DOB: 1/15/2000",
        "DOB: 01/15/00",
        "DOB: 15/01/2000",
        "DOB: 01/15/2000/123",
        "DOB: 2000-01-15-12",
    ],
)
def test_does_not_redact_unlabelled_ambiguous_or_invalid_dates(text: str) -> None:
    assert redact_sensitive_input(text) is None


def test_birth_cue_qualifies_all_valid_dates_in_the_chat_message() -> None:
    result = redact_sensitive_input("DOB: 01/15/2000 and appointment 02/20/2026")

    assert result is not None
    assert result.redacted_text == (
        "DOB: [REDACTED_DATE_OF_BIRTH] and appointment [REDACTED_DATE_OF_BIRTH]"
    )
    assert result.categories == (SensitiveInputCategory.DATE_OF_BIRTH,)
    assert result.redaction_count == 2


def test_redacts_mixed_sensitive_values() -> None:
    result = redact_sensitive_input(
        "Student DU123456; SSN 123-45-6789; ITIN: 912-90-3456; "
        "card 4111 1111 1111 1111; routing number: 021000021; "
        "DOB: 01/15/2000."
    )

    assert result is not None
    assert result.redacted_text == (
        "Student [REDACTED_STUDENT_ID]; SSN [REDACTED_SSN]; "
        "ITIN: [REDACTED_ITIN]; card [REDACTED_PAYMENT_CARD]; "
        "routing number: [REDACTED_BANK_ROUTING_NUMBER]; "
        "DOB: [REDACTED_DATE_OF_BIRTH]."
    )
    assert result.categories == (
        SensitiveInputCategory.PAYMENT_CARD,
        SensitiveInputCategory.ITIN,
        SensitiveInputCategory.SSN,
        SensitiveInputCategory.BANK_ROUTING_NUMBER,
        SensitiveInputCategory.STUDENT_ID,
        SensitiveInputCategory.DATE_OF_BIRTH,
    )
    assert result.redaction_count == 6


def test_reports_one_category_for_multiple_redactions() -> None:
    result = redact_sensitive_input("Compare DU123456 with DU234567 and DU654321.")

    assert result is not None
    assert result.redacted_text == (
        "Compare [REDACTED_STUDENT_ID] with [REDACTED_STUDENT_ID] and [REDACTED_STUDENT_ID]."
    )
    assert result.categories == (SensitiveInputCategory.STUDENT_ID,)
    assert result.redaction_count == 3


def test_allows_canonical_format_variants_known_from_trusted_content() -> None:
    allowed_fingerprints = collect_sensitive_input_fingerprints(
        "Student du123456; SSN 123-45-6789; ITIN: 912-90-3456; "
        "card 4111111111111111; routing number: 021000021."
    )

    result = redact_sensitive_input(
        "Student DU123456; SSN, 123456789; ITIN 912-90-3456; "
        "card 4111-1111-1111-1111; ABA 021000021.",
        allowed_fingerprints=allowed_fingerprints,
    )

    assert result is None


def test_trusted_content_fingerprints_keep_local_ssn_context() -> None:
    assert (
        collect_sensitive_input_fingerprints(
            "SSN guidance appears here, while an unrelated reference 234567890 appears later."
        )
        == frozenset()
    )


def test_dates_of_birth_cannot_be_allowlisted() -> None:
    allowed_fingerprint = sha256(b"date_of_birth\0" + b"01/15/2000").hexdigest()

    result = redact_sensitive_input(
        "DOB: 01/15/2000", allowed_fingerprints=frozenset({allowed_fingerprint})
    )

    assert result is not None
    assert result.redacted_text == "DOB: [REDACTED_DATE_OF_BIRTH]"
    assert result.categories == (SensitiveInputCategory.DATE_OF_BIRTH,)
    assert result.redaction_count == 1


def test_redacts_unknown_values_while_preserving_known_values() -> None:
    allowed_fingerprints = collect_sensitive_input_fingerprints("Student DU123456")

    result = redact_sensitive_input(
        "Compare DU123456 with DU654321.", allowed_fingerprints=allowed_fingerprints
    )

    assert result is not None
    assert result.redacted_text == "Compare DU123456 with [REDACTED_STUDENT_ID]."
    assert result.categories == (SensitiveInputCategory.STUDENT_ID,)
    assert result.redaction_count == 1


def test_allowlist_fingerprints_are_category_specific() -> None:
    allowed_fingerprints = collect_sensitive_input_fingerprints("Routing number: 021200025")

    result = redact_sensitive_input("SSN: 021200025", allowed_fingerprints=allowed_fingerprints)

    assert result is not None
    assert result.redacted_text == "SSN: [REDACTED_SSN]"
    assert result.categories == (SensitiveInputCategory.SSN,)


def test_allowed_high_priority_match_is_not_reclassified() -> None:
    allowed_fingerprints = collect_sensitive_input_fingerprints("card 411-11-1111 0004")

    result = redact_sensitive_input(
        "SSN 411-11-1111 0004", allowed_fingerprints=allowed_fingerprints
    )

    assert result is None


@pytest.mark.parametrize(
    "text",
    [
        "Can I enter a student ID, SSN, ITIN, card, or routing number here?",
        "Use DUXXXXXX as the placeholder.",
        "DU12345",
        "DU1234567",
        "ADU123456",
        "DU123456A",
        "The appointment is on 04/29/2026.",
        "Email student@example.com or call 203-555-0123.",
    ],
)
def test_does_not_redact_non_matching_or_out_of_scope_text(text: str) -> None:
    assert redact_sensitive_input(text) is None
