from __future__ import annotations

from datetime import date
from uuid import uuid4

import pytest
from httpx2 import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routes import updates as updates_routes
from app.core.rbac import PermissionKey, SystemGroupSlug, get_group_for_slug
from app.main import app
from app.models import RbacUserPermissionOverride, User
from app.updates import Update, UpdateHowItWorks
from tests.api.auth_helpers import authenticate_client


async def _create_user(session: AsyncSession, group_slug: SystemGroupSlug) -> User:
    group = await get_group_for_slug(session, group_slug)
    user = User(
        email=f"updates-{uuid4()}@example.com",
        name="Updates user",
        password_hash=str(uuid4()),
        group_id=group.id,
    )
    session.add(user)
    await session.commit()
    await session.refresh(user)
    return user


def _update(
    update_id: str, title: str, required_permissions: tuple[PermissionKey, ...] = ()
) -> Update:
    return Update(
        id=update_id,
        published_at=date(2026, 1, 1),
        type="improvement",
        required_permissions=required_permissions,
        title=title,
        summary=f"Summary for {title}",
        goal=f"Goal for {title}",
        how_it_works=UpdateHowItWorks(steps=["Step"], examples=["Example"]),
        location="Updates test",
    )


async def _list_update_ids(client: AsyncClient) -> list[str]:
    response = await client.get("/api/updates")
    return [item["id"] for item in response.json()["items"]]


@pytest.mark.asyncio
async def test_read_state_is_per_user_and_idempotent(
    transactional_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    updates = (_update("newest", "Newest update"), _update("older", "Older update"))
    monkeypatch.setattr(updates_routes, "load_updates", lambda: updates)
    reader = await _create_user(transactional_session, SystemGroupSlug.USER)
    other = await _create_user(transactional_session, SystemGroupSlug.USER)
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://testserver"
    ) as client:
        assert (await client.get("/api/updates")).status_code == 401
        authenticate_client(client, reader.id)

        summary = (await client.get("/api/updates/summary")).json()
        assert summary == {
            "unread_count": 2,
            "latest_unread_id": "newest",
            "latest_update_id": "newest",
        }

        for _ in range(2):
            assert (await client.post("/api/updates/newest/read")).status_code == 204
        assert (await client.post("/api/updates/missing/read")).status_code == 404

        summary = (await client.get("/api/updates/summary")).json()
        assert summary == {
            "unread_count": 1,
            "latest_unread_id": "older",
            "latest_update_id": "newest",
        }

        items = (await client.get("/api/updates")).json()["items"]
        assert [item["id"] for item in items] == ["newest", "older"]
        assert [item["read"] for item in items] == [True, False]

        authenticate_client(client, other.id)
        assert (await client.get("/api/updates/summary")).json()["unread_count"] == 2


@pytest.mark.asyncio
async def test_updates_follow_effective_permissions_and_devs_see_all(
    transactional_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    updates = (
        _update("general", "General update"),
        _update("chat-review", "Chat review update", (PermissionKey.ACCESS_CHATS,)),
        _update(
            "technical", "Technical update", (PermissionKey.ACCESS_CHATS, PermissionKey.ACCESS_RBAC)
        ),
    )
    monkeypatch.setattr(updates_routes, "load_updates", lambda: updates)

    standard = await _create_user(transactional_session, SystemGroupSlug.USER)
    delegated = await _create_user(transactional_session, SystemGroupSlug.USER)
    admin = await _create_user(transactional_session, SystemGroupSlug.ADMIN)
    dev = await _create_user(transactional_session, SystemGroupSlug.DEV)
    transactional_session.add_all(
        [
            RbacUserPermissionOverride(
                user_id=delegated.id,
                permission_key=PermissionKey.ACCESS_CHATS.value,
                is_allowed=True,
            ),
            RbacUserPermissionOverride(
                user_id=delegated.id,
                permission_key=PermissionKey.ACCESS_RBAC.value,
                is_allowed=True,
            ),
            RbacUserPermissionOverride(
                user_id=dev.id, permission_key=PermissionKey.ACCESS_CHATS.value, is_allowed=False
            ),
            RbacUserPermissionOverride(
                user_id=dev.id, permission_key=PermissionKey.ACCESS_RBAC.value, is_allowed=False
            ),
        ]
    )
    await transactional_session.commit()

    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://testserver"
    ) as client:
        authenticate_client(client, standard.id)
        assert (await client.get("/api/updates/summary")).json() == {
            "unread_count": 1,
            "latest_unread_id": "general",
            "latest_update_id": "general",
        }
        assert await _list_update_ids(client) == ["general"]
        assert (await client.get("/api/updates", params={"q": "Chat review"})).json() == {
            "items": [],
            "total": 0,
        }
        assert (await client.post("/api/updates/technical/read")).status_code == 404

        authenticate_client(client, admin.id)
        assert await _list_update_ids(client) == ["general", "chat-review"]
        transactional_session.add(
            RbacUserPermissionOverride(
                user_id=admin.id, permission_key=PermissionKey.ACCESS_CHATS.value, is_allowed=False
            )
        )
        await transactional_session.commit()
        assert await _list_update_ids(client) == ["general"]

        authenticate_client(client, delegated.id)
        assert await _list_update_ids(client) == ["general", "chat-review", "technical"]

        authenticate_client(client, dev.id)
        assert await _list_update_ids(client) == ["general", "chat-review", "technical"]


@pytest.mark.asyncio
async def test_search_and_limit_keep_order(
    transactional_session: AsyncSession, monkeypatch: pytest.MonkeyPatch
) -> None:
    updates = (
        _update("newest", "Newest release"),
        _update("middle", "Middle release"),
        _update("oldest", "Oldest release"),
    )
    monkeypatch.setattr(updates_routes, "load_updates", lambda: updates)
    user = await _create_user(transactional_session, SystemGroupSlug.USER)
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="http://testserver"
    ) as client:
        authenticate_client(client, user.id)
        found = (await client.get("/api/updates", params={"q": "NEWEST RELEASE"})).json()
        assert [item["id"] for item in found["items"]] == ["newest"]
        assert found["total"] == 1
        assert (await client.get("/api/updates", params={"q": "no such text"})).json() == {
            "items": [],
            "total": 0,
        }

        page = (await client.get("/api/updates", params={"limit": 2})).json()
        assert [item["id"] for item in page["items"]] == ["newest", "middle"]
        assert page["total"] == 3
