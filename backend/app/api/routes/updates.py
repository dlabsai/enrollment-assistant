from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app.api.deps import CurrentUser, SessionDep
from app.core.rbac import SystemGroupSlug, get_effective_permission_map
from app.models import UserUpdateRead
from app.updates import Update, load_updates

DEFAULT_LIMIT = 20
MAX_LIMIT = 500


def no_store(response: Response) -> None:
    response.headers["Cache-Control"] = "no-store"


router = APIRouter(prefix="/updates", tags=["updates"], dependencies=[Depends(no_store)])


class UpdateOut(Update):
    read: bool


class UpdateListOut(BaseModel):
    items: list[UpdateOut]
    total: int


class UpdateSummaryOut(BaseModel):
    unread_count: int
    latest_unread_id: str | None
    latest_update_id: str | None


async def _read_ids(session: SessionDep, current_user: CurrentUser) -> set[str]:
    result = await session.scalars(
        select(UserUpdateRead.update_id).where(UserUpdateRead.user_id == current_user.id)
    )
    return set(result)


async def _visible_updates(session: SessionDep, current_user: CurrentUser) -> tuple[Update, ...]:
    updates = load_updates()
    if current_user.group.slug == SystemGroupSlug.DEV.value:
        return updates

    permissions = await get_effective_permission_map(session, current_user)
    return tuple(
        update
        for update in updates
        if all(permissions.get(key, False) for key in update.required_permissions)
    )


@router.get("/summary", response_model=UpdateSummaryOut)
async def get_updates_summary(current_user: CurrentUser, session: SessionDep) -> UpdateSummaryOut:
    read_ids = await _read_ids(session, current_user)
    updates = await _visible_updates(session, current_user)
    unread = [update for update in updates if update.id not in read_ids]
    return UpdateSummaryOut(
        unread_count=len(unread),
        latest_unread_id=unread[0].id if unread else None,
        latest_update_id=updates[0].id if updates else None,
    )


@router.get("", response_model=UpdateListOut)
async def list_updates(
    current_user: CurrentUser,
    session: SessionDep,
    q: Annotated[str, Query(max_length=200)] = "",
    limit: Annotated[int, Query(ge=1, le=MAX_LIMIT)] = DEFAULT_LIMIT,
) -> UpdateListOut:
    read_ids = await _read_ids(session, current_user)
    matching = [
        update
        for update in await _visible_updates(session, current_user)
        if update.matches(q.strip())
    ]
    return UpdateListOut(
        items=[
            UpdateOut(**update.model_dump(), read=update.id in read_ids)
            for update in matching[:limit]
        ],
        total=len(matching),
    )


@router.post("/{update_id}/read", status_code=status.HTTP_204_NO_CONTENT)
async def mark_update_read(update_id: str, current_user: CurrentUser, session: SessionDep) -> None:
    if all(update.id != update_id for update in await _visible_updates(session, current_user)):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Update not found")
    await session.execute(
        insert(UserUpdateRead)
        .values(user_id=current_user.id, update_id=update_id)
        .on_conflict_do_nothing(index_elements=["user_id", "update_id"])
    )
    await session.commit()
