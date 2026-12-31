"""Measure hosted inference on synthetic answers, counting any non-model fallbacks."""

import json
import time
from statistics import median

from fastapi.testclient import TestClient

from app.main import app

ANSWERS = [
    "I created a Salesforce dashboard that flagged overdue tasks and reduced delays 30%.",
    "I paired each new customer with a mentor during their first week.",
    "I improved the process a lot.",
    "I built a checklist for new administrators and scheduled check-ins after seven days.",
    "I created training videos and checked retention by cohort.",
]


def check(client: TestClient) -> None:
    def post(path: str, **kwargs):
        then = time.monotonic()
        response = client.post("/api/v1/interview/" + path, json={"provider_configs": [], **kwargs})
        elapsed = time.monotonic() - then
        response.raise_for_status()
        if path.endswith("/stream"):
            result = json.loads(response.text.split("event: state\ndata: ")[1].splitlines()[0])
        else:
            result = response.json()
        model = (result.get("meta") or {}).get("model", "no inference")
        print(path, f"{elapsed:.3f}s", model, result.get("interviewer_message", ""), flush=True)
        return result, elapsed

    inputs = dict(
        jd_analysis=dict(
            job_title="Customer Success Manager",
            seniority="mid",
            role_type="customer success",
            raw_summary="Manage customer onboarding and renewal tracking",
        ),
        candidate_profile=dict(
            skills=["Salesforce"],
            experiences=[
                dict(
                    role="Customer Success Associate",
                    company="Example Co",
                    highlights=["Onboarded 15 accounts and tracked renewals in Salesforce."],
                )
            ],
        ),
    )
    plan, _ = post("plan", **inputs, interview_type="behavioral")
    state = dict(
        id="check", title="Customer Success", status="ready", **inputs, interview_plan=plan["plan"]
    )
    start, _ = post("start", state=state)
    assert start["interviewer_message"] == plan["plan"]["opening_question"]
    times = []
    questions = set()
    for answer in ANSWERS:
        turn, duration = post("turn/stream", state=start["state"], candidate_answer=answer)
        assert turn["transition_action"] == "follow_up"
        if turn["meta"]:
            times.append(duration)
            questions.add(turn["interviewer_message"])
    print(f"{len(times)}/{len(ANSWERS)} model follow-ups, {len(questions)} distinct")
    if times:
        print(f"Median {median(times):.3f}s, max {max(times):.3f}s")
    assert plan["meta"] and len(times) == len(ANSWERS), "Check model availability and fallbacks"
    assert len(questions) > 1, "Identical probes across different answers"


if __name__ == "__main__":
    with TestClient(app) as client:
        check(client)
