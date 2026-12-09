"""Validate packs: ``python -m app.packs.check [pack_id ...]``.

Without arguments the active pack is checked, including its overlay. ``--all`` checks
every pack in the repository.
"""

from __future__ import annotations

import argparse
import sys
from typing import TYPE_CHECKING, cast

from jinja2 import Environment, FileSystemLoader, TemplateError

from app.chat.template_utils import with_profile
from app.chat.tools import build_pack_tools
from app.chat.url_guardrails import normalize_url
from app.core.config import settings
from app.packs import DEFAULT_PACK_ID, Pack, PackError, available_pack_ids, get_pack, load_pack

if TYPE_CHECKING:
    from collections.abc import Sequence


def _template_names(pack: Pack) -> set[str]:
    return {path.name for path in pack.templates_dir.glob("*.j2")}


def check_pack(pack: Pack, *, reference: Pack) -> list[str]:
    """Return the problems found in a pack; an empty list means it is usable.

    The reference pack defines which prompt templates every pack must provide.
    """
    problems: list[str] = []

    missing_templates = sorted(_template_names(reference) - _template_names(pack))
    if missing_templates:
        problems.append(f"missing templates: {', '.join(missing_templates)}")

    # Rendering without variables checks the syntax and every profile key a template uses.
    environment = with_profile(
        Environment(loader=FileSystemLoader(pack.templates_dir)), pack.profile
    )
    for name in sorted(_template_names(pack)):
        try:
            environment.get_template(name).render()
        except TemplateError as error:
            problems.append(f"template {name} does not render: {error}")

    tools = pack.manifest.tools
    for names, is_internal in ((tools.public, False), (tools.internal, True)):
        try:
            build_pack_tools(names, is_internal=is_internal, descriptions=tools.descriptions)
        except ValueError as error:
            problems.append(str(error))
    unused_descriptions = sorted(set(tools.descriptions) - set(tools.public) - set(tools.internal))
    if unused_descriptions:
        problems.append(f"descriptions for tools the pack does not use: {unused_descriptions}")

    url_guardrails = pack.manifest.url_guardrails
    for url in (*url_guardrails.public_allowed_urls, *url_guardrails.internal_allowed_urls):
        if normalize_url(url) is None:
            problems.append(f"allowed URL is not a valid link target: {url}")

    return problems


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="python -m app.packs.check", description="Validate vertical packs."
    )
    parser.add_argument("pack_ids", nargs="*", help="packs to check (default: the active pack)")
    parser.add_argument("--all", action="store_true", help="check every pack in the repository")
    arguments = parser.parse_args(argv)
    requested_ids = cast("list[str]", arguments.pack_ids)
    pack_ids = available_pack_ids() if cast("bool", arguments.all) else requested_ids
    if not pack_ids:
        pack_ids = [settings.PACK]

    failed = False
    try:
        reference = load_pack(DEFAULT_PACK_ID)
    except PackError as error:
        print(f"{DEFAULT_PACK_ID}: FAILED\n  - {error}")
        return 1

    for pack_id in pack_ids:
        try:
            pack = get_pack() if pack_id == settings.PACK else load_pack(pack_id)
            problems = check_pack(pack, reference=reference)
        except PackError as error:
            problems = [str(error)]
        if problems:
            failed = True
            print(f"{pack_id}: FAILED")
            for problem in problems:
                print(f"  - {problem}")
        else:
            print(f"{pack_id}: OK")

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
