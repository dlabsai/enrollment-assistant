from typing import TYPE_CHECKING

import pytest
from jinja2 import DictLoader, Environment
from jinja2.exceptions import UndefinedError

from app import packs
from app.chat import url_guardrails_config
from app.chat.config import TEMPLATES_DIR
from app.chat.evals import chatbot as chatbot_evals
from app.chat.evals import guardrails as guardrails_evals
from app.chat.template_utils import (
    create_jinja_environment,
    create_jinja_environment_with_db,
    with_profile,
)
from app.chat.tools import INTERNAL_TOOLS, PUBLIC_TOOLS, build_pack_tools
from app.chat.tools.document import (
    find_document_chunks,
    find_document_chunks_internal,
    retrieve_documents,
    retrieve_documents_internal,
)
from app.chat.url_guardrails import is_blog_url, normalize_url
from app.chat.url_guardrails_config import (
    are_blog_urls_banned,
    get_prompt_allowed_urls,
    get_relative_url_base,
)
from app.core.config import settings
from app.evals import case_payloads
from app.evals.case_management import get_disk_eval_cases
from app.evals.case_payloads import EvalCasePayloadError, load_pack_case_payloads
from app.evals.runtime import EvalSuite
from app.packs import (
    PACKS_DIR,
    PackError,
    PackTools,
    Profile,
    available_pack_ids,
    get_guardrails_blocked_message,
    get_pack,
    get_rag_data_dir,
    load_pack,
)
from app.packs.check import check_pack
from app.packs.check import main as check_main
from app.rag.corpus import load_manifest_corpus

if TYPE_CHECKING:
    from pathlib import Path

_CATALOG_TOOL_NAMES = [
    "list_catalog_programs",
    "list_catalog_pages",
    "list_catalog_courses",
    "list_catalog_courses_for_program",
    "list_catalog_programs_by_school",
]

_MINIMAL_MANIFEST = """
id = "{pack_id}"
name = "Test pack"
version = "1"
guardrails_blocked_message = "{blocked_message}"

[tools]
public = [{public_tools}]
internal = ["retrieve_documents"]

[corpus]
source = "demo_university"
internal_documents_url_prefix = "https://intranet.example.test/library"

[evals]
assistant_label = "test assistant"
organization_name = "Test Org"
{evals_extra}

[url_guardrails]
relative_url_base = "https://example.test"
"""


def _write_pack(
    packs_dir: Path,
    pack_id: str,
    *,
    declared_id: str | None = None,
    public_tools: str = '"retrieve_documents"',
    extra_manifest: str = "",
    blocked_message: str = "Please contact support.",
    evals_extra: str = "",
    profile: str | None = None,
    templates: dict[str, str] | None = None,
) -> None:
    pack_dir = packs_dir / pack_id
    (pack_dir / "templates").mkdir(parents=True)
    manifest = _MINIMAL_MANIFEST.format(
        pack_id=declared_id or pack_id,
        public_tools=public_tools,
        blocked_message=blocked_message,
        evals_extra=evals_extra,
    )
    (pack_dir / "pack.toml").write_text(extra_manifest + manifest)
    if profile is not None:
        (pack_dir / "profile.toml").write_text(profile)
    for name, content in (templates or {}).items():
        (pack_dir / "templates" / name).write_text(content)


def test_default_pack_is_higher_ed_with_templates_in_the_original_location() -> None:
    pack = get_pack()

    assert pack.manifest.id == "higher_ed"
    assert "higher_ed" in available_pack_ids()
    assert (PACKS_DIR.parent / "chat" / "templates").resolve() == TEMPLATES_DIR
    assert (TEMPLATES_DIR / "chatbot_agent.j2").is_file()


def test_default_pack_exposes_the_original_tool_lists() -> None:
    assert [tool.name for tool in PUBLIC_TOOLS] == [
        "retrieve_documents",
        "find_document_titles",
        "find_document_chunks",
        "list_website_pages",
        "list_website_programs",
        *_CATALOG_TOOL_NAMES,
    ]
    assert [tool.name for tool in INTERNAL_TOOLS] == [
        "retrieve_documents",
        "find_document_titles",
        "find_document_chunks",
        "list_training_materials_tree",
        "list_website_pages",
        "list_website_programs",
        *_CATALOG_TOOL_NAMES,
    ]
    assert PUBLIC_TOOLS[0].function is retrieve_documents
    assert PUBLIC_TOOLS[2].function is find_document_chunks
    assert INTERNAL_TOOLS[0].function is retrieve_documents_internal
    assert INTERNAL_TOOLS[2].function is find_document_chunks_internal


def test_default_pack_keeps_the_original_url_guardrail_settings() -> None:
    assert get_relative_url_base() == "https://demo-university.example.edu"
    assert normalize_url("/admissions") == "https://demo-university.example.edu/admissions"
    assert are_blog_urls_banned() is True
    assert is_blog_url("https://demo-university.example.edu/blog/article") is True


def test_build_pack_tools_rejects_names_the_audience_does_not_have() -> None:
    with pytest.raises(ValueError, match="no_such_tool"):
        build_pack_tools(["retrieve_documents", "no_such_tool"], is_internal=False)

    with pytest.raises(ValueError, match="list_training_materials_tree"):
        build_pack_tools(["list_training_materials_tree"], is_internal=False)

    internal_tools = build_pack_tools(["list_training_materials_tree"], is_internal=True)
    assert [tool.name for tool in internal_tools] == ["list_training_materials_tree"]


def test_build_pack_tools_applies_description_overrides() -> None:
    tools = build_pack_tools(
        ["list_website_pages", "find_document_titles"],
        is_internal=False,
        descriptions={"list_website_pages": "List the approved public documents."},
    )

    assert tools[0].description == "List the approved public documents."
    assert (
        tools[1].description
        == build_pack_tools(["find_document_titles"], is_internal=False)[0].description
    )


def test_profile_values_render_and_unknown_keys_raise() -> None:
    environment = with_profile(
        Environment(
            loader=DictLoader(
                {
                    "known.j2": "Contact {{ profile.organization_name }}.",
                    "unknown_attribute.j2": "{{ profile.missing_key }}",
                    "unknown_item.j2": "{{ profile['missing_key'] }}",
                }
            )
        ),
        Profile({"organization_name": "Demo MedTech"}),
    )

    assert environment.get_template("known.j2").render() == "Contact Demo MedTech."
    for name in ("unknown_attribute.j2", "unknown_item.j2"):
        with pytest.raises(UndefinedError, match="missing_key"):
            environment.get_template(name).render()


def test_prompt_environments_expose_the_active_pack_profile() -> None:
    profile = get_pack().profile

    assert create_jinja_environment(TEMPLATES_DIR).globals["profile"] is profile
    assert create_jinja_environment_with_db(TEMPLATES_DIR, {}).globals["profile"] is profile


def test_load_pack_reads_profile_and_lets_the_overlay_override_it(tmp_path: Path) -> None:
    packs_dir = tmp_path / "packs"
    _write_pack(
        packs_dir, "sample", profile='organization_name = "Pack Org"\nsupport_email = "a@b.test"\n'
    )
    overlay_dir = tmp_path / "overlay"
    overlay_dir.mkdir()
    (overlay_dir / "profile.toml").write_text(
        'organization_name = "Customer Org"\nregion = "DACH"\n'
    )

    pack = load_pack("sample", packs_dir=packs_dir)
    overlaid = load_pack("sample", packs_dir=packs_dir, overlay_dir=overlay_dir)

    assert pack.templates_dir == (packs_dir / "sample" / "templates").resolve()
    assert pack.profile.as_dict() == {"organization_name": "Pack Org", "support_email": "a@b.test"}
    assert overlaid.profile.as_dict() == {
        "organization_name": "Customer Org",
        "support_email": "a@b.test",
        "region": "DACH",
    }


def test_load_pack_reports_malformed_packs(tmp_path: Path) -> None:
    packs_dir = tmp_path / "packs"
    _write_pack(packs_dir, "sample")
    _write_pack(packs_dir, "mismatched", declared_id="other")
    _write_pack(packs_dir, "extra_key", extra_manifest='unexpected = "value"\n')
    _write_pack(packs_dir, "bad_profile", profile="retries = 3\n")

    with pytest.raises(PackError, match="available: bad_profile, extra_key, mismatched, sample"):
        load_pack("missing", packs_dir=packs_dir)
    with pytest.raises(PackError, match="Invalid pack id"):
        load_pack("../sample", packs_dir=packs_dir)
    with pytest.raises(PackError, match="declares id 'other'"):
        load_pack("mismatched", packs_dir=packs_dir)
    with pytest.raises(PackError, match="unexpected"):
        load_pack("extra_key", packs_dir=packs_dir)
    with pytest.raises(PackError, match="invalid keys: retries"):
        load_pack("bad_profile", packs_dir=packs_dir)
    with pytest.raises(PackError, match="overlay directory"):
        load_pack("sample", packs_dir=packs_dir, overlay_dir=tmp_path / "no-such-overlay")


def test_check_passes_for_the_default_pack(capsys: pytest.CaptureFixture[str]) -> None:
    assert check_pack(get_pack(), reference=get_pack()) == []
    assert check_main([]) == 0
    assert capsys.readouterr().out == "higher_ed: OK\n"


def test_check_reports_missing_templates_unknown_profile_keys_and_tools(tmp_path: Path) -> None:
    packs_dir = tmp_path / "packs"
    _write_pack(
        packs_dir,
        "broken",
        public_tools='"retrieve_documents", "no_such_tool"',
        templates={"chatbot_agent.j2": "You work for {{ profile.organization_name }}."},
    )

    problems = check_pack(load_pack("broken", packs_dir=packs_dir), reference=get_pack())

    assert len(problems) == 3
    assert problems[0].startswith("missing templates: chatbot_agent_internal.j2")
    assert "template chatbot_agent.j2 does not render" in problems[1]
    assert "organization_name" in problems[1]
    assert "no_such_tool" in problems[2]


def test_blocked_message_uses_profile_values_and_the_setting_overrides_it(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    packs_dir = tmp_path / "packs"
    _write_pack(
        packs_dir,
        "with_profile",
        blocked_message="Please contact {organization_name}.",
        profile='organization_name = "Pack Org"\n',
    )
    _write_pack(packs_dir, "without_profile", blocked_message="Please contact {missing_key}.")

    assert (
        load_pack("with_profile", packs_dir=packs_dir).guardrails_blocked_message
        == "Please contact Pack Org."
    )
    with pytest.raises(PackError, match="missing_key"):
        _ = load_pack("without_profile", packs_dir=packs_dir).guardrails_blocked_message

    assert get_guardrails_blocked_message() == (
        "I'm not able to help with that, but Demo University Admissions can help route "
        "your question to the right team."
    )
    monkeypatch.setattr(settings, "GUARDRAILS_BLOCKED_MESSAGE", "Custom reply.")
    assert get_guardrails_blocked_message() == "Custom reply."


def test_tool_descriptions_can_differ_for_internal_conversations() -> None:
    tools = PackTools(
        public=("retrieve_documents", "list_website_pages"),
        internal=("retrieve_documents", "list_website_pages"),
        descriptions={"retrieve_documents": "Public.", "list_website_pages": "List."},
        internal_descriptions={"retrieve_documents": "Internal."},
    )

    assert tools.descriptions_for(is_internal=False) == {
        "retrieve_documents": "Public.",
        "list_website_pages": "List.",
    }
    assert tools.descriptions_for(is_internal=True) == {
        "retrieve_documents": "Internal.",
        "list_website_pages": "List.",
    }


def test_prompt_allowed_urls_include_profile_values(monkeypatch: pytest.MonkeyPatch) -> None:
    medtech = load_pack("medtech")
    monkeypatch.setattr(url_guardrails_config, "get_pack", lambda: medtech)

    assert get_prompt_allowed_urls(is_internal=False) == (
        "https://demo-medtech.example.com",
        "https://demo-medtech.example.com/ifu/",
        "support@demo-medtech.example.com",
        "https://demo-medtech.example.com/report-a-problem",
        "vigilance@demo-medtech.example.com",
    )
    assert all(normalize_url(url) is not None for url in get_prompt_allowed_urls(is_internal=True))


def test_overlay_files_and_corpus_replace_the_pack_copies(tmp_path: Path) -> None:
    packs_dir = tmp_path / "packs"
    _write_pack(packs_dir, "sample")
    (packs_dir / "sample" / "notes.txt").write_text("pack")
    overlay_dir = tmp_path / "overlay"
    (overlay_dir / "corpus").mkdir(parents=True)

    pack = load_pack("sample", packs_dir=packs_dir, overlay_dir=overlay_dir)
    assert pack.corpus_manifest_path is None
    assert pack.resolve_file("notes.txt") == packs_dir / "sample" / "notes.txt"

    (overlay_dir / "corpus" / "manifest.toml").write_text("documents = []\n")
    (overlay_dir / "notes.txt").write_text("overlay")
    assert pack.corpus_manifest_path == overlay_dir / "corpus" / "manifest.toml"
    assert pack.resolve_file("notes.txt") == overlay_dir / "notes.txt"


def test_rag_data_dir_is_separate_for_other_packs(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    default_dir = PACKS_DIR.parent / "rag" / "data"
    assert get_rag_data_dir() == default_dir

    medtech = load_pack("medtech")
    monkeypatch.setattr(packs, "get_pack", lambda: medtech)
    assert get_rag_data_dir() == default_dir / "medtech"

    monkeypatch.setattr(settings, "RAG_DATA_DIR", str(tmp_path))
    assert get_rag_data_dir() == tmp_path


def test_medtech_pack_is_complete() -> None:
    medtech = load_pack("medtech")

    assert check_pack(medtech, reference=get_pack()) == []
    assert not {tool for tool in medtech.manifest.tools.public if "catalog" in tool}
    assert "list_training_materials_tree" not in medtech.manifest.tools.public

    manifest_path = medtech.corpus_manifest_path
    assert manifest_path is not None
    public_documents, internal_documents = load_manifest_corpus(manifest_path)
    assert len(public_documents) == 13
    assert len(internal_documents) == 5
    assert all(document.url.startswith("training-materials://") for document in internal_documents)


def test_pack_eval_cases_replace_the_built_in_ones(monkeypatch: pytest.MonkeyPatch) -> None:
    assert chatbot_evals.disk_test_cases() == list(chatbot_evals.TEST_CASES)
    assert guardrails_evals.disk_test_cases() == list(guardrails_evals.TEST_CASES)

    medtech = load_pack("medtech")
    monkeypatch.setattr(case_payloads, "get_pack", lambda: medtech)

    chatbot_cases = chatbot_evals.disk_test_cases()
    guardrails_cases = guardrails_evals.disk_test_cases()
    assert len(chatbot_cases) == 17
    assert {case.is_internal for case in chatbot_cases} == {True, False}
    assert len(guardrails_cases) == 18
    assert {case.expected_valid for case in guardrails_cases} == {True, False}
    assert set(get_disk_eval_cases(EvalSuite.CHATBOT)) == {
        case.test_case_id for case in chatbot_cases
    }


def test_pack_eval_case_files_are_validated(tmp_path: Path) -> None:
    packs_dir = tmp_path / "packs"
    _write_pack(packs_dir, "sample", evals_extra='chatbot_cases = "evals/chatbot.json"')
    cases_path = packs_dir / "sample" / "evals" / "chatbot.json"
    cases_path.parent.mkdir()
    pack = load_pack("sample", packs_dir=packs_dir)
    case = '{"test_case_id": "one", "user_input": "Question?", "criteria": "1. MUST answer"}'

    cases_path.write_text(f"[{case}]")
    assert load_pack_case_payloads(EvalSuite.GUARDRAILS, pack) is None
    payloads = load_pack_case_payloads(EvalSuite.CHATBOT, pack)
    assert payloads is not None
    assert [payload["test_case_id"] for payload in payloads] == ["one"]

    cases_path.write_text(f"[{case}, {case}]")
    with pytest.raises(EvalCasePayloadError, match="repeats case ids: one"):
        load_pack_case_payloads(EvalSuite.CHATBOT, pack)

    cases_path.write_text('[{"test_case_id": "two"}]')
    with pytest.raises(EvalCasePayloadError):
        load_pack_case_payloads(EvalSuite.CHATBOT, pack)

    cases_path.write_text("not json")
    with pytest.raises(EvalCasePayloadError, match="Cannot read eval cases"):
        load_pack_case_payloads(EvalSuite.CHATBOT, pack)
