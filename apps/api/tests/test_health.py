"""Health endpoint tests for Mocklith API."""

from fastapi.testclient import TestClient

from app.main import app


def test_health_endpoint_returns_ok() -> None:
    with TestClient(app) as client:
        response = client.get("/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["service"] == "mocklith-api"
    assert payload["status"] == "ok"
    assert payload["dependencies"]["database"] == "ok"


def test_a_refused_request_is_explained_without_repeating_it() -> None:
    body = '{"provider_id": "openai", "api_key": "sk-secret", "model": "half an emoji \\ud83d"}'
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/providers/test", content=body, headers={"Content-Type": "application/json"}
        )
    assert response.status_code == 422
    assert "sk-secret" not in response.text
