from __future__ import annotations

from datetime import timedelta
from typing import TYPE_CHECKING

import pytest
from sqlalchemy import delete, select

from app.core.db import get_session
from app.models import RagBuildJob, RagBuildJobStep
from app.rag.build_notifications import active_manual_rag_build_snapshot_events
from app.rag.job_tracking import (
    create_rag_build_job,
    fail_orphaned_rag_build_jobs,
    finish_rag_build_job,
    stale_rag_build_job_candidates_exist,
    start_rag_build_job,
)
from app.utils import current_time_utc

if TYPE_CHECKING:
    from uuid import UUID


@pytest.mark.asyncio
async def test_rag_job_becomes_active_only_after_executor_owns_it(db_engine: object) -> None:
    del db_engine
    pending_job_id = await create_rag_build_job(
        job_name="test_pending_rag_job",
        trigger="manual",
        force_rebuild=False,
        started_by_user_id=None,
    )
    skipped_job_id: UUID | None = None

    try:
        active_job_id, events = await active_manual_rag_build_snapshot_events()
        assert active_job_id is None
        assert events == []

        await start_rag_build_job(pending_job_id)
        active_job_id, events = await active_manual_rag_build_snapshot_events()
        assert active_job_id == pending_job_id
        assert events == [("status", {"job_id": str(pending_job_id), "status": "start"})]

        await finish_rag_build_job(pending_job_id, status="completed")

        skipped_job_id = await create_rag_build_job(
            job_name="test_skipped_rag_job",
            trigger="manual",
            force_rebuild=False,
            started_by_user_id=None,
        )
        await finish_rag_build_job(
            skipped_job_id, status="skipped", error_message="RAG build is already running"
        )

        async with get_session() as session:
            skipped_job = await session.scalar(
                select(RagBuildJob).where(RagBuildJob.id == skipped_job_id)
            )
        assert skipped_job is not None
        assert skipped_job.status == "skipped"
        assert skipped_job.finished_at is not None
    finally:
        async with get_session() as session:
            await session.execute(
                delete(RagBuildJob).where(
                    RagBuildJob.id.in_(
                        [pending_job_id, *([] if skipped_job_id is None else [skipped_job_id])]
                    )
                )
            )
            await session.commit()


@pytest.mark.asyncio
async def test_orphaned_rag_jobs_are_failed_with_their_running_steps(db_engine: object) -> None:
    del db_engine
    now = current_time_utc()
    stale_running_job = RagBuildJob(
        job_name="test_stale_running_rag_job",
        trigger="scheduled",
        status="running",
        force_rebuild=False,
        started_at=now - timedelta(minutes=10),
        current_step="demo_corpus_ingest",
    )
    stale_pending_job = RagBuildJob(
        job_name="test_stale_pending_rag_job",
        trigger="cli",
        status="pending",
        force_rebuild=False,
        started_at=now - timedelta(minutes=10),
    )
    fresh_running_job = RagBuildJob(
        job_name="test_fresh_running_rag_job",
        trigger="manual",
        status="running",
        force_rebuild=False,
        started_at=now,
    )
    running_step = RagBuildJobStep(
        job=stale_running_job,
        step_key="demo_corpus_ingest",
        label="Demo corpus ingest",
        status="running",
        started_at=now - timedelta(minutes=9),
    )
    pending_step = RagBuildJobStep(
        job=stale_running_job, step_key="build_search_db", label="Build search DB", status="pending"
    )

    async with get_session() as session:
        session.add_all(
            [stale_running_job, stale_pending_job, fresh_running_job, running_step, pending_step]
        )
        await session.commit()

    job_ids = [stale_running_job.id, stale_pending_job.id, fresh_running_job.id]
    started_before = now - timedelta(minutes=5)
    try:
        assert await stale_rag_build_job_candidates_exist(started_before=started_before) is True

        failed_job_ids = await fail_orphaned_rag_build_jobs(started_before=started_before)

        assert await stale_rag_build_job_candidates_exist(started_before=started_before) is False
        async with get_session() as session:
            jobs = list(
                (await session.execute(select(RagBuildJob).where(RagBuildJob.id.in_(job_ids))))
                .scalars()
                .all()
            )
            steps = list(
                (
                    await session.execute(
                        select(RagBuildJobStep).where(
                            RagBuildJobStep.job_id == stale_running_job.id
                        )
                    )
                )
                .scalars()
                .all()
            )

        jobs_by_id = {job.id: job for job in jobs}
        assert set(failed_job_ids) == {stale_running_job.id, stale_pending_job.id}
        for failed_job_id in failed_job_ids:
            job = jobs_by_id[failed_job_id]
            assert job.status == "failed"
            assert job.finished_at is not None
            assert job.duration_ms is not None
            assert job.current_step is None
            assert job.error_message == "RAG build worker stopped before completion"

        fresh_job = jobs_by_id[fresh_running_job.id]
        assert fresh_job.status == "running"
        assert fresh_job.finished_at is None

        steps_by_key = {step.step_key: step for step in steps}
        assert steps_by_key["demo_corpus_ingest"].status == "error"
        assert steps_by_key["demo_corpus_ingest"].finished_at is not None
        assert steps_by_key["build_search_db"].status == "pending"
    finally:
        async with get_session() as session:
            await session.execute(delete(RagBuildJob).where(RagBuildJob.id.in_(job_ids)))
            await session.commit()
