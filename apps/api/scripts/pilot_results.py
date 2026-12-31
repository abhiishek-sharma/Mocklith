"""Publish a synthetic run without assuming an intended response quality is a true grade."""

import argparse
import csv
import json
import math
from collections import Counter, defaultdict
from pathlib import Path
from statistics import mean


def timing(values):
    ordered = sorted(values)
    if not ordered:
        return {}
    return dict(
        n=len(values),
        p50=ordered[math.ceil(0.5 * len(values)) - 1],
        p95=ordered[math.ceil(0.95 * len(values)) - 1],
        maximum=max(values),
        within_60=sum(value <= 60 for value in values),
    )


def write_csv(path, items):
    if items:
        with path.open("w", encoding="utf-8-sig", newline="") as f:
            csvfile = csv.DictWriter(f, fieldnames=items[0].keys())
            csvfile.writeheader()
            for item in items:
                csvfile.writerow(
                    {
                        k: "'" + v
                        if isinstance(v, str) and v.lstrip().startswith(("=", "+", "-", "@"))
                        else v
                        for k, v in item.items()
                    }
                )


def controls(rows, key, threshold):
    scores = defaultdict(list)
    for item in rows:
        if item.get("kind") == "follow-up":
            continue
        scores[item["design"]].append(item[key])
    return {
        k: dict(n=len(vals), mean=round(mean(vals), 1), above=sum(v >= threshold for v in vals))
        for k, vals in scores.items()
    }


def repeated_primary(answers):
    """Contrast the same assessment item in different interviews of the same role."""
    groups = defaultdict(list)
    for answer in answers:
        if answer["kind"] == "primary":
            groups[answer["role"], answer["question"], answer["answer"]].append(answer)
    repeated = [group for group in groups.values() if len(group) > 1]
    varied = [g for g in repeated if len({a["score"] for a in g}) > 1]
    changed = [g for g in varied if len({a["score"] >= 70 for a in g}) > 1]
    return dict(
        groups=len(repeated),
        changed_scores=len(varied),
        crossed_threshold=len(changed),
        examples=[[(a["id"], a["score"]) for a in g] for g in changed],
    )


def summarize(folder, export, lesson_recheck=None):
    people = [json.loads(f.read_text()) for f in sorted(folder.glob("simulation-*.json"))]
    if not people or any(p.get("synthetic") is not True for p in people):
        raise ValueError("Only export synthetic sessions")
    if len({p["id"] for p in people}) != len(people):
        raise ValueError("Duplicate sessions")
    settings = {
        (
            p.get("interval", 0),
            p.get("incremental", False),
            p.get("budget", 140),
            p.get("short_lessons", False),
        )
        for p in people
    }
    if len(settings) != 1:
        raise ValueError("Separate runs with different pacing, grading modes or timeouts")
    interval, incremental, budget, short_lessons = settings.pop()
    journeys, answers, lessons, rechecks = [], [], [], []
    timings = defaultdict(list)
    errors = Counter()
    roles = Counter()
    models = set()
    marks = Counter()
    designs = ("misconception", "uncertain", "concise", "detailed")
    for p in people:
        base = {key: p[key] for key in ("id", "role", "stage", "years", "style")}
        roles[base["role"]] += 1
        r = p.get("report", {})
        feedback = p.get("feedback", {})
        if lesson_recheck:
            check = json.loads((lesson_recheck / (p["id"] + ".json")).read_text())
            if (
                check.get("synthetic") is not True
                or check.get("lessons_only") is not True
                or any(check[k] != p[k] for k in ("id", "model", "budget", "lesson", "prompt"))
            ):
                raise ValueError("Mismatched lesson replay")
            result = check.get("feedback", {})
            rechecks.append(
                dict(
                    id=p["id"],
                    question=p["prompt"],
                    answer=p["lesson"]["answer"],
                    design=designs[p["lesson_move"]],
                    grade=result.get("grade", ""),
                    rating=result.get("rating", ""),
                    **{
                        k: result.get("scores", {}).get(k, "")
                        for k in ("understanding", "reasoning", "clarity")
                    },
                    advice=result.get("improve", ""),
                    seconds=check["seconds"]["coach/check"][-1],
                    errors=" ".join(e[0] for e in check.get("errors", [])),
                )
            )
        for failure in p.get("errors", []):
            errors[failure[0]] += 1
        timings["turn"].extend(p["seconds"].get("interview/turn", []))
        if "interview_seconds" in p:
            timings["interview"].append(p["interview_seconds"])
        if r:
            if r["session_id"] != p["id"] or len(p["pairs"]) != 6:
                raise ValueError("Unmatched report")
            models.add(r["generated_by_model"])
            timings["report"].extend(p["seconds"]["evaluation/report"])
            for q, mark in zip(p["pairs"], r["question_evaluations"], strict=True):
                if (
                    q["question_id"] != mark["question_id"]
                    or q["question"] != mark["question"]
                    or q["answer"] != mark["candidate_response"]
                ):
                    raise ValueError("Transcript mismatch")
                marks[mark["score"]] += 1
                answers.append(
                    dict(
                        **base,
                        kind="follow-up" if q["probe"] else "primary",
                        design="" if q["probe"] else designs[p["moves"][q["slot"]]],
                        question=q["question"],
                        answer=q["answer"],
                        skill=q["skill"],
                        score=mark["score"],
                        feedback=mark["evaluation"],
                        example=mark["ideal_answer"],
                    )
                )
        if feedback:
            timings["lesson"].extend(p["seconds"]["coach/check"])
            lessons.append(
                dict(
                    **base,
                    track=p["track"],
                    lesson=p["lesson"]["lesson"],
                    design=designs[p["lesson_move"]],
                    question=p["prompt"],
                    answer=p["lesson"]["answer"],
                    grade=feedback["grade"],
                    rating=feedback["rating"],
                    **feedback["scores"],
                    advice=feedback["improve"],
                    example=feedback["example"],
                )
            )
        journeys.append(
            dict(
                **base,
                session=p.get("state", {}).get("status", "incomplete"),
                model=r.get("generated_by_model", ""),
                overall=r.get("overall_score", ""),
                report_seconds=p["seconds"].get("evaluation/report", [""])[-1],
                lesson_grade=feedback.get("grade", ""),
                lesson_seconds=p["seconds"].get("coach/check", [""])[-1],
                errors=" ".join(x[0] for x in p.get("errors", [])),
            )
        )
    if len(models) > 1:
        raise ValueError("Separate model runs")
    summary = dict(
        synthetic=True,
        interval=interval,
        incremental=incremental,
        short_lessons=short_lessons,
        budget=budget,
        model=sorted(models),
        attempted=len(people),
        interviews=sum(p["session"] == "completed" for p in journeys),
        reports=sum(p["overall"] != "" for p in journeys),
        graded_answers=len(answers),
        graded_lessons=len(lessons),
        errors=errors,
        stages=Counter(p["stage"] for p in people),
        roles=roles,
        unique_primary=len({a["question"] for a in answers if a["kind"] == "primary"}),
        unique_probes=len({a["question"] for a in answers if a["kind"] == "follow-up"}),
        unique_answers=len({a["answer"] for a in answers}),
        unique_lesson_questions=len({a["question"] for a in lessons}),
        seconds={k: timing(vals) for k, vals in timings.items()},
        marks=marks,
        repeatability=repeated_primary(answers),
        interview_controls=controls(answers, "score", 70),
        lesson_controls=controls(lessons, "grade", 75),
        styles={
            style: round(mean(values), 1)
            for style in sorted({p["style"] for p in people})
            if (
                values := [
                    p["overall"] for p in journeys if p["style"] == style and p["overall"] != ""
                ]
            )
        },
    )
    export.mkdir(exist_ok=True, parents=True)
    if rechecks:
        completed = [r for r in rechecks if not r["errors"] and r["grade"] != ""]
        summary["lesson_recheck"] = dict(
            attempted=len(rechecks),
            completed=len(completed),
            seconds=timing([r["seconds"] for r in completed]),
            lesson_controls=controls(completed, "grade", 75),
        )
        write_csv(export / "lesson-recheck.csv", rechecks)
    for name, rows in [("participants", journeys), ("answers", answers), ("lessons", lessons)]:
        write_csv(export / (name + ".csv"), rows)
    (export / "summary.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False) + "\n")
    payload = json.dumps(
        dict(
            journeys=journeys, answers=answers, lessons=lessons, summary=summary, rechecks=rechecks
        )
    )
    template = Path(__file__).with_name("pilot_transcripts.html").read_text()
    page = template.replace("__DATA__", payload.replace("<", r"\u003c"))
    (export / "index.html").write_text(page)
    return summary


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("run", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--lesson-recheck", type=Path)
    args = parser.parse_args()
    print(json.dumps(summarize(args.run, args.output, args.lesson_recheck), indent=2))
