"""A hostile submission must not reach the runner or the submissions after it."""

import os
import socket
import subprocess
import sys
import time
from collections.abc import Iterator
from pathlib import Path

import httpx
import pytest

pytestmark = pytest.mark.skipif(not sys.platform.startswith("linux"), reason="Linux only")

LEAVE_A_PROGRAM_RUNNING = """
import os, time
if os.fork() == 0:
    os.setsid()
    if os.fork() == 0:
        for descriptor in range(3):
            os.close(descriptor)
        time.sleep(60)
    os._exit(0)
print("left")
"""


@pytest.fixture
def runner(tmp_path: Path) -> Iterator[tuple[int, httpx.Client, Path]]:
    """A real runner process, because it changes settings of the process it lives in."""
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    env = {
        **os.environ,
        "CODE_RUNNER_INTERNAL_TOKEN": "secret-token",
        "CODE_RUNNER_SCRATCH_DIRS": str(tmp_path),
        "TMPDIR": str(tmp_path),
    }
    process = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(port)], env=env
    )
    headers = {"X-Code-Runner-Token": "secret-token"}
    with httpx.Client(base_url=f"http://127.0.0.1:{port}", headers=headers, timeout=30) as client:
        for _ in range(100):
            try:
                client.get("/health")
                break
            except httpx.ConnectError:
                time.sleep(0.1)
        yield process.pid, client, tmp_path
    process.kill()
    process.wait()


def _run(client: httpx.Client, code: str) -> dict:
    return client.post("/execute", json={"language": "python", "code": code}).json()


@pytest.mark.skipif(os.geteuid() == 0, reason="Root can read every process")
def test_submission_cannot_read_the_service_token(runner) -> None:
    pid, client, _ = runner
    result = _run(client, f"print(open('/proc/{pid}/environ').read())")
    assert "PermissionError" in result["stderr"]
    assert "secret-token" not in result["stdout"]


def test_nothing_is_left_behind(runner) -> None:
    pid, client, scratch = runner
    assert _run(client, LEAVE_A_PROGRAM_RUNNING)["stdout"].strip().endswith("left")
    children = Path(f"/proc/{pid}/task/{pid}/children")
    assert children.read_text().split() == []

    _run(client, f"open({str(scratch / 'junk')!r}, 'w').write('x')")
    _run(
        client,
        "import os\nfor _ in range(1500):\n    os.mkdir('d'); os.chdir('d')\nos.chmod('.', 0)\n",
    )
    assert list(scratch.iterdir()) == []
