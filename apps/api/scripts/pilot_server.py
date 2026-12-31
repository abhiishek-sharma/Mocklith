"""Timing wrapper only for scripts/pilot_http.py. Emits aggregate metrics upon shutdown."""

import json
import math
from time import perf_counter

from app.main import app

active = peak = 0
timings = {}


async def measured(scope, receive, send):
    global active, peak
    if scope["type"] != "http":
        await app(scope, receive, send)
        if scope["type"] == "lifespan":
            print(
                json.dumps(
                    {
                        "peak_inside_asgi": peak,
                        "incremental": {
                            k: getattr(app.state.answer_grades, k)
                            for k in ("started", "reused", "joined", "failed", "queued", "deferred")
                        },
                        "server_p95": {
                            name: round(sorted(values)[math.ceil(0.95 * len(values)) - 1], 3)
                            for name, values in timings.items()
                        },
                    }
                ),
                flush=True,
            )
        return
    start = perf_counter()
    active += 1
    peak = max(peak, active)
    try:
        await app(scope, receive, send)
    finally:
        active -= 1
        path = scope["path"]
        if path.startswith("/api/v1/"):
            timings.setdefault(path, []).append(perf_counter() - start)
