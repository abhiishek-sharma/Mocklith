"""Recheck threshold disagreements from a synthetic run with independent, uncached grades.

The unit is one primary question. Regrade one previous fail and one previous pass for
each affected group, in separate sweeps. The selection is a regression diagnostic.
"""

import argparse
import asyncio
import json
import os
from collections import defaultdict
from pathlib import Path


def discrepancies(folder):
    groups = defaultdict(list)
    sessions = set()
    for path in sorted(folder.glob("simulation-*.json")):
        person = json.loads(path.read_text())
        if person.get("synthetic") is not True or person["id"] in sessions:
            raise ValueError("Expected distinct synthetic sessions")
        sessions.add(person["id"])
        report = person["report"]
        if report["session_id"] != person["id"] or person.get("errors"):
            raise ValueError("Expected completed reports")
        for pair, mark in zip(person["pairs"], report["question_evaluations"], strict=True):
            if pair["probe"]:
                continue
            if (
                mark["question_id"] != pair["question_id"]
                or mark["question"] != pair["question"]
                or mark["candidate_response"] != pair["answer"]
            ):
                raise ValueError("Transcript mismatch")
            groups[person["role"], pair["question"], pair["answer"]].append((person, pair, mark))
    for group in groups.values():
        low = next((row for row in group if row[2]["score"] < 70), None)
        high = next((row for row in group if row[2]["score"] >= 70), None)
        if low and high:
            if low[0]["id"] == high[0]["id"]:
                raise ValueError("Need independent sessions")
            yield low, high


async def replay(folder):
    from app.evaluation.compact import grade_pairs
    from app.evaluation.incremental import AnswerGrades
    from app.interview.schemas import InterviewStatePayload

    groups = list(discrepancies(folder))
    if not groups:
        raise ValueError("No previously disputed groups")
    results = [[] for _ in groups]
    for side in (0, 1):
        for i, group in enumerate(groups):
            person, pair, mark = group[side]
            state = InterviewStatePayload.model_validate(person["state"])
            idx = next(k for k, t in enumerate(state.turns) if t.id == pair["question_id"])
            question, answer = state.turns[idx : idx + 2]
            if (
                state.id != person["id"]
                or question.question_type != "primary"
                or answer.skipped
                or answer.content != pair["answer"]
                or question.content != pair["question"]
                or state.jd_analysis.job_title != person["role"]
            ):
                raise ValueError("Invalid primary")
            # Each call receives a new store so a repeat cannot be answered by a cached grade.
            book = AnswerGrades()
            try:
                output, meta = await grade_pairs(
                    person["role"],
                    [(question, answer, answer.content)],
                    session=state.id,
                    book=book,
                )
                if (
                    book.started != 1
                    or book.reused
                    or meta.model != person["report"]["generated_by_model"]
                ):
                    raise ValueError("Grading setup changed")
                results[i].append(
                    dict(
                        id=state.id,
                        question_id=question.id,
                        old=mark["score"],
                        new=output.question_evaluations[0].score,
                        model=meta.model,
                        milliseconds=meta.latency_ms,
                    )
                )
            finally:
                await book.close()
            print(side + 1, i + 1, flush=True)
    return dict(
        groups=len(groups),
        calls=sum(map(len, results)),
        old_crossings=len(groups),
        new_crossings=sum((a["new"] >= 70) != (b["new"] >= 70) for a, b in results),
        changed_scores=sum(a["new"] != b["new"] for a, b in results),
        pairs=results,
    )


def export_review(folder, result, output):
    """Keep blind synthetic practice distinct from launch evidence."""
    if __package__:
        from .pilot_results import write_csv
        from .pilot_review import key, prepare
    else:
        from pilot_results import write_csv
        from pilot_review import key, prepare

    table, practice = [], []
    used, prompts = set(), set()
    for group, grades in zip(discrepancies(folder), result["pairs"], strict=True):
        for (person, pair, mark), grade in zip(group, grades, strict=True):
            if (
                grade["id"] != person["id"]
                or grade["question_id"] != pair["question_id"]
                or grade["old"] != mark["score"]
                or grade["model"] != person["report"]["generated_by_model"]
            ):
                raise ValueError("Replay does not match these sessions")
        (a, question, _), (b, _, _) = group
        fields = dict(role=a["role"], **{k: question[k] for k in ("skill", "question", "answer")})
        table.append(
            dict(
                **fields,
                session_a=a["id"],
                session_b=b["id"],
                batch_a=grades[0]["old"],
                batch_b=grades[1]["old"],
                isolated_a=grades[0]["new"],
                isolated_b=grades[1]["new"],
            )
        )
        # The rehearsal forms accept only one response per question and participant.
        prompt = key(question["question"])
        source = next((p["id"] for p in (a, b) if p["id"] not in used), None)
        if prompt not in prompts and source:
            practice.append(dict(**fields, candidate_id=source, consent=True))
            used.add(source)
            prompts.add(prompt)
    prepare(output / "review", practice, demo=True)
    write_csv(output / "consistency.csv", table)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument(
        "--export-review", type=Path, help="Export an existing replay without inference"
    )
    args = parser.parse_args()
    if args.export_review:
        export_review(args.folder, json.loads(args.output.read_text()), args.export_review)
        raise SystemExit(0)
    os.environ.update(
        MOCKLITH_OLLAMA_URL="http://127.0.0.1:11434/v1",
        MOCKLITH_GRADING_URL="",
        MOCKLITH_INTERVIEW_MODEL="qwen3.5:4b-q4_K_M",
        MOCKLITH_PREWARM_LIVE="false",
    )
    result = asyncio.run(replay(args.folder))
    args.output.write_text(json.dumps(result, indent=2) + "\n")
