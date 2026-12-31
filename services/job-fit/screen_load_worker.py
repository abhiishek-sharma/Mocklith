"""Loopback load diagnostic. Synthetic controls, no external applications."""

import concurrent.futures as f
import json
import os
import secrets
import socket
import subprocess
import threading
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

import uvicorn

os.environ.update(
    FIT_THREADS="1",
    MOCKLITH_FIT_TOKEN=secrets.token_hex(32),
    FIT_REQUIRE_APPLICATION="1",
)
server = uvicorn.Server(uvicorn.Config("api:app", log_level="warning"))


def post(i):
    t = time.perf_counter()
    kind = i % 2
    role = [
        "Python backend engineer building APIs with Python, Django and SQL",
        "QA automation engineer with Selenium and Playwright",
    ][kind]
    doc = [
        "Backend developer using Python Django SQL and REST APIs",
        "QA testing automation with Selenium and Playwright",
        "Pastry chef baking bread and cakes",
    ]
    body = (
        {"profile": role, "jobs": doc}
        if path == "score"
        else {
            "pairs": [
                {
                    "profile": role + f", with experience on {i + 1} projects",
                    "document": doc[idx],
                    "shared": 0.6 if idx == kind else 0,
                }
                for idx in (kind, 2)
            ]
        }
    )
    requests = [body]
    if path == "application-fit" and os.getenv("SPLIT_PAIRS") == "1":
        requests = [{"pairs": [pair]} for pair in body["pairs"]]
    barrier.wait()
    scores = []
    try:
        for payload in requests:
            suffix = path
            while True:
                req = Request(
                    f"http://127.0.0.1:{port}/{suffix}",
                    data=json.dumps(payload).encode(),
                    headers={
                        "Authorization": "Bearer " + os.environ["MOCKLITH_FIT_TOKEN"],
                        "Content-Type": "application/json",
                        "Prefer": "respond-async",
                    },
                )
                with urlopen(req, timeout=15) as r:
                    obj = json.load(r)
                    if time.perf_counter() - t > 150:
                        raise TimeoutError
                    if r.status == 200:
                        scores.extend(obj["scores"])
                        break
                    if r.status != 202 or "ticket" not in obj:
                        raise ValueError("bad receipt")
                    suffix = path + "/status"
                    payload = {"ticket": obj["ticket"]}
        ok = (
            (scores.index(max(scores)) == kind)
            if path == "score"
            else (len(scores) == 2 and scores[0] >= 0.90 and scores[1] < 0.90)
        )
        return 200, ok, round(time.perf_counter() - t, 2), [round(s, 3) for s in scores]
    except HTTPError as e:
        return e.code, False, round(time.perf_counter() - t, 2), []
    except (OSError, ValueError, KeyError, TypeError) as e:
        return type(e).__name__, False, round(time.perf_counter() - t, 2), []


with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    worker = threading.Thread(
        target=server.run, kwargs={"sockets": [sock]}, daemon=True
    )
    worker.start()
    try:
        deadline = time.monotonic() + 105
        while not server.started:
            if not worker.is_alive() or time.monotonic() > deadline:
                raise RuntimeError("startup failed")
            time.sleep(0.1)
        for path in ["score", "application-fit"]:
            for n in [10, 20]:
                other = None
                if path == "application-fit" and os.getenv("PILOT_API_PYTHON"):
                    other = subprocess.Popen(
                        [os.environ["PILOT_API_PYTHON"], "scripts/pilot_mixed.py"],
                        cwd=Path(__file__).resolve().parents[2] / "apps/api",
                        env={
                            **os.environ,
                            "PYTHONPATH": ".",
                            "PILOT_USERS": str(n),
                            "MOCKLITH_COMPACT_INFERENCE": "true",
                        },
                    )
                barrier = threading.Barrier(n, timeout=15)
                with f.ThreadPoolExecutor(max_workers=n) as pool:
                    data = list(pool.map(post, range(n)))
                if other and other.wait(timeout=210):
                    raise RuntimeError("Mixed workload failed")
                from collections import Counter

                print(
                    path,
                    n,
                    Counter(d[0] for d in data),
                    sum(d[1] for d in data),
                    max(d[2] for d in data),
                    [d[3] for d in data if d[3]][:5],
                    flush=True,
                )
    finally:
        server.should_exit = True
        worker.join(6)
