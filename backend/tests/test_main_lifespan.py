import asyncio

import pytest
from fastapi import FastAPI
from httpx2 import ASGITransport, AsyncClient

from app import main


@pytest.mark.asyncio
async def test_unhandled_errors_hide_internals_and_keep_cors(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    origin = "http://localhost:5174"
    monkeypatch.setattr(main.settings, "BACKEND_CORS_ORIGINS", [origin])
    test_app = FastAPI()
    test_app.add_exception_handler(Exception, main.exception_handler)

    async def fail() -> None:
        raise RuntimeError("password=secret in database error")

    test_app.add_api_route("/fail", fail, methods=["GET"])

    async with AsyncClient(
        transport=ASGITransport(app=test_app, raise_app_exceptions=False),
        base_url="http://testserver",
    ) as client:
        response = await client.get("/fail", headers={"Origin": origin})

    assert response.status_code == 500
    assert response.json() == {"detail": "Internal Server Error"}
    assert response.headers["Access-Control-Allow-Origin"] == origin


@pytest.mark.asyncio
async def test_cors_regex_allows_dynamic_loopback_origin(monkeypatch: pytest.MonkeyPatch) -> None:
    origin = "http://localhost:49152"
    monkeypatch.setattr(
        main.settings,
        "BACKEND_CORS_ORIGIN_REGEX",
        r"^https?://(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$",
    )
    test_app = FastAPI()
    main.add_cors_middleware(test_app)

    async def health() -> bool:
        return True

    test_app.add_api_route("/health", health, methods=["GET"])

    async with AsyncClient(
        transport=ASGITransport(app=test_app), base_url="http://testserver"
    ) as client:
        response = await client.options(
            "/health", headers={"Origin": origin, "Access-Control-Request-Method": "GET"}
        )

    assert response.status_code == 200
    assert response.headers["Access-Control-Allow-Origin"] == origin
    assert response.headers["Access-Control-Allow-Credentials"] == "true"


@pytest.mark.asyncio
async def test_lifespan_stops_worker_before_provider_and_database_shutdown(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    events: list[str] = []

    async def fake_worker() -> None:
        events.append("worker_started")
        try:
            await asyncio.Event().wait()
        finally:
            events.append("worker_stopped")

    def fake_start_worker() -> asyncio.Task[None]:
        return asyncio.create_task(fake_worker())

    async def fake_close_embedding_client() -> None:
        events.append("close_embedding")

    async def fake_close_provider_http_clients() -> None:
        events.append("close_providers")

    async def fake_close_database_pools() -> None:
        events.append("close_database")

    async def fake_close_telemetry_database_pool() -> None:
        events.append("close_telemetry")

    monkeypatch.setattr(main.settings, "SCHEDULER", False)
    monkeypatch.setattr(main, "start_worker", fake_start_worker)
    monkeypatch.setattr(main, "close_embedding_client", fake_close_embedding_client)
    monkeypatch.setattr(main, "close_provider_http_clients", fake_close_provider_http_clients)
    monkeypatch.setattr(main, "close_database_pools", fake_close_database_pools)
    monkeypatch.setattr(main, "close_telemetry_database_pool", fake_close_telemetry_database_pool)

    async with main.lifespan(main.app):
        await asyncio.sleep(0)
        events.append("running")

    assert events == [
        "worker_started",
        "running",
        "worker_stopped",
        "close_embedding",
        "close_providers",
        "close_database",
        "close_telemetry",
    ]


@pytest.mark.asyncio
@pytest.mark.parametrize(
    ("teams_sso_enabled", "frame_ancestors"),
    [(True, "https://teams.microsoft.com"), (False, "frame-ancestors 'self';")],
)
async def test_responses_restrict_framing_and_image_hosts(
    monkeypatch: pytest.MonkeyPatch, *, teams_sso_enabled: bool, frame_ancestors: str
) -> None:
    monkeypatch.setattr(main.settings, "TEAMS_SSO_ENABLED", teams_sso_enabled)
    monkeypatch.setattr(main.settings, "ENVIRONMENT", "production")

    async with AsyncClient(
        transport=ASGITransport(app=main.app), base_url="http://testserver"
    ) as client:
        response = await client.get(f"{main.settings.API_STR}/utils/health-check/")

    csp = response.headers["Content-Security-Policy"]
    assert frame_ancestors in csp
    assert "img-src 'self' data: blob: https://models.dev;" in csp
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["Strict-Transport-Security"].startswith("max-age=")
