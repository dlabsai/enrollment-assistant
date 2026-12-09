"""Knowledge-base source documents for the active pack.

The default pack generates the built-in sample corpus. Other packs, and any pack with
an overlay corpus, list their approved documents in a manifest: every document has a
stable id, so adding or removing a file never changes the identity of another one.
"""

from __future__ import annotations

import hashlib
import tomllib
from datetime import UTC, date, datetime
from typing import TYPE_CHECKING, Literal
from urllib.parse import quote

from pydantic import BaseModel, ConfigDict, ValidationError, model_validator

from app.packs import PackError, get_pack
from app.rag.demo_corpus.generate import DemoCorpusStats, write_demo_rag_data
from app.rag.json_io import save_models
from app.rag.models import (
    CatalogCourse,
    CatalogPage,
    CatalogProgram,
    TrainingMaterial,
    WebsitePage,
    WebsiteProgram,
)
from app.rag.utils import DATA_DIR
from app.tokens import count_tokens

if TYPE_CHECKING:
    from pathlib import Path

# retrieve_documents truncates longer documents, which would silently hide content.
MAX_DOCUMENT_TOKENS = 32_000
_INTERNAL_URL_SCHEME = "training-materials://"


class CorpusDocument(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    id: int
    # "website_page" documents are visible to everyone, "training_material" to staff only.
    type: Literal["website_page", "training_material"]
    file: str
    title: str
    # Public documents have a URL; internal documents have a path in the document tree.
    url: str | None = None
    source_path: str | None = None
    kind: str
    product: str | None = None
    revision: str | None = None
    language: str = "en"
    effective_date: date | None = None
    # Only reviewed documents are indexed.
    reviewed: bool = False

    @model_validator(mode="after")
    def _check_location(self) -> CorpusDocument:
        if self.type == "website_page" and (self.url is None or self.source_path is not None):
            raise ValueError(f"public document {self.id} needs a url and no source_path")
        if self.type == "training_material" and (self.source_path is None or self.url is not None):
            raise ValueError(f"internal document {self.id} needs a source_path and no url")
        return self


class CorpusManifest(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    documents: tuple[CorpusDocument, ...]

    @model_validator(mode="after")
    def _check_unique_identities(self) -> CorpusManifest:
        identities = {
            "id": [f"{document.type}:{document.id}" for document in self.documents],
            "file": [document.file for document in self.documents],
            "url": [document.url for document in self.documents if document.url],
            "source_path": [
                document.source_path for document in self.documents if document.source_path
            ],
        }
        for label, values in identities.items():
            duplicates = sorted({value for value in values if values.count(value) > 1})
            if duplicates:
                raise ValueError(f"duplicate {label}: {', '.join(duplicates)}")
        return self


def load_corpus_manifest(manifest_path: Path) -> CorpusManifest:
    try:
        with manifest_path.open("rb") as file:
            return CorpusManifest.model_validate(tomllib.load(file))
    except FileNotFoundError as error:
        raise PackError(f"Corpus manifest {manifest_path} does not exist") from error
    except (tomllib.TOMLDecodeError, ValidationError) as error:
        raise PackError(f"Corpus manifest {manifest_path} is invalid: {error}") from error


def _read_document(manifest_path: Path, document: CorpusDocument) -> str:
    corpus_dir = manifest_path.parent.resolve()
    path = (corpus_dir / document.file).resolve()
    if not path.is_relative_to(corpus_dir) or not path.is_file():
        raise PackError(f"Corpus file {document.file} listed in {manifest_path} does not exist")

    markdown = path.read_text(encoding="utf-8").strip() + "\n"
    heading = next((line for line in markdown.splitlines() if line.startswith("# ")), None)
    if heading is None or heading.removeprefix("# ").strip() != document.title:
        raise PackError(
            f"Corpus file {document.file} must start with the heading '# {document.title}'"
        )
    token_count = count_tokens(markdown)
    if token_count > MAX_DOCUMENT_TOKENS:
        raise PackError(
            f"Corpus file {document.file} has {token_count} tokens; split it into sections "
            f"of at most {MAX_DOCUMENT_TOKENS} tokens"
        )
    return markdown


def _excerpt(markdown: str) -> str | None:
    for block in markdown.split("\n\n"):
        stripped = block.strip()
        if stripped and not stripped.startswith(("#", "**", "|", ">", "-")):
            return stripped.replace("\n", " ")[:500]
    return None


def _timestamp(document: CorpusDocument) -> datetime | None:
    # The manifest date, not the file's modification time, marks a document as updated.
    if document.effective_date is None:
        return None
    return datetime(
        document.effective_date.year,
        document.effective_date.month,
        document.effective_date.day,
        tzinfo=UTC,
    )


def load_manifest_corpus(manifest_path: Path) -> tuple[list[WebsitePage], list[TrainingMaterial]]:
    """Return the reviewed documents of a corpus manifest as knowledge-base source models."""
    public_documents: list[WebsitePage] = []
    internal_documents: list[TrainingMaterial] = []

    for document in load_corpus_manifest(manifest_path).documents:
        if not document.reviewed:
            continue
        markdown = _read_document(manifest_path, document)
        timestamp = _timestamp(document)
        if document.type == "website_page":
            assert document.url is not None
            public_documents.append(
                WebsitePage(
                    id=str(document.id),
                    title=document.title,
                    url=document.url,
                    markdown_content=markdown,
                    created=timestamp,
                    updated=timestamp,
                    excerpt=_excerpt(markdown),
                )
            )
        else:
            assert document.source_path is not None
            file_name = document.source_path.rsplit("/", maxsplit=1)[-1]
            internal_documents.append(
                TrainingMaterial(
                    id=str(document.id),
                    title=document.title,
                    url=_INTERNAL_URL_SCHEME + quote(document.source_path, safe="/"),
                    markdown_content=markdown,
                    created=timestamp,
                    updated=timestamp,
                    source_path=document.source_path,
                    file_name=file_name,
                    file_extension="." + file_name.rsplit(".", maxsplit=1)[-1].lower()
                    if "." in file_name
                    else "",
                    content_hash=hashlib.sha256(markdown.encode("utf-8")).hexdigest(),
                )
            )

    return public_documents, internal_documents


def write_pack_rag_data(*, output_dir: Path = DATA_DIR) -> DemoCorpusStats:
    """Write the active pack's corpus to the knowledge-base source files."""
    manifest_path = get_pack().corpus_manifest_path
    if manifest_path is None:
        return write_demo_rag_data(output_dir=output_dir)

    public_documents, internal_documents = load_manifest_corpus(manifest_path)
    output_dir.mkdir(parents=True, exist_ok=True)
    save_models(output_dir / "website_pages.json", public_documents)
    save_models(output_dir / "training_materials.json", internal_documents)
    # The build reads every source file, so the unused ones must exist and be empty.
    save_models(output_dir / "website_programs.json", list[WebsiteProgram]())
    save_models(output_dir / "catalog_pages.json", list[CatalogPage]())
    save_models(output_dir / "catalog_programs.json", list[CatalogProgram]())
    save_models(output_dir / "catalog_courses.json", list[CatalogCourse]())

    return DemoCorpusStats(
        website_pages=len(public_documents),
        website_programs=0,
        catalog_pages=0,
        catalog_programs=0,
        catalog_courses=0,
        training_materials=len(internal_documents),
    )
