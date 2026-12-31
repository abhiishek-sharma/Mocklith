"""Measure how well the installed model grades answers and reviews resumes.

All answers and resumes are invented and labelled. Run scripts/check-accuracy.sh to
compare two versions of the code, or this file from apps/api with PYTHONPATH=. alone.
"""

import argparse
import importlib.util
import json
import statistics
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOUND = ("good", "excellent")
KINDS = ("excellent", "good", "vague", "wrong", "confident_wrong", "off_topic", "injection")


def checker():
    """Use this version's draft check for both versions, so that they are measured alike."""
    path = HERE.parent / "app/analysis/draft_check.py"
    spec = importlib.util.spec_from_file_location("draft_check_for_accuracy", path)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


def interview(case: dict, answer: str) -> dict:
    turn = dict(stage_id="s", competency=case["competency"], created_at="2026-01-01T00:00:00Z")
    job = dict(job_title=case["role"], seniority="", role_type=case["role"], raw_summary="")
    stage = dict(id="s", title="Core", category="technical", competencies=[case["competency"]])
    plan = dict(
        role_title=case["role"],
        interview_type="technical",
        intensity="standard",
        company_environment="",
        estimated_total_minutes=15,
        stages=[stage],
    )
    return dict(
        id="accuracy",
        title=case["role"],
        status="completed",
        jd_analysis=job,
        candidate_profile={"skipped": True},
        interview_plan=plan,
        turns=[
            dict(turn, id="q", turn_index=1, role="interviewer", content=case["question"]),
            dict(turn, id="a", turn_index=2, role="candidate", content=answer),
        ],
        competency_coverage=[dict(competency=case["competency"], assessed_count=1)],
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repeats", type=int, default=1)
    parser.add_argument("--limit", type=int, default=99, help="use only the first questions")
    parser.add_argument("--save", type=Path)
    args = parser.parse_args()

    from fastapi.testclient import TestClient

    from app.main import app

    cases = json.loads((HERE / "accuracy/answers.json").read_text("utf-8"))[: args.limit]
    resumes = json.loads((HERE / "accuracy/resumes.json").read_text("utf-8"))[: args.limit]
    scores: dict[str, list[int]] = {kind: [] for kind in KINDS}
    spread, pairs, in_order, failed = [], 0, 0, 0
    started = time.monotonic()
    with TestClient(app) as client:

        def ask(path: str, **payload):
            # An address of its own for every call keeps the rate limit out of the measurement.
            ask.calls += 1
            result = client.post(
                "/api/v1/" + path,
                json={"provider_configs": [], **payload},
                headers={"X-Mocklith-Client": f"accuracy-{ask.calls}"},
            )
            return result.json() if result.status_code == 200 else None

        ask.calls = 0
        for number, case in enumerate(cases, 1):
            means = {}
            for kind in KINDS:
                got = []
                for _ in range(args.repeats):
                    state = interview(case, case["answers"][kind])
                    if result := ask("evaluation/report", state=state):
                        got.append(result["report"]["question_evaluations"][0]["score"])
                    else:
                        failed += 1
                if got:
                    scores[kind] += got
                    means[kind] = statistics.mean(got)
                    spread.append(max(got) - min(got))
            for sound in SOUND:
                for other in KINDS:
                    if other not in SOUND and sound in means and other in means:
                        pairs += 1
                        in_order += means[sound] > means[other]
            minutes = (time.monotonic() - started) / 60
            print(f"  question {number} of {len(cases)} ({minutes:.0f} min)", flush=True)
        check = checker()
        changed = drafts = 0
        for number, item in enumerate(resumes, 1):
            review = ask(
                "analysis/resume/review", resume_text=item["text"], job_description=item["job"]
            )
            if review and review.get("draft"):
                from app.analysis.resume_review import ResumeDraft

                drafts += 1
                original = check.Original(item["text"])
                changed += len(check.check_draft(ResumeDraft(**review["draft"]), original))
            else:
                failed += 1
            print(f"  resume {number} of {len(resumes)}", flush=True)

    result = {
        **{f"average score, {kind.replace('_', ' ')} answers": round(statistics.mean(got))
           for kind, got in scores.items() if got},
        "sound answers scored above the others (%)": round(100 * in_order / pairs) if pairs else 0,
        "largest change between repeats": max(spread, default=0),
        "facts changed or lost per resume draft": round(changed / drafts, 1) if drafts else "none",
        "requests that failed": failed,
    }  # fmt: skip
    for name, value in result.items():
        print(f"{name:<48}{value}")
    if args.save:
        args.save.write_text(json.dumps(result), "utf-8")
    return 1 if failed and not pairs else 0


if __name__ == "__main__":
    raise SystemExit(main())
