"""Many candidates pressing Run at once wait their turn instead of failing each other."""

import asyncio
import os
import shutil
import time

import httpx
import pytest

from app import main
from app.sandbox import RunnerSettings

HEADERS = {"X-Code-Runner-Token": RunnerSettings().code_runner_internal_token}
PROGRAM = {"language": "python", "code": "print(1)"}


async def _post(client: httpx.AsyncClient, payload: dict) -> httpx.Response:
    return await client.post("/execute", json=payload, headers=HEADERS)


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=main.app), base_url="http://runner")


def test_extra_runs_wait_and_health_still_answers(monkeypatch: pytest.MonkeyPatch) -> None:
    active = peak = 0
    real = main.execute_sandboxed

    def tracked(*args):
        nonlocal active, peak
        active += 1
        peak = max(peak, active)
        try:
            return real(*args)
        finally:
            active -= 1

    async def scenario() -> list[httpx.Response]:
        monkeypatch.setattr(main, "_run_slots", asyncio.Semaphore(2))
        monkeypatch.setattr(main, "execute_sandboxed", tracked)
        async with _client() as client:
            runs = [asyncio.create_task(_post(client, PROGRAM)) for _ in range(60)]
            await asyncio.sleep(0.05)
            assert (await client.get("/health")).status_code == 200
            return await asyncio.gather(*runs)

    responses = asyncio.run(scenario())
    assert {r.json()["status"] for r in responses} == {"ok"}
    assert peak == 2


def test_a_full_queue_says_so(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CODE_RUNNER_QUEUE_SECONDS", "0")

    async def scenario() -> httpx.Response:
        slots = asyncio.Semaphore(1)
        await slots.acquire()
        monkeypatch.setattr(main, "_run_slots", slots)
        async with _client() as client:
            return await _post(client, PROGRAM)

    response = asyncio.run(scenario())
    assert response.status_code == 503
    assert "try again" in response.json()["detail"]


@pytest.mark.skipif(shutil.which("go") is None, reason="Go is not installed")
def test_go_uses_a_read_only_shared_cache(tmp_path, monkeypatch: pytest.MonkeyPatch) -> None:
    program = {
        "language": "go",
        "code": 'package main\nimport "fmt"\nfunc main() { fmt.Println("hi") }',
    }

    async def run() -> float:
        started = time.perf_counter()
        async with _client() as client:
            response = await _post(client, program)
        assert response.json()["stdout"] == "hi\n", response.text
        return time.perf_counter() - started

    async def scenario() -> tuple[float, float]:
        monkeypatch.setattr(main, "_run_slots", asyncio.Semaphore(1))
        cold = await run()
        build = await asyncio.create_subprocess_exec(
            "go", "build", "fmt", env={**os.environ, "GOCACHE": str(tmp_path)}
        )
        await build.wait()
        for path in tmp_path.rglob("*"):
            path.chmod(0o555)
        monkeypatch.setenv("CODE_RUNNER_GO_CACHE", str(tmp_path))
        return cold, await run()

    cold, warm = asyncio.run(scenario())
    assert warm < cold
