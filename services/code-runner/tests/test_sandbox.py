"""Security and functional tests for the isolated Code Runner sandbox."""

from fastapi.testclient import TestClient

from app.main import app
from app.sandbox import RunnerSettings


def _auth_headers() -> dict[str, str]:
    token = RunnerSettings().code_runner_internal_token
    return {"X-Code-Runner-Token": token}


def test_rejects_unauthorized_execute() -> None:
    client = TestClient(app)
    resp = client.post("/execute", json={"language": "python", "code": "print(1)"})
    assert resp.status_code == 401


def test_python_test_cases_and_env_isolation() -> None:
    client = TestClient(app)
    code = (
        "import os\n"
        "assert 'CODE_RUNNER_INTERNAL_TOKEN' not in os.environ\n"
        "n = int(input().strip())\n"
        "print(n * 2)\n"
    )
    resp = client.post(
        "/execute",
        headers=_auth_headers(),
        json={
            "language": "python",
            "code": code,
            "test_cases": [
                {"id": "tc1", "name": "double 5", "stdin": "5\n", "expected_stdout": "10"},
                {"id": "tc2", "name": "double 21", "stdin": "21\n", "expected_stdout": "42"},
            ],
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["passed_tests"] == 2
    assert body["total_tests"] == 2


def test_infinite_loop_times_out() -> None:
    client = TestClient(app)
    resp = client.post(
        "/execute",
        headers=_auth_headers(),
        json={"language": "python", "code": "while True:\n    pass"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "timeout"
    assert body["timed_out"] is True
