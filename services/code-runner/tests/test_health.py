"""Health tests for Mocklith Code Runner."""

from fastapi.testclient import TestClient

from app.main import app


def test_code_runner_health() -> None:
    client = TestClient(app)
    resp = client.get("/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["service"] == "mocklith-code-runner"
    assert data["status"] == "ok"
    assert "python" in data["available_runtimes"]
