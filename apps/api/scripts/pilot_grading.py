"""Offline pass/fail audit for the installed local grader, with no answer text in logs.

Use --mohler with the public raw open-ended split, or --reviews with a private
JSONL file of consented, de-identified, independently reviewed interview answers.
Never consider the education proxy for a launch decision.
"""

import argparse
import asyncio
import hashlib
import json
import math
import os
import time
from collections import Counter, defaultdict
from pathlib import Path


def key(text):
    return hashlib.sha256(" ".join(text.casefold().split()).encode()).hexdigest()


def mohler(folder):
    # Require the whole split, then pick one answer per distinct question
    # without looking at either grader's scores or the instructor's answer.
    grouped = defaultdict(list)
    seen = set()
    for path in sorted(folder.glob("page*.json")):
        page = json.loads(path.read_text())
        for record in page["rows"]:
            index = record["row_idx"]
            if index in seen:
                raise ValueError("Duplicate source row")
            seen.add(index)
            item = record["row"]
            grouped[key(item["question"])].append((key(f"mocklith-v1-{index}"), item))
    if seen != set(range(2273)):
        raise ValueError("Expected 2,273 raw open-ended answers")
    for group in sorted(grouped):
        _, row = min(grouped[group], key=lambda pair: pair[0])
        yield dict(
            role="Software Engineer",
            skill="Computer science",
            question=row["question"],
            answer=row["student_answer"],
            expected=row["score_avg"] >= 3.5,
            dispute=(row["score_grader_1"] >= 3.5) != (row["score_grader_2"] >= 3.5),
        )


def reviews(path):
    people, questions = set(), set()
    for text in path.read_text().splitlines():
        item = json.loads(text)
        question = key(item["question"])
        for field in ("reviewer_a", "reviewer_b", "candidate_id"):
            item[field] = item[field].strip().casefold()
        if item["candidate_id"] in people or question in questions:
            raise ValueError("Use one independent answer per person and prompt")
        questions.add(question)
        people.add(item["candidate_id"])
        if not item["candidate_id"] or not all(
            item[k].strip()
            for k in ("role", "skill", "question", "answer", "reviewer_a", "reviewer_b")
        ):
            raise ValueError("Incomplete review")
        if item["reviewer_a"] == item["reviewer_b"]:
            raise ValueError("Two independent reviewers required")
        if any(type(item[k]) is not bool for k in ("pass_a", "pass_b")):
            raise ValueError("Expected boolean judgements")
        dispute = item["pass_a"] != item["pass_b"]
        expected = item.get("adjudicated_pass") if dispute else item["pass_a"]
        if type(expected) is not bool:
            raise ValueError("Adjudicate disagreements before running")
        yield dict(item, dispute=dispute, expected=expected)


def lower(correct, total):
    # Lower end of the two-sided 95% Wilson interval.
    if not total:
        return 0
    z = 1.96
    p = correct / total
    return (
        p + z * z / (2 * total) - z * math.sqrt((p * (1 - p) + z * z / (4 * total)) / total)
    ) / (1 + z * z / total)


def summary(rows):
    counts = Counter((r["expected"], r["passed"]) for r in rows)
    correct = counts[True, True] + counts[False, False]
    n = len(rows)
    return dict(
        n=n,
        correct=correct,
        errors=sum(r["passed"] is None for r in rows),
        false_pass=counts[False, True],
        false_fail=counts[True, False],
        human_disagreement=sum(r["dispute"] for r in rows),
        accuracy=round(correct / n, 4) if n else None,
        lower95=round(lower(correct, n), 4) if n else None,
    )


async def evaluate(item):
    from pilot_mixed import state

    from app.evaluation.schemas import GenerateReportRequest
    from app.evaluation.service import generate_interview_report

    payload = state(0, True)
    role, skill = item["role"], item["skill"]
    payload["title"] = payload["interview_plan"]["role_title"] = role
    payload["current_competency"] = skill
    payload["jd_analysis"].update(
        job_title=role, role_type=role, technical_competencies=[skill], raw_summary=skill
    )
    payload["interview_plan"]["stages"][0].update(title=skill, competencies=[skill])
    for turn in payload["turns"]:
        turn["competency"] = skill
    payload["turns"][0]["content"] = payload["current_question"] = item["question"]
    payload["turns"][1]["content"] = item["answer"]
    request = GenerateReportRequest(state=payload, provider_configs=[])
    result = await generate_interview_report(request)
    return result.report.overall_score


async def run(args):
    items = list(mohler(args.mohler) if args.mohler else reviews(args.reviews))
    if not items:
        raise ValueError("Empty evaluation set")
    from pilot_mixed import app

    from app.core.config import get_settings

    settings = get_settings()
    if not settings.mocklith_compact_inference:
        raise ValueError("Compact grader required")
    if settings.mocklith_grading_url or settings.mocklith_ollama_url != "http://127.0.0.1:11434/v1":
        raise ValueError("Only local inference allowed")
    print(
        json.dumps(
            dict(
                source="education proxy" if args.mohler else "reviewed interview",
                model=settings.mocklith_interview_model,
                incremental=settings.mocklith_incremental_grading,
                batch=settings.mocklith_batch_reports and not settings.mocklith_incremental_grading,
                planned=len(items),
            )
        ),
        flush=True,
    )
    rows = []
    async with app.router.lifespan_context(app):
        for i, item in enumerate(items):
            start = time.monotonic()
            score = error = None
            try:
                score = await evaluate(item)
            except Exception as exc:
                error = type(exc).__name__
            row = dict(
                index=i,
                expected=item["expected"],
                dispute=item["dispute"],
                passed=score >= 70 if score is not None else None,
                score=score,
                error=error,
                elapsed=round(time.monotonic() - start, 2),
            )
            print(json.dumps(row), flush=True)
            rows.append(row)
    print(json.dumps(audit(rows, bool(args.reviews))))


def audit(rows, reviewed):
    result = summary(rows)
    groups = {
        label: summary([r for r in rows if r["expected"] == value])
        for label, value in [("pass", True), ("fail", False)]
    }
    # Independently bound the two error directions to avoid majority-class wins.
    result["meets_grading_floor"] = reviewed and all(
        g["n"] >= 100 and lower(g["correct"], g["n"]) >= 0.90 for g in groups.values()
    )
    return dict(overall=result, by_label=groups)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--mohler", type=Path)
    source.add_argument("--reviews", type=Path)
    os.environ["MOCKLITH_COMPACT_INFERENCE"] = "true"
    asyncio.run(run(parser.parse_args()))
