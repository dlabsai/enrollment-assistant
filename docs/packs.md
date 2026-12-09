# Packs

A pack adapts the assistant to one domain without forking the code. It is a data-only directory under `backend/app/packs/<pack_id>/`, selected per deployment with the `PACK` setting. The default `higher_ed` pack describes the original university enrollment assistant.

## What a pack contains

| File | Purpose |
| --- | --- |
| `pack.toml` | Manifest: id, name, version, templates directory, tools, URL guardrail settings. |
| `profile.toml` | Optional flat table of strings, available in prompt templates as `{{ profile.<key> }}`. |
| `templates/` | Prompt templates with the same file names as `backend/app/chat/templates/`. |

`pack.toml` sections:

- `templates_dir`: relative to the pack directory, `templates` by default. `higher_ed` points at `backend/app/chat/templates/`, so nothing moved.
- `[tools]`: `public` and `internal` list the registered chat tools shown to the model, in order. `descriptions` can replace a tool's docstring for the model.
- `[url_guardrails]`:
  - `relative_url_base`: origin used to resolve relative links in a response.
  - `ban_blog_urls`: reject links whose path contains `/blog`.
  - `public_allowed_urls` and `internal_allowed_urls`: links the prompts may use even when no indexed document contains them. Changes take effect at the next knowledge-base build.

Tool names come from the registry in `backend/app/chat/tools/__init__.py`. Packs cannot add Python code.

## Organisation variables

- A template that uses an unknown `profile` key fails to render. A typo or a missing value cannot silently change a prompt.
- A deployment can override or add values without touching the repository: set `PACK_OVERLAY_DIR` to a private directory containing its own `profile.toml`.
- The `higher_ed` templates still contain the institution details as literal text.

## Checking a pack

```bash
cd backend
uv run -m app.packs.check          # the active pack, including its overlay
uv run -m app.packs.check --all    # every pack in the repository
```

The check verifies that the pack provides every template the default pack has, that each template renders with the pack's profile, that the tool names exist, and that the allowed URLs are valid.

## One pack per database

Prompt versions saved in the Instructions editor override the templates on disk, and the knowledge base, compliance instructions and eval cases live in the database. Use a separate database for each pack.
