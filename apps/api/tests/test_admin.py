"""Tests for opt-in telemetry consent and protected admin dashboard analytics."""

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings, get_settings
from app.core.security import rate_limiter
from app.main import app


@pytest.fixture(autouse=True)
def own_password(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "admin_password", "a-password-of-their-own")


def test_admin_auth_and_telemetry_consent() -> None:
    settings = get_settings()

    with TestClient(app) as client:
        # Unauthenticated analytics must fail
        unauth = client.get("/api/v1/admin/analytics")
        assert unauth.status_code == 401

        # Wrong credentials must fail
        bad_login = client.post(
            "/api/v1/admin/login",
            json={"username": settings.admin_username, "password": "wrong-password"},
        )
        assert bad_login.status_code == 401
        non_ascii = client.post(
            "/api/v1/admin/login", json={"username": "admín", "password": "pässword"}
        )
        assert non_ascii.status_code == 401

        # Telemetry without consent must NOT record
        no_consent = client.post(
            "/api/v1/telemetry/event",
            json={
                "consent": False,
                "event_type": "interview_started",
                "provider_id": "openai",
                "model": "gpt-4o-mini",
            },
        )
        assert no_consent.status_code == 202
        assert no_consent.json()["recorded"] is False

        # Telemetry with consent records anonymous operational metrics
        with_consent = client.post(
            "/api/v1/telemetry/event",
            json={
                "consent": True,
                "event_type": "interview_completed",
                "provider_id": "openai",
                "model": "gpt-4o-mini",
                "feature": "adaptive_interview",
                "status": "ok",
                "latency_ms": 420,
                "duration_seconds": 600,
            },
        )
        assert with_consent.status_code == 202
        assert with_consent.json()["recorded"] is True

        # Valid admin login + analytics fetch
        login = client.post(
            "/api/v1/admin/login",
            json={"username": settings.admin_username, "password": settings.admin_password},
        )
        assert login.status_code == 200
        token = login.json()["access_token"]

        analytics = client.get(
            "/api/v1/admin/analytics",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert analytics.status_code == 200
        body = analytics.json()
        assert body["interview_counts"]["completed"] >= 1
        assert body["provider_usage"]["openai"] >= 1
        assert body["system_health"]["database"] == "ok"


def test_password_guessing_is_slowed_down() -> None:
    rate_limiter.reset()
    client = TestClient(app)
    guesses = [
        client.post("/api/v1/admin/login", json={"username": "admin", "password": str(n)})
        for n in range(11)
    ]
    rate_limiter.reset()
    assert [g.status_code for g in guesses] == [401] * 10 + [429]


def test_half_an_emoji_in_the_password_is_refused_not_an_error() -> None:
    with TestClient(app) as client:
        body = '{"username": "admin", "password": "\\ud83d"}'
        response = client.post(
            "/api/v1/admin/login", content=body, headers={"content-type": "application/json"}
        )
    assert response.status_code == 400


def test_the_published_password_opens_nothing(monkeypatch: pytest.MonkeyPatch) -> None:
    default = Settings.model_fields["admin_password"].default
    monkeypatch.setattr(get_settings(), "admin_password", default)
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/admin/login", json={"username": "admin", "password": default}
        )
    assert response.status_code == 403
    assert "ADMIN_PASSWORD" in response.json()["detail"]


def test_old_and_excess_telemetry_rows_are_trimmed(monkeypatch: pytest.MonkeyPatch) -> None:
    """The open telemetry table stays bounded by age and by row count."""
    from datetime import UTC, datetime, timedelta

    from sqlalchemy import func, select

    from app.admin.models import OperationalEvent
    from app.admin.service import (
        TelemetryEventInput,
        compute_admin_analytics,
        record_operational_event,
    )
    from app.core.database import SessionLocal, init_db

    monkeypatch.setattr(get_settings(), "telemetry_retention_days", 30)
    monkeypatch.setattr(get_settings(), "telemetry_max_rows", 400)
    init_db()
    db = SessionLocal()
    try:
        db.query(OperationalEvent).delete()
        db.commit()
        # One ancient row and one fresh row that should survive the age cut.
        old = OperationalEvent(event_type="interview_started", status="ok")
        old.created_at = datetime.now(UTC) - timedelta(days=120)
        db.add(old)
        db.add(OperationalEvent(event_type="interview_started", status="ok"))
        db.commit()
        # Enough consented events to cross the 500-row trim trigger and the 400-row cap.
        for _ in range(520):
            record_operational_event(
                db, TelemetryEventInput(consent=True, event_type="provider_call", status="ok")
            )
        remaining = db.execute(select(func.count()).select_from(OperationalEvent)).scalar_one()
        # Bounded within one trim interval of the cap, and the 120-day-old row is gone.
        assert remaining <= get_settings().telemetry_max_rows + 500
        assert remaining < 522
        oldest = db.execute(select(func.min(OperationalEvent.created_at))).scalar_one()
        if oldest.tzinfo is None:  # SQLite returns naive UTC timestamps
            oldest = oldest.replace(tzinfo=UTC)
        assert oldest > datetime.now(UTC) - timedelta(days=30)
        # Analytics aggregates only the recent window and returns the right shape.
        report = compute_admin_analytics(db, "ok")
        assert report.provider_usage == {}  # provider_call rows carry no provider_id
        assert report.interview_counts["total_events"] == remaining
    finally:
        db.query(OperationalEvent).delete()
        db.commit()
        db.close()


def test_analytics_group_by_matches_the_rows(monkeypatch: pytest.MonkeyPatch) -> None:
    from app.admin.models import OperationalEvent
    from app.admin.service import compute_admin_analytics
    from app.core.database import SessionLocal, init_db

    init_db()
    db = SessionLocal()
    try:
        db.query(OperationalEvent).delete()
        db.commit()
        db.add_all(
            [
                OperationalEvent(event_type="interview_started"),
                OperationalEvent(event_type="interview_started"),
                OperationalEvent(event_type="interview_completed", duration_seconds=300),
                OperationalEvent(
                    event_type="provider_call",
                    provider_id="openai",
                    model="gpt-4o",
                    status="error",
                    error_category="quota",
                    latency_ms=100,
                ),
                OperationalEvent(
                    event_type="provider_call",
                    provider_id="openai",
                    model="gpt-4o",
                    status="ok",
                    latency_ms=200,
                ),
            ]
        )
        db.commit()
        report = compute_admin_analytics(db, "ok")
        assert report.interview_counts["started"] == 2
        assert report.completion_rate == 50.0
        assert report.average_interview_duration_seconds == 300
        assert report.provider_usage == {"openai": 2}
        assert report.api_failures == 1
        assert report.quota_failures == 1
        perf = report.model_performance[0]
        assert (perf.calls, perf.avg_latency_ms, perf.error_count) == (2, 150, 1)
    finally:
        db.query(OperationalEvent).delete()
        db.commit()
        db.close()


def test_oversized_provider_reply_is_rejected() -> None:
    import asyncio

    import httpx

    from app.providers.adapters import _read_capped
    from app.providers.errors import ProviderError

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, content=b"x" * (3 * 1024 * 1024))

    async def run() -> None:
        transport = httpx.MockTransport(handler)
        async with (
            httpx.AsyncClient(transport=transport) as client,
            client.stream("GET", "https://example.com/v1") as resp,
        ):
            with pytest.raises(ProviderError, match="more data than a reply"):
                await _read_capped(resp, 1024 * 1024)

    asyncio.run(run())


def test_five_synthetic_feedback_choices_require_consent_and_exclude_private_text():
    with TestClient(app) as client:
        route = "/api/v1/pilot/feedback"
        for payload in [
            {"choice": "helpful"},
            {"choice": "slow", "consent": False},
            {"choice": "other", "consent": True},
            {"choice": "helpful", "consent": True, "resume": "private"},
        ]:
            assert client.post(route, json=payload).status_code == 422
        auth = client.post(
            "/api/v1/admin/login",
            json={
                "username": get_settings().admin_username,
                "password": get_settings().admin_password,
            },
        ).json()

        def counts():
            return client.get(
                "/api/v1/admin/analytics",
                headers={"Authorization": "Bearer " + auth["access_token"]},
            ).json()["feature_usage"]

        before = counts()
        for choice in ["helpful", "slow", "irrelevant", "unclear", "helpful"]:
            result = client.post(route, json={"choice": choice, "consent": True})
            assert result.status_code == 202 and result.json()["recorded"]
        after = counts()
        for choice, expected in {"helpful": 2, "slow": 1, "irrelevant": 1, "unclear": 1}.items():
            feature = "interview_" + choice
            assert after[feature] - before.get(feature, 0) == expected


def test_pilot_feedback_retry_is_idempotent():
    from uuid import uuid4

    from app.admin.models import OperationalEvent, PilotReceipt
    from app.core.database import SessionLocal

    key = str(uuid4())
    with TestClient(app) as client, SessionLocal() as db:
        route = "/api/v1/pilot/feedback"
        headers = {"Idempotency-Key": key}
        rating = {"choice": "helpful", "consent": True}
        before = db.query(OperationalEvent).count()
        for _ in range(2):
            assert client.post(route, headers=headers, json=rating).status_code == 202
        assert (
            client.post(route, headers=headers, json=dict(rating, choice="slow")).status_code == 409
        )
        assert db.get(PilotReceipt, key)
        assert db.query(OperationalEvent).count() == before + 1
