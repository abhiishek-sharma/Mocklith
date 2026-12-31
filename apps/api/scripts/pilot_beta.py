# ruff: noqa: I001
"""Five concurrent, synthetic journeys through the API. No accounts or network except Ollama."""

import argparse
import asyncio
import json
import os
import shutil
import sys

import httpx

# pilot_scenarios selects loopback Ollama and a disposable SQLite database.
os.environ.update(PILOT_PER_ANSWER="true", MOCKLITH_ASSESSMENT_SECONDS="140")
from pilot_scenarios import persona, steps  # noqa: E402
from pilot_load import app, scratch  # noqa: E402
from pilot_results import timing  # noqa: E402
from app.core.config import get_settings  # noqa: E402


async def run(args):
    settings = get_settings()
    if not (
        settings.mocklith_incremental_grading
        and settings.mocklith_compact_lesson_scores
        and settings.mocklith_local_probes_only
        and settings.mocklith_ollama_url == "http://127.0.0.1:11434/v1"
        and not settings.mocklith_grading_url
        and scratch.name in str(settings.database_url)
    ):
        raise ValueError("Need the isolated local pilot configuration")
    users = [persona(i - 1) for i in args.profiles]
    for user in users:
        user.update(errors=[], interval=args.interval, incremental=True, short_lessons=True)
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://localhost", trust_env=False
        ) as client,
    ):
        interview, report, lesson, grade = steps(client, args, live=True)

        async def stage(fn, p):
            try:
                if shutil.disk_usage(scratch.name).free < 512 * 1024**2:
                    raise RuntimeError("Insufficient disk space to continue the rehearsal")
                await fn(p)
            except Exception as exc:
                p["errors"].append([fn.__name__, type(exc).__name__])
                print(
                    p["id"],
                    fn.__name__,
                    type(exc).__name__,
                    str(exc)[:100],
                    file=sys.stderr,
                    flush=True,
                )

        await asyncio.gather(*(stage(lesson, p) for p in users))
        await asyncio.gather(*(stage(interview, p) for p in users))
        print("Sessions completed", sum("state" in p for p in users), file=sys.stderr, flush=True)
        # No wait between the last answer and the report. Exercise lesson contention.
        await asyncio.gather(
            *(stage(report, p) for p in users if "state" in p),
            *(stage(grade, p) for p in users if "lesson" in p),
        )
        book = app.state.answer_grades
        data = dict(
            synthetic=True,
            interval=args.interval,
            model=settings.mocklith_interview_model,
            counters={
                k: getattr(book, k)
                for k in ("started", "joined", "reused", "failed", "queued", "deferred")
            },
        )
        data["seconds"] = {
            k: timing([t for p in users for t in p["seconds"].get(k, [])])
            for k in ("interview/turn", "interview/assessment", "evaluation/report", "coach/check")
        }
        data["participants"] = []
        for p in users:
            evaluations = p.get("report", {}).get("question_evaluations", [])
            if len(evaluations) != 6 or "feedback" not in p or "state" not in p:
                p["errors"].append(["journey", "incomplete"])
            elif "live_score" in p and evaluations[1]["score"] != p["live_score"]:
                p["errors"].append(["review", "score mismatch"])
            data["participants"].append(
                dict(
                    id=p["id"],
                    completed="state" in p,
                    role=p["role"],
                    stage=p["stage"],
                    errors=p["errors"],
                    live=p.get("live_score"),
                    report=p.get("report", {}).get("overall_score"),
                    lesson=p.get("feedback", {}).get("grade"),
                    lesson_style=p["lesson_move"],
                    answers=[
                        dict(
                            skill=q["skill"],
                            question=q["question"],
                            answer=q["answer"],
                            style="probe" if q["probe"] else p["moves"][q["slot"]],
                            score=g["score"],
                            feedback=g["evaluation"],
                        )
                        for q, g in zip(p.get("pairs", []), evaluations, strict=False)
                    ],
                )
            )
        data["complete"] = not any(p["errors"] for p in users)
        data["latency_pass"] = data["complete"] and all(
            data["seconds"][route].get("p95", float("inf")) <= target
            for route, target in (
                ("interview/turn", 3),
                ("interview/assessment", 20),
                ("evaluation/report", 60),
                ("coach/check", 60),
            )
        )
        print(json.dumps(data, indent=2, ensure_ascii=False))
        return data["latency_pass"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--interval", type=int, default=32, choices=range(0, 111))
    parser.add_argument("--profiles", type=int, nargs=5, default=[2, 3, 6, 9, 11])
    args = parser.parse_args()
    if len(set(args.profiles)) != 5 or any(not 1 <= n <= 100 for n in args.profiles):
        parser.error("Choose five distinct profile numbers from 1 to 100")
    raise SystemExit(0 if asyncio.run(run(args)) else 1)
