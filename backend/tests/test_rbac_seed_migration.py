import pytest
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session

from app.alembic.versions.d9597c206ec1_restore_rbac_default_permissions import (
    DEFAULT_GROUP_PERMISSIONS,
    SYSTEM_GROUPS,
    seed_default_group_permissions,
)
from app.core import rbac
from app.models import RbacGroup, RbacGroupPermission

type GroupGrants = dict[str, set[str]]

# Group grants on a database created from the squashed initial schema: only the rows
# that the post-squash permission migrations insert for the system groups.
_SQUASH_CREATED_GRANTS: GroupGrants = {
    "user": {"access_resources"},
    "admin": {
        "access_chat_insights",
        "access_resources",
        "manage_chat_insight_categories",
        "run_chat_insights",
    },
    "dev": {
        "access_chat_insights",
        "access_compliance",
        "access_resources",
        "edit_compliance_instructions",
        "manage_chat_insight_categories",
        "run_chat_insights",
    },
}


def _seeded_defaults() -> GroupGrants:
    return {
        slug: set(permission_keys) for slug, permission_keys in DEFAULT_GROUP_PERMISSIONS.items()
    }


def _customized_seeded_grants() -> GroupGrants:
    grants = _seeded_defaults()
    grants["admin"].discard("chats_view_users")
    grants["user"] = {"access_chats", "chats_view_own"}
    return grants


def _manually_repaired_grants() -> GroupGrants:
    grants = {
        slug: set(permission_keys) for slug, permission_keys in _SQUASH_CREATED_GRANTS.items()
    }
    grants["dev"].add("access_rbac")
    return grants


async def _replace_group_grants(session: AsyncSession, grants: GroupGrants) -> None:
    await session.execute(delete(RbacGroupPermission))
    group_ids = {
        group.slug: group.id
        for group in await session.scalars(select(RbacGroup).where(RbacGroup.slug.in_(grants)))
    }
    session.add_all(
        RbacGroupPermission(group_id=group_ids[slug], permission_key=permission_key)
        for slug, permission_keys in grants.items()
        for permission_key in permission_keys
    )
    await session.flush()


async def _group_grants(session: AsyncSession) -> GroupGrants:
    rows = await session.execute(
        select(RbacGroup.slug, RbacGroupPermission.permission_key).join(
            RbacGroupPermission, RbacGroupPermission.group_id == RbacGroup.id
        )
    )
    grants: GroupGrants = {}
    for slug, permission_key in rows.tuples():
        grants.setdefault(slug, set()).add(permission_key)
    return grants


async def _run_seed(session: AsyncSession) -> bool:
    def run(sync_session: Session) -> bool:
        return seed_default_group_permissions(sync_session.connection())

    seeded = await session.run_sync(run)
    session.expire_all()
    return seeded


@pytest.mark.asyncio
@pytest.mark.parametrize("initial_grants", [_SQUASH_CREATED_GRANTS, {}])
async def test_seeds_default_grants_when_seed_data_is_missing(
    session: AsyncSession, initial_grants: GroupGrants
) -> None:
    await _replace_group_grants(session, initial_grants)

    assert await _run_seed(session) is True
    assert await _group_grants(session) == _seeded_defaults()


@pytest.mark.asyncio
async def test_seed_runs_once(session: AsyncSession) -> None:
    await _replace_group_grants(session, _SQUASH_CREATED_GRANTS)
    assert await _run_seed(session) is True

    assert await _run_seed(session) is False
    assert await _group_grants(session) == _seeded_defaults()


@pytest.mark.asyncio
@pytest.mark.parametrize("grants", [_customized_seeded_grants(), _manually_repaired_grants()])
async def test_keeps_existing_rbac_configuration(
    session: AsyncSession, grants: GroupGrants
) -> None:
    await _replace_group_grants(session, grants)

    assert await _run_seed(session) is False
    assert await _group_grants(session) == grants


def test_seed_only_grants_current_rbac_defaults() -> None:
    code_defaults = {
        slug.value: {permission_key.value for permission_key in permission_keys}
        for slug, permission_keys in rbac.DEFAULT_GROUP_PERMISSIONS.items()
    }

    assert list(SYSTEM_GROUPS) == [
        (slug.value, description) for slug, description in rbac.SYSTEM_GROUP_SPECS
    ]
    for slug, permission_keys in DEFAULT_GROUP_PERMISSIONS.items():
        assert set(permission_keys) <= code_defaults[slug]
