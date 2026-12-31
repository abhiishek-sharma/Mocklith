"""Loopback-only HTTP rehearsal against an isolated Uvicorn process and disposable DB."""

import argparse
import asyncio
import json
import os
import socket
import sqlite3
import subprocess
import sys
import time
from contextlib import AsyncExitStack
from pathlib import Path

import httpx

# Override any external inference or storage configuration before importing the app.
os.environ.update(
    MOCKLITH_OLLAMA_URL="http://127.0.0.1:11434/v1",
    MOCKLITH_LIVE_REPLICAS="",
    MOCKLITH_ENV="production",
    MOCKLITH_PREWARM_LIVE="false",
)
from pilot_load import cohort, scratch  # noqa: E402


async def exercise(size, warm, *, scenario=None):
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
        child = subprocess.Popen(
            [
                sys.executable,
                "-m",
                "uvicorn",
                "scripts.pilot_server:measured",
                "--fd",
                str(sock.fileno()),
                "--no-access-log",
                "--log-level",
                "warning",
                "--proxy-headers",
                "--forwarded-allow-ips",
                "127.0.0.1",
                "--timeout-keep-alive",
                "120",
            ],
            pass_fds=(sock.fileno(),),
        )
        try:
            async with AsyncExitStack() as stack:
                # Independent pools avoid linear scans of a single 1,000-socket
                # client pool for every transport event.
                browsers = [
                    await stack.enter_async_context(
                        httpx.AsyncClient(
                            base_url=f"http://127.0.0.1:{port}",
                            trust_env=False,
                            timeout=(
                                int(os.getenv("MOCKLITH_ASSESSMENT_SECONDS", "140")) + 30
                                if scenario
                                else 60
                            ),
                            limits=httpx.Limits(
                                max_connections=25,
                                max_keepalive_connections=25,
                                keepalive_expiry=120,
                            ),
                        )
                    )
                    for _ in range(0, size, 25)
                ]
                client = browsers[0]
                deadline = time.monotonic() + 40
                while child.poll() is None and time.monotonic() < deadline:
                    try:
                        if (await client.get("/pilot-readiness")).status_code == 404:
                            break
                    except httpx.ConnectError:
                        pass
                    await asyncio.sleep(0.2)
                else:
                    raise RuntimeError("Pilot server failed to start")
                if warm:
                    # Establish persistent connections first, as when candidates
                    # have the interview page open before the scheduled start.
                    before = time.monotonic()
                    for index, browser in enumerate(browsers):
                        replies = await asyncio.gather(
                            *(
                                browser.get("/pilot-readiness")
                                for _ in range(min(25, size - 25 * index))
                            )
                        )
                        assert all(reply.status_code == 404 for reply in replies)
                    print(
                        "Connection setup seconds", round(time.monotonic() - before, 3), flush=True
                    )
                if scenario:
                    return await scenario(client)
                completed = await cohort(browsers, size, True, network=True)
        finally:
            child.terminate()
            try:
                child.wait(10)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait()
    with sqlite3.connect(Path(scratch.name) / "pilot.db") as db:
        counts = dict(
            db.execute(
                "SELECT feature, count(*) FROM operational_events "
                "WHERE event_type='pilot_feedback' GROUP BY feature"
            )
        )
        print(json.dumps({"persisted": counts}), flush=True)
    return completed and sum(counts.values()) == size


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("users", type=int, choices=None)
    parser.add_argument(
        "--warm", action="store_true", help="Open client connections before the burst"
    )
    args = parser.parse_args()
    if not 1 <= args.users <= 1000:
        raise SystemExit("Use 1–1000 users")
    raise SystemExit(0 if asyncio.run(exercise(args.users, args.warm)) else 1)
