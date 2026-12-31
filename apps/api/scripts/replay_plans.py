"""Check structural contracts across the full local JD snapshot. No model or network."""

import argparse
import json
import sqlite3
import subprocess
import tempfile
from collections import Counter
from pathlib import Path

from app.interview.outline import BUDGET, build_plan
from app.interview.role_evidence import Evidence
from app.interview.schemas import CreatePlanRequest
from scripts.review_interviews import BROWSER, DB, ROOT


def check(plan, minutes):
    expected, _ = BUDGET[minutes]
    labels = [c.casefold() for s in plan.stages for c in s.competencies]
    # Coding slots carry the task name until start_interview loads the exercise.
    prompts = [
        (q or c).casefold()
        for s in plan.stages
        for q, c in zip(s.primary_questions, s.competencies, strict=True)
    ]
    return {
        "duration": sum(s.estimated_minutes for s in plan.stages) == minutes,
        "slots": len(labels) == len(prompts) == expected,
        "unique_labels": len(set(labels)) == expected,
        "unique_prompts_or_tasks": len(set(prompts)) == expected,
    }


def analyses_for(db, suffixes=("",)):
    web = ROOT / "apps/web"
    with (
        tempfile.TemporaryDirectory() as tmp,
        sqlite3.connect(db.resolve().as_uri() + "?mode=ro", uri=True) as conn,
    ):
        bundle = Path(tmp) / "browser.cjs"
        subprocess.run(
            [
                web / "node_modules/.bin/esbuild",
                "--bundle",
                "--platform=node",
                "--loader=ts",
                f"--outfile={bundle}",
            ],
            cwd=web,
            check=True,
            input=BROWSER,
            text=True,
        )
        query = conn.execute("select title,description from corpus order by hash")
        while batch := query.fetchmany(100):
            rows = [dict(title=t, description=d + suffix) for t, d in batch for suffix in suffixes]
            analyses = json.loads(
                subprocess.check_output(["node", bundle], input=json.dumps(rows), text=True)
            )
            if len(rows) != len(analyses):
                raise ValueError("Missing parsed descriptions")
            for i in range(0, len(rows), len(suffixes)):
                yield analyses[i : i + len(suffixes)]


DISTRACTORS = {
    "interview_process": "Our interview process\nFirst interviews last 30 minutes.\n"
    "Prepare a short Python demo for the screening call.",
    "perks": "Benefits\nAnnual training allowance.\nOptional courses on "
    "TypeScript, React and Docker.",
    "employer": "About us\nOur infrastructure team builds AI agents, LLM retrieval tools "
    "and data pipelines using SQL and Kubernetes.",
}


def signature(jd):
    plan = build_plan(
        CreatePlanRequest(
            jd_analysis=jd,
            candidate_profile={"skipped": True},
            provider_configs=[],
            instant_opening=True,
            duration_minutes=60,
        )
    )
    return [
        (c, q)
        for stage in plan.stages
        for c, q in zip(stage.competencies, stage.primary_questions, strict=True)
    ]


def replay_distractors(db):
    """Vary only the appended section. Compare ordered competencies and prompts."""
    counts = {k: {"same_analysis": 0, "same_plan": 0} for k in DISTRACTORS}
    suffixes = ["", *["\n\n" + s for s in DISTRACTORS.values()]]
    jobs = 0
    for base, *alternatives in analyses_for(db, suffixes):
        jobs += 1
        original = None
        for key, other in zip(DISTRACTORS, alternatives, strict=True):
            if base == other:
                # Identical inputs to the deterministic planner give the same signature.
                counts[key]["same_analysis"] += 1
                counts[key]["same_plan"] += 1
            else:
                if original is None:
                    original = signature(base)
                counts[key]["same_plan"] += signature(other) == original
    if not jobs:
        raise ValueError("Empty job archive")
    return dict(jobs=jobs, sections=counts)


def replay(db):
    counts = Counter()
    failures = Counter()
    for (jd,) in analyses_for(db):
        counts["jobs"] += 1
        for minutes in BUDGET:
            counts["plans"] += 1
            try:
                req = CreatePlanRequest(
                    jd_analysis=jd,
                    candidate_profile={"skipped": True},
                    provider_configs=[],
                    instant_opening=True,
                    duration_minutes=minutes,
                )
                if minutes == 60:
                    counts["jobs_with_duties"] += bool(Evidence.from_jd(req.jd_analysis).duties)
                result = check(build_plan(req), minutes)
            except (ValueError, IndexError, KeyError) as error:
                failures[type(error).__name__] += 1
                continue
            failures.update(k for k, v in result.items() if not v)
            counts["valid_plans"] += all(result.values())
    if not counts["jobs"]:
        raise ValueError("Empty job archive")
    return dict(counts, failures=failures)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--distractors", action="store_true", help="Check non-role text invariance")
    if parser.parse_args().distractors:
        print(json.dumps(replay_distractors(DB), indent=2))
        raise SystemExit(0)
    report = replay(DB)
    print(json.dumps(report, indent=2))
    if report["failures"]:
        raise SystemExit(1)
