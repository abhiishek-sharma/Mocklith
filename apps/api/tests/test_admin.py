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
