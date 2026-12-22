from __future__ import annotations

from contextlib import asynccontextmanager
from datetime import timedelta
from typing import TYPE_CHECKING, Any
from uuid import uuid4

import pytest

from app import scheduler as scheduler_module
from app import scheduler_runner

if TYPE_CHECKING:
    from collections.abc import AsyncGenerator
    from datetime import datetime
    from uuid import UUID


def test_scheduler_configures_jobs(monkeypatch: pytest.MonkeyPatch) -> None:
    jobs: list[tuple[object, dict[str, object]]] = []

    class FakeScheduler:
        def add_job(self, function: object, **kwargs: object) -> None:
            jobs.append((function, kwargs))

    monkeypatch.setattr(scheduler_module, "scheduler", FakeScheduler())

    scheduler_module.configure_scheduler_jobs()

    sweep_function, sweep_options = next(
        job for job in jobs if job[1].get("id") == "fail_stale_generation_attempts"
    )
    assert sweep_function is scheduler_module.fail_stale_generation_attempts_job
    assert sweep_options["trigger"] == "interval"
    assert sweep_options["next_run_time"] is not None
    assert sweep_options["max_instances"] == 1
    assert sweep_options["coalesce"] is True

    rag_sweep_function, rag_sweep_options = next(
        job for job in jobs if job[1].get("id") == "reconcile_orphaned_rag_build_jobs"
    )
    assert rag_sweep_function is scheduler_module.reconcile_orphaned_rag_build_jobs_job
    assert rag_sweep_options["trigger"] == "interval"
    assert rag_sweep_options["minutes"] == 1
    assert rag_sweep_options["next_run_time"] is not None
    assert rag_sweep_options["max_instances"] == 1
    assert rag_sweep_options["coalesce"] is True

    insights_function, insights_options = next(
        job for job in jobs if job[1].get("id") == "scheduled_chat_insights"
    )
    assert insights_function is scheduler_module.scheduled_chat_insights_job
    assert insights_options["trigger"] == "cron"
    assert (insights_options["hour"], insights_options["minute"]) == (1, 0)
    assert insights_options["timezone"] == "America/New_York"

    screening_function, screening_options = next(
        job for job in jobs if job[1].get("id") == "scheduled_screening"
    )
    assert screening_function is scheduler_module.scheduled_screening_job
    assert screening_options == {
        "trigger": "cron",
        "hour": 2,
        "minute": 30,
        "timezone": "America/New_York",
        "max_instances": 1,
        "coalesce": True,
        "id": "scheduled_screening",
        "replace_existing": True,
    }

    rag_function, rag_options = next(job for job in jobs if job[1].get("id") == "sync_data")
    assert rag_function is scheduler_module.sync_data_job
    assert rag_options["hour"] == 3
    assert rag_options["minute"] == 0
    assert rag_options["timezone"] == "America/New_York"


@pytest.mark.asyncio
async def test_rag_reconciliation_does_not_claim_lock_without_candidates(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    candidate_cutoffs: list[datetime] = []
    lock_attempts: list[str] = []

    async def fake_candidates_exist(*, started_before: datetime) -> bool:
        candidate_cutoffs.append(started_before)
        return False

    async def fake_try_acquire_rag_pipeline_lock(*, job_name: str) -> None:
        lock_attempts.append(job_name)

    monkeypatch.setattr(
        scheduler_module, "stale_rag_build_job_candidates_exist", fake_candidates_exist
    )
    monkeypatch.setattr(
        scheduler_module, "try_acquire_rag_pipeline_lock", fake_try_acquire_rag_pipeline_lock
    )

    await scheduler_module.reconcile_orphaned_rag_build_jobs_job()

    assert len(candidate_cutoffs) == 1
    assert lock_attempts == []


@pytest.mark.asyncio
async def test_rag_reconciliation_leaves_jobs_unchanged_while_pipeline_lock_is_held(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    lock_attempts: list[str] = []
    finalization_cutoffs: list[datetime] = []

    async def fake_candidates_exist(*, started_before: datetime) -> bool:
        del started_before
        return True

    async def fake_try_acquire_rag_pipeline_lock(*, job_name: str) -> None:
        lock_attempts.append(job_name)

    async def fake_fail_orphaned_rag_build_jobs(*, started_before: datetime) -> list[UUID]:
        finalization_cutoffs.append(started_before)
        return []

    monkeypatch.setattr(
        scheduler_module, "stale_rag_build_job_candidates_exist", fake_candidates_exist
    )
    monkeypatch.setattr(
        scheduler_module, "try_acquire_rag_pipeline_lock", fake_try_acquire_rag_pipeline_lock
    )
    monkeypatch.setattr(
        scheduler_module, "fail_orphaned_rag_build_jobs", fake_fail_orphaned_rag_build_jobs
    )

    await scheduler_module.reconcile_orphaned_rag_build_jobs_job()

    assert lock_attempts == ["reconcile_orphaned_rag_build_jobs"]
    assert finalization_cutoffs == []


@pytest.mark.asyncio
async def test_rag_reconciliation_fails_orphans_under_lock_and_notifies_observers(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    lock_released = False
    finalization_cutoffs: list[datetime] = []
    notifications: list[tuple[str, dict[str, object]]] = []
    orphaned_job_id = uuid4()
    now = scheduler_module.current_time_utc()

    class FakeLock:
        async def release(self) -> None:
            nonlocal lock_released
            lock_released = True

    async def fake_candidates_exist(*, started_before: datetime) -> bool:
        assert started_before == now - timedelta(minutes=5)
        return True

    async def fake_try_acquire_rag_pipeline_lock(*, job_name: str) -> FakeLock:
        assert job_name == "reconcile_orphaned_rag_build_jobs"
        return FakeLock()

    async def fake_fail_orphaned_rag_build_jobs(*, started_before: datetime) -> list[UUID]:
        assert lock_released is False
        finalization_cutoffs.append(started_before)
        return [orphaned_job_id]

    async def fake_publish_rag_build_notification(event: str, payload: dict[str, object]) -> None:
        notifications.append((event, payload))

    def fake_current_time_utc() -> datetime:
        return now

    monkeypatch.setattr(scheduler_module, "current_time_utc", fake_current_time_utc)
    monkeypatch.setattr(
        scheduler_module, "stale_rag_build_job_candidates_exist", fake_candidates_exist
    )
    monkeypatch.setattr(
        scheduler_module, "try_acquire_rag_pipeline_lock", fake_try_acquire_rag_pipeline_lock
    )
    monkeypatch.setattr(
        scheduler_module, "fail_orphaned_rag_build_jobs", fake_fail_orphaned_rag_build_jobs
    )
    monkeypatch.setattr(
        scheduler_module, "publish_rag_build_notification", fake_publish_rag_build_notification
    )

    await scheduler_module.reconcile_orphaned_rag_build_jobs_job()

    assert finalization_cutoffs == [now - timedelta(minutes=5)]
    assert lock_released is True
    assert notifications == [
        (
            "error",
            {
                "job_id": str(orphaned_job_id),
                "message": "RAG build worker stopped before completion",
            },
        ),
        ("status", {"job_id": str(orphaned_job_id), "status": "error", "exit_code": 1}),
    ]


@pytest.mark.asyncio
async def test_scheduled_screening_job_runs_once_under_scheduler_lock(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    lock_calls: list[tuple[int, str]] = []
    admissions = 0

    @asynccontextmanager
    async def fake_job_lock(lock_id: int, *, job_name: str) -> AsyncGenerator[bool]:
        lock_calls.append((lock_id, job_name))
        yield True

    async def fake_admit_daily_screening() -> None:
        nonlocal admissions
        admissions += 1

    monkeypatch.setattr(scheduler_module, "_job_lock", fake_job_lock)
    monkeypatch.setattr(scheduler_module, "admit_daily_screening", fake_admit_daily_screening)

    await scheduler_module.scheduled_screening_job()

    assert len(lock_calls) == 1
    lock_id, job_name = lock_calls[0]
    assert isinstance(lock_id, int)
    assert job_name == "scheduled_screening_job"
    assert admissions == 1


@pytest.mark.asyncio
async def test_sync_data_job_skips_pipeline_when_scheduler_lock_is_unavailable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    lock_calls: list[tuple[int, str]] = []

    @asynccontextmanager
    async def fake_job_lock(lock_id: int, *, job_name: str) -> AsyncGenerator[bool]:
        lock_calls.append((lock_id, job_name))
        yield False

    async def fail_run_rag_sync_pipeline(**_: Any) -> None:
        raise AssertionError("RAG pipeline should not run without the scheduler lock")

    monkeypatch.setattr(scheduler_module, "_job_lock", fake_job_lock)
    monkeypatch.setattr(scheduler_module, "run_rag_sync_pipeline", fail_run_rag_sync_pipeline)

    await scheduler_module.sync_data_job()

    assert len(lock_calls) == 1
    lock_id, job_name = lock_calls[0]
    assert isinstance(lock_id, int)
    assert job_name == "sync_data_job"


@pytest.mark.asyncio
async def test_sync_data_job_runs_scheduled_pipeline_when_scheduler_lock_is_acquired(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    pipeline_calls: list[dict[str, object]] = []

    @asynccontextmanager
    async def fake_job_lock(_lock_id: int, *, job_name: str) -> AsyncGenerator[bool]:
        assert job_name == "sync_data_job"
        yield True

    async def fake_run_rag_sync_pipeline(**kwargs: object) -> None:
        pipeline_calls.append(dict(kwargs))

    monkeypatch.setattr(scheduler_module, "_job_lock", fake_job_lock)
    monkeypatch.setattr(scheduler_module, "run_rag_sync_pipeline", fake_run_rag_sync_pipeline)

    await scheduler_module.sync_data_job()

    assert pipeline_calls == [{"job_name": "sync_data_job", "job_trigger": "scheduled"}]


@pytest.mark.asyncio
async def test_scheduler_runner_exits_without_starting_scheduler_when_disabled(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    events: list[str] = []

    class FakeScheduler:
        def start(self) -> None:
            events.append("start")

        def shutdown(self) -> None:
            events.append("shutdown")

    async def fail_wait_for_shutdown() -> None:
        raise AssertionError("scheduler runner should not wait when SCHEDULER=false")

    monkeypatch.setattr(scheduler_runner.settings, "SCHEDULER", False)
    monkeypatch.setattr(scheduler_runner, "configure_observability", lambda: events.append("obs"))
    monkeypatch.setattr(
        scheduler_runner, "configure_otel_span_processor", lambda: events.append("otel")
    )
    monkeypatch.setattr(
        scheduler_runner, "configure_scheduler_jobs", lambda: events.append("configure")
    )
    monkeypatch.setattr(scheduler_runner, "scheduler", FakeScheduler())
    monkeypatch.setattr(scheduler_runner, "_wait_for_shutdown", fail_wait_for_shutdown)

    await scheduler_runner.main()

    assert events == ["obs", "otel"]


@pytest.mark.asyncio
async def test_scheduler_runner_starts_and_stops_scheduler_when_enabled(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    events: list[str] = []

    class FakeScheduler:
        def start(self) -> None:
            events.append("start")

        def shutdown(self) -> None:
            events.append("shutdown")

    async def fake_wait_for_shutdown() -> None:
        events.append("wait")

    async def fake_close_embedding_client() -> None:
        events.append("close_embedding")

    async def fake_close_provider_http_clients() -> None:
        events.append("close_providers")

    async def fake_close_database_pools() -> None:
        events.append("close_database")

    async def fake_close_telemetry_database_pool() -> None:
        events.append("close_telemetry")

    monkeypatch.setattr(scheduler_runner.settings, "SCHEDULER", True)
    monkeypatch.setattr(scheduler_runner, "configure_observability", lambda: events.append("obs"))
    monkeypatch.setattr(
        scheduler_runner, "configure_otel_span_processor", lambda: events.append("otel")
    )
    monkeypatch.setattr(
        scheduler_runner, "configure_scheduler_jobs", lambda: events.append("configure")
    )
    monkeypatch.setattr(scheduler_runner, "scheduler", FakeScheduler())
    monkeypatch.setattr(scheduler_runner, "_wait_for_shutdown", fake_wait_for_shutdown)
    monkeypatch.setattr(scheduler_runner, "close_embedding_client", fake_close_embedding_client)
    monkeypatch.setattr(
        scheduler_runner, "close_provider_http_clients", fake_close_provider_http_clients
    )
    monkeypatch.setattr(scheduler_runner, "close_database_pools", fake_close_database_pools)
    monkeypatch.setattr(
        scheduler_runner, "close_telemetry_database_pool", fake_close_telemetry_database_pool
    )

    await scheduler_runner.main()

    assert events == [
        "obs",
        "otel",
        "configure",
        "start",
        "wait",
        "shutdown",
        "close_embedding",
        "close_providers",
        "close_database",
        "close_telemetry",
    ]
