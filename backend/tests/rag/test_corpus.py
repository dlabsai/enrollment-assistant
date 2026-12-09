from __future__ import annotations

import hashlib
import json
from datetime import UTC, datetime
from typing import TYPE_CHECKING

import pytest

from app.packs import PackError, load_pack
from app.rag import corpus
from app.rag.corpus import load_manifest_corpus, write_pack_rag_data

if TYPE_CHECKING:
    from pathlib import Path

_PUBLIC_ENTRY = """
[[documents]]
id = {id}
type = "website_page"
file = "{file}"
title = "{title}"
url = "https://example.test/{id}"
kind = "ifu"
revision = "Rev. 01"
effective_date = "2026-03-01"
reviewed = {reviewed}
"""

_INTERNAL_ENTRY = """
[[documents]]
id = {id}
type = "training_material"
file = "{file}"
title = "{title}"
source_path = "{source_path}"
kind = "internal_sales"
reviewed = true
"""


def _public(document_id: int, file: str, title: str, *, reviewed: bool = True) -> str:
    return _PUBLIC_ENTRY.format(
        id=document_id, file=file, title=title, reviewed=str(reviewed).lower()
    )


def _write_document(corpus_dir: Path, file: str, title: str, body: str = "Body text.") -> None:
    path = corpus_dir / file
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(f"# {title}\n\n{body}\n")


def _write_manifest(corpus_dir: Path, *entries: str) -> Path:
    corpus_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = corpus_dir / "manifest.toml"
    manifest_path.write_text("\n".join(entries))
    return manifest_path


def test_manifest_corpus_builds_public_and_internal_documents(tmp_path: Path) -> None:
    corpus_dir = tmp_path / "corpus"
    _write_document(corpus_dir, "public/purpose.md", "Intended Purpose")
    _write_document(corpus_dir, "public/draft.md", "Draft Section")
    _write_document(corpus_dir, "internal/faq.md", "Sales FAQ")
    manifest_path = _write_manifest(
        corpus_dir,
        _public(1001, "public/purpose.md", "Intended Purpose"),
        _public(1002, "public/draft.md", "Draft Section", reviewed=False),
        _INTERNAL_ENTRY.format(
            id=-4001, file="internal/faq.md", title="Sales FAQ", source_path="Sales/Sales FAQ.md"
        ),
    )

    public_documents, internal_documents = load_manifest_corpus(manifest_path)

    assert [document.id for document in public_documents] == ["1001"]
    public_document = public_documents[0]
    assert public_document.title == "Intended Purpose"
    assert public_document.url == "https://example.test/1001"
    assert public_document.markdown_content == "# Intended Purpose\n\nBody text.\n"
    assert public_document.updated == datetime(2026, 3, 1, tzinfo=UTC)
    assert public_document.excerpt == "Body text."

    assert [document.id for document in internal_documents] == ["-4001"]
    internal_document = internal_documents[0]
    assert internal_document.url == "training-materials://Sales/Sales%20FAQ.md"
    assert internal_document.source_path == "Sales/Sales FAQ.md"
    assert internal_document.file_name == "Sales FAQ.md"
    assert internal_document.file_extension == ".md"
    assert internal_document.updated is None
    assert (
        internal_document.content_hash
        == hashlib.sha256(internal_document.markdown_content.encode()).hexdigest()
    )


def test_adding_a_document_keeps_the_identity_of_existing_ones(tmp_path: Path) -> None:
    corpus_dir = tmp_path / "corpus"
    _write_document(corpus_dir, "public/beta.md", "Beta")
    manifest_path = _write_manifest(corpus_dir, _public(1001, "public/beta.md", "Beta"))
    before = {document.id: document.title for document in load_manifest_corpus(manifest_path)[0]}

    # The new file sorts before the existing one; ids come from the manifest, not the order.
    _write_document(corpus_dir, "public/alpha.md", "Alpha")
    manifest_path = _write_manifest(
        corpus_dir,
        _public(1002, "public/alpha.md", "Alpha"),
        _public(1001, "public/beta.md", "Beta"),
    )
    after = {document.id: document.title for document in load_manifest_corpus(manifest_path)[0]}

    assert before == {"1001": "Beta"}
    assert after == {"1001": "Beta", "1002": "Alpha"}


@pytest.mark.parametrize(
    ("entries", "message"),
    [
        (
            [_public(1001, "public/a.md", "A"), _public(1001, "public/b.md", "B")],
            "duplicate id: website_page:1001",
        ),
        ([_public(1001, "public/missing.md", "Missing")], "does not exist"),
        ([_public(1001, "public/a.md", "Another Title")], "must start with the heading"),
        ([_public(1001, "../outside.md", "Outside")], "does not exist"),
        (
            [
                _INTERNAL_ENTRY.format(
                    id=-4001, file="public/a.md", title="A", source_path="Sales/A.md"
                ).replace('source_path = "Sales/A.md"', 'url = "https://example.test/a"')
            ],
            "needs a source_path and no url",
        ),
    ],
)
def test_manifest_corpus_rejects_inconsistent_manifests(
    tmp_path: Path, entries: list[str], message: str
) -> None:
    corpus_dir = tmp_path / "corpus"
    _write_document(corpus_dir, "public/a.md", "A")
    _write_document(corpus_dir, "public/b.md", "B")
    _write_document(tmp_path, "outside.md", "Outside")
    manifest_path = _write_manifest(corpus_dir, *entries)

    with pytest.raises(PackError, match=message):
        load_manifest_corpus(manifest_path)


def test_manifest_corpus_rejects_documents_that_retrieval_would_truncate(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    corpus_dir = tmp_path / "corpus"
    _write_document(corpus_dir, "public/a.md", "A", body="word " * 200)
    manifest_path = _write_manifest(corpus_dir, _public(1001, "public/a.md", "A"))
    monkeypatch.setattr(corpus, "MAX_DOCUMENT_TOKENS", 50)

    with pytest.raises(PackError, match="split it into sections"):
        load_manifest_corpus(manifest_path)


def test_write_pack_rag_data_writes_every_source_file_for_a_manifest_pack(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    medtech = load_pack("medtech")
    monkeypatch.setattr(corpus, "get_pack", lambda: medtech)

    stats = write_pack_rag_data(output_dir=tmp_path)

    assert (stats.website_pages, stats.training_materials, stats.total_documents) == (13, 5, 18)
    assert len(json.loads((tmp_path / "website_pages.json").read_text())) == 13
    assert len(json.loads((tmp_path / "training_materials.json").read_text())) == 5
    for filename in (
        "website_programs.json",
        "catalog_pages.json",
        "catalog_programs.json",
        "catalog_courses.json",
    ):
        assert json.loads((tmp_path / filename).read_text()) == []


def test_write_pack_rag_data_generates_the_sample_corpus_for_the_default_pack(
    tmp_path: Path,
) -> None:
    stats = write_pack_rag_data(output_dir=tmp_path)

    assert stats.catalog_courses > 0
    assert stats.website_pages > 0
    assert len(json.loads((tmp_path / "catalog_courses.json").read_text())) == stats.catalog_courses
