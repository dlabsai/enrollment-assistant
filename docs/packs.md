# Packs

A pack adapts the assistant to one domain without forking the code. It is a data-only directory under `backend/app/packs/<pack_id>/`, selected per deployment with the `PACK` setting.

| Pack | What it is |
| --- | --- |
| `higher_ed` (default) | The original university enrollment assistant. |
| `medtech` | A product-information assistant for a fictional medical-device manufacturer. See `backend/app/packs/medtech/README.md`. |

## What a pack contains

| File | Purpose |
| --- | --- |
| `pack.toml` | Manifest: id, name, version, templates directory, canned blocked reply, tools, corpus, eval settings, URL guardrail settings. |
| `profile.toml` | Optional flat table of strings, available in prompt templates as `{{ profile.<key> }}`. |
| `templates/` | Prompt templates with the same file names as `backend/app/chat/templates/`. |
| `corpus/manifest.toml` and Markdown files | The approved documents to index, when the pack uses a manifest corpus. |
| `evals/*.json` | Eval cases for the chatbot and guardrails suites. |

`pack.toml` settings:

- `templates_dir`: relative to the pack directory, `templates` by default. `higher_ed` points at `backend/app/chat/templates/`, so nothing moved.
- `guardrails_blocked_message`: shown instead of an answer that guardrails rejected on every attempt. It may refer to profile values as `{key}`. The `GUARDRAILS_BLOCKED_MESSAGE` setting overrides it.
- `[tools]`: `public` and `internal` list the registered chat tools shown to the model, in order. `descriptions` replaces a tool's docstring for the model; `internal_descriptions` does the same for internal conversations only.
- `[corpus]`:
  - `source`: `demo_university` generates the built-in sample corpus; `manifest` indexes the documents listed in `manifest`.
  - `internal_documents_url_prefix`: internal documents have no public URL; links to them are shown under this prefix.
- `[evals]`:
  - `assistant_label` and `organization_name`: how the eval judges refer to the assistant and its organisation.
  - `chatbot_cases` and `guardrails_cases`: JSON files with the pack's eval cases. Without them the built-in higher-education cases are used.
- `[url_guardrails]`:
  - `relative_url_base`: origin used to resolve relative links in a response.
  - `ban_blog_urls`: reject links whose path contains `/blog`.
  - `public_allowed_urls` and `internal_allowed_urls`: links the prompts may use even when no indexed document contains them.
  - `public_allowed_profile_keys` and `internal_allowed_profile_keys`: profile keys whose values (URLs or e-mail addresses) are allowed as well.
  - Changes to the allowed links take effect at the next knowledge-base build.

Tool names come from the registry in `backend/app/chat/tools/__init__.py`. Packs cannot add Python code.

## Organisation variables

- A template that uses an unknown `profile` key fails to render. A typo or a missing value cannot silently change a prompt.
- The `higher_ed` templates still contain the institution details as literal text.

## Corpus manifest

A manifest corpus lists every document explicitly, so adding or removing a file never changes the identity of another one. The manifest doubles as the register of approved documents.

```toml
[[documents]]
id = 1001                    # stable integer, unique per type
type = "website_page"        # visible to everyone
file = "public/ifu-01-intended-purpose.md"
title = "..."                # must equal the file's first-level heading
url = "https://example.com/ifu/intended-purpose"
kind = "ifu"
revision = "Rev. 04"
effective_date = "2026-03-01"
reviewed = true              # only reviewed documents are indexed

[[documents]]
id = -4001
type = "training_material"   # visible to staff only
file = "internal/sales/objection-handling.md"
source_path = "Sales/Objection handling.md"   # path in the internal document tree
title = "..."
kind = "internal_sales"
reviewed = true
```

- The six existing source types stay. A manifest corpus uses `website_page` for public documents and `training_material` for internal ones.
- A document longer than 32,000 tokens is rejected, because document retrieval would truncate it. Split long documents by section.
- Generated source files go to `backend/app/rag/data/<pack_id>/` (untracked), or to `RAG_DATA_DIR` when set. The default pack keeps `backend/app/rag/data/`.

## Overlay for one deployment

Set `PACK_OVERLAY_DIR` to a private directory outside the repository to adapt a pack to one customer or prospect:

| Overlay file | Effect |
| --- | --- |
| `profile.toml` | Overrides or adds organisation variables. |
| `corpus/manifest.toml` and its files | Replaces the pack's corpus. |
| The files named in `[evals]` | Replace the pack's eval cases. |

## Checking a pack

```bash
cd backend
uv run -m app.packs.check          # the active pack, including its overlay
uv run -m app.packs.check --all    # every pack in the repository
```

The check verifies that the pack provides every template the default pack has, that each template and the blocked reply render with the pack's profile, that the tool names exist, that the allowed links are valid, and that the corpus manifest and the eval cases load.

## One pack per database

Prompt versions saved in the Instructions editor override the templates on disk, and the knowledge base, compliance instructions and eval cases live in the database. The first pack that uses a database is recorded in the `deployment_meta` table. Starting the application or building the knowledge base with a different pack fails with a message that names both packs. Use a separate database for each pack.

## Starting another pack locally

```bash
# a separate database, then from backend/ with PACK and POSTGRES_DB set:
uv run alembic upgrade head
uv run -m app.packs.check
uv run -m app.rag.cli sync
```
