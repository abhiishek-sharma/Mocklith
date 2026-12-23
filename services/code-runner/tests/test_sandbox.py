"""Security and functional tests for the isolated Code Runner sandbox."""

import shutil

import pytest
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


def _execute(language: str, code: str, **extra: object) -> dict:
    resp = TestClient(app).post(
        "/execute", headers=_auth_headers(), json={"language": language, "code": code, **extra}
    )
    assert resp.status_code == 200
    return resp.json()


@pytest.mark.skipif(not shutil.which("tsc"), reason="TypeScript is not installed")
def test_typescript_can_read_stdin_with_node_modules() -> None:
    code = (
        "import * as fs from 'fs';\n"
        "const name = fs.readFileSync(0, 'utf8').trim();\n"
        "function greet(who) { return `hi ${who}`; }\n"
        "console.log(greet(name));\n"
    )
    assert _execute("typescript", code, stdin="Asha\n")["stdout"] == "hi Asha\n"
    broken = _execute("typescript", "const total: number = 'three';")
    assert broken["status"] == "compile_error"
    assert "not assignable" in broken["stderr"]


@pytest.mark.skipif(not shutil.which("go"), reason="Go is not installed")
def test_go_program_builds_from_an_empty_cache() -> None:
    code = (
        'package main\nimport "fmt"\nfunc main() { var n int; fmt.Scan(&n); fmt.Println(n * 2) }\n'
    )
    assert _execute("go", code, stdin="21\n")["stdout"] == "42\n"


@pytest.mark.skipif(not shutil.which("javac"), reason="Java is not installed")
def test_java_solution_class_does_not_have_to_be_called_main() -> None:
    code = (
        "class Helper {}\n"
        "public class Solution {\n"
        "  static class Pair {}\n"
        "  public static void main(String[] args) { System.out.println(7); }\n"
        "}\n"
    )
    assert _execute("java", code)["stdout"] == "7\n"


def test_output_that_is_not_utf8_is_still_returned() -> None:
    body = _execute("python", "import sys; sys.stdout.buffer.write(b'ok\\xff')")
    assert body["status"] == "ok"
    assert body["stdout"] == "ok\ufffd"


def test_background_child_does_not_hold_up_the_result() -> None:
    code = "import os, time\nif os.fork() == 0:\n    time.sleep(30)\nprint('done')\n"
    body = _execute("python", code)
    assert body["status"] == "ok"
    assert body["execution_time_ms"] < 3000


def test_runaway_output_is_stopped_and_truncated() -> None:
    body = _execute("python", "while True:\n    print('x' * 1000)")
    assert body["status"] == "runtime_error"
    assert len(body["stdout"]) == RunnerSettings().code_runner_max_output_bytes


def test_later_test_cases_are_skipped_after_a_timeout() -> None:
    cases = [
        {"id": str(i), "name": f"case {i}", "stdin": "", "expected_stdout": ""} for i in range(4)
    ]
    body = _execute("python", "while True:\n    pass", test_cases=cases)
    assert body["status"] == "timeout"
    assert body["execution_time_ms"] < 10_000
    assert [r["stderr"].startswith("Not run") for r in body["test_results"]] == [
        False,
        True,
        True,
        True,
    ]


def test_trailing_spaces_on_a_line_do_not_fail_a_test_case() -> None:
    case = {"id": "1", "name": "rows", "stdin": "", "expected_stdout": "1 2\n3 4"}
    body = _execute("python", "print('1 2 ')\nprint('3 4 ')", test_cases=[case])
    assert body["passed_tests"] == 1


def test_code_with_half_an_emoji_is_refused_with_a_reason() -> None:
    with TestClient(app) as client:
        response = client.post(
            "/execute",
            content='{"language": "python", "source_code": "print(\'\\ud83d\')"}',
            headers={"Content-Type": "application/json"},
        )
    assert response.status_code == 422
