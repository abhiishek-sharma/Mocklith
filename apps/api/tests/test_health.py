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
