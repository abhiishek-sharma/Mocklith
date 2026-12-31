"""Local-only synthetic cohort. No registrations, invitations, or submissions."""

import argparse
import asyncio
import json
import math
import os
import statistics
import tempfile
import time
from collections import Counter
from pathlib import Path
from uuid import uuid4

import httpx

# Never touch an operational database, even when run from a configured checkout.
scratch = tempfile.TemporaryDirectory(prefix="mocklith-pilot-")
os.environ["DATABASE_URL"] = f"sqlite:///{Path(scratch.name) / 'pilot.db'}"

from app.core.config import get_settings  # noqa: E402
from app.main import app  # noqa: E402

PEOPLE = [
    (
        "Customer Success Manager",
        "Onboarding",
        "I paired each new customer with a mentor during their first week.",
    ),
    (
        "Backend Engineer",
        "Caching",
        "I used Redis with a short expiry and invalidated keys after writes.",
    ),
    (
        "QA Engineer",
        "Test automation",
        "I used Playwright to reproduce an intermittent checkout failure.",
    ),
    (
        "Data Scientist",
        "Model validation",
        "I split the dataset by date to prevent leakage from future events.",
    ),
    (
        "Product Manager",
        "Research",
        "I interviewed eight users who left before finishing checkout.",
    ),
]


RESPONSES = [
    "I compared the results with a second group before adopting the change.",
    "A colleague disagreed, so I proposed a small trial with agreed success criteria.",
    "We compared the trial outcomes and chose the approach with fewer errors.",
    "I owned the rollout and wrote a checklist so colleagues could repeat it.",
    "I reviewed incidents weekly with the team to catch regressions.",
]


async def cohort(client, size, full, *, network=False):
    started = time.perf_counter()
    active = peak = 0
    durations = {}
    sources = Counter()

    async def candidate(index):
        browser = client[index // 25] if network else client
        role, skill, answer = PEOPLE[index % len(PEOPLE)]
        user = f"synthetic-{size}-{index}"
        headers = {"X-Mocklith-Client": user}
        if network:
            # Trusted loopback proxy simulation, 25 tabs per source address.
            headers["X-Forwarded-For"] = f"192.0.2.{index // 25 + 1}"
            answer += f" I tracked {index + 11} cases."
        inputs = dict(
            jd_analysis=dict(
                job_title=role,
                seniority="mid",
                role_type=role,
                raw_summary=skill,
                technical_competencies=[skill],
            ),
            candidate_profile=dict(skipped=True),
        )
        latencies = {}

        async def post(step, **payload):
            nonlocal active, peak
            active += 1
            peak = max(peak, active)
            before = time.perf_counter()
            res = await browser.post(
                "/api/v1/interview/" + step,
                json=dict(provider_configs=[], **payload),
                headers=headers,
            )
            active -= 1
            latencies[step] = round(time.perf_counter() - before, 3)
            durations.setdefault(step, []).append(latencies[step])
            res.raise_for_status()
            if step.endswith("/stream"):
                assert "event: done" in res.text, res.text[:120]
                item = json.loads(res.text.split("event: state\ndata: ")[1].splitlines()[0])
            else:
                item = res.json()
            if step.startswith("turn") and item["state"]["status"] != "completed":
                assert item["state"]["id"] == user
                sources["model" if item.get("meta") else "local"] += 1
            return item

        plan = await post("plan", **inputs, interview_type="behavioral")
        initial = dict(**inputs, id=user, title=role, status="ready", interview_plan=plan["plan"])
        start = await post("start", state=initial)
        assert start["interviewer_message"] == plan["plan"]["opening_question"]
        probe = await post("turn/stream", state=start["state"], candidate_answer=answer)
        assert probe["transition_action"] == "follow_up"
        state = probe["state"]
        assert state["id"] == user and state["turns"][-2]["content"] == answer
        assert state["turns"][-1]["content"] != start["interviewer_message"]
        additional = []
        if full:
            for response in RESPONSES:
                result = await post("turn", state=state, candidate_answer=response)
                state = result["state"]
                assert state["id"] == user
                if state["status"] != "completed":
                    additional.append((bool(result.get("meta")), latencies["turn"]))
            assert len(additional) == 4 and len(state["turns"]) == 13
            done = result
            rating = {
                "choice": ["helpful", "irrelevant", "slow", "unclear", "helpful"][index % 5],
                "consent": True,
            }
            vote_headers = {**headers, "Idempotency-Key": str(uuid4())}
            for _ in range(2 if network and index % 10 == 0 else 1):
                vote = await browser.post(
                    "/api/v1/pilot/feedback", json=rating, headers=vote_headers
                )
                assert vote.status_code == 202 and vote.json()["recorded"]
        else:
            done = await post("turn", state=state, end_early=True)
        assert done["state"]["status"] == "completed"
        return (
            latencies,
            bool(plan["meta"]),
            bool(probe["meta"]),
            probe["interviewer_message"],
            additional,
        )

    results = await asyncio.gather(*(candidate(i) for i in range(size)), return_exceptions=True)
    errors = [str(r)[:140] for r in results if isinstance(r, Exception)]
    passed = [r for r in results if not isinstance(r, Exception)]
    summary = dict(
        users=size,
        completed=len(passed),
        errors=errors[:2],
        model_plans=sum(p[1] for p in passed),
        model_probes=sum(p[2] for p in passed),
    )
    for step in ("plan", "start", "turn/stream"):
        times = sorted(p[0][step] for p in passed)
        if times:
            summary[step] = dict(
                median=round(statistics.median(times), 3),
                p95=times[math.ceil(0.95 * len(times)) - 1],
                max=times[-1],
            )
    if full:
        followups = [(p[2], p[0]["turn/stream"]) for p in passed] + [
            turn for p in passed for turn in p[4]
        ]
        summary["synthetic_votes"] = len(passed)
        summary["model_questions_after_answers"] = sum(bool(item[0]) for item in followups)
        summary["questions_after_answers"] = len(followups)
        summary["max_after_answer"] = max((item[1] for item in followups), default=None)
    if network:
        summary["peak_in_flight"] = peak
        summary["elapsed"] = round(time.perf_counter() - started, 3)
        summary["turn_sources"] = dict(sources)
        summary["requests_before_feedback"] = sum(map(len, durations.values()))
        summary["unique_first_probes"] = len({p[3] for p in passed})
        timings = sorted(durations.get("turn", []))
        if timings:
            summary["later_turn_p95"] = timings[math.ceil(0.95 * len(timings)) - 1]
    print(json.dumps(summary), flush=True)
    if size <= 5:
        for r in passed:
            print("model" if r[2] else "fallback", r[3][:200], flush=True)
    return len(passed) == size and (size > 5 or all(p[1] and p[2] for p in passed))


async def run(sizes, full):
    url = httpx.URL(get_settings().mocklith_ollama_url)
    if get_settings().mocklith_live_replicas.strip() or url.host not in {
        "localhost",
        "127.0.0.1",
        "::1",
    }:
        raise SystemExit("Use an isolated local Ollama instance.")
    then = time.perf_counter()
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://testserver"
        ) as client,
    ):
        print(
            f"Startup {time.perf_counter() - then:.2f}s, preload {app.state.live_preload}",
            flush=True,
        )
        results = [await cohort(client, n, full) for n in sizes]
    return all(results)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("sizes", type=int, nargs="*", default=[5])
    parser.add_argument(
        "--full",
        action="store_true",
        help="Finish six answers and submit synthetic choices in the temporary DB",
    )
    args = parser.parse_args()
    if not all(1 <= n <= 100 for n in args.sizes):
        parser.error("Use 1–100 synthetic users per burst.")
    raise SystemExit(0 if asyncio.run(run(args.sizes, args.full)) else 1)
