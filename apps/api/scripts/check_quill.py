"""Check a synthetic end-to-end interview on a real operator-hosted model."""

import time

from fastapi.testclient import TestClient

from app.main import app


def run(client: TestClient) -> None:
    def ask(path: str, **payload):
        start = time.monotonic()
        response = client.post("/api/v1/" + path, json={"provider_configs": [], **payload})
        print(path, response.status_code, round(time.monotonic() - start, 1), flush=True)
        assert response.status_code == 200, response.text[:500]
        result = response.json()
        if result.get("meta"):
            assert result["meta"]["config_id"] == "mocklith-hosted"
        return result

    description = (
        "Customer Success Manager at Example. Lead customer onboarding, analyze account "
        "health and reduce churn. Collaborate with sales. Experience using Salesforce required."
    )
    resume = (
        "Alex Chen. Customer Success Associate, Example Co, 2022 to 2025. "
        "Led onboarding for 15 accounts, tracked churn and renewals in Salesforce."
    )
    jd = ask("analysis/jd", jd_text=description)["analysis"]
    print(jd["job_title"], flush=True)
    assert "customer" in jd["job_title"].lower()
    profile = ask("analysis/profile", raw_text=resume)["profile"]
    inputs = {"jd_analysis": jd, "candidate_profile": profile}
    plan = ask("interview/plan", **inputs, interview_type="behavioral")["plan"]
    state = dict(
        id="smoke", title="Customer Success", status="ready", **inputs, interview_plan=plan
    )
    start = ask("interview/start", state=state)
    print(start["interviewer_message"][:250], flush=True)
    assert start["interviewer_message"].strip()
    turn = ask(
        "interview/turn",
        state=start["state"],
        end_early=True,
        candidate_answer="I saw low activation in Salesforce. I ran a workshop with the account "
        "owner and checked the adoption dashboard two weeks later. The customer renewed.",
    )
    report = ask("evaluation/report", state=turn["state"])["report"]
    assert 0 <= report["overall_score"] <= 100 and report["question_evaluations"]
    print(report["overall_score"], report["recommendations"][:1], flush=True)
    review = ask("analysis/resume/review", job_description=description, resume_text=resume)
    assert review["edits"] and review["latex"]
    print(review["edits"][0]["change"], flush=True)


if __name__ == "__main__":
    with TestClient(app) as client:
        run(client)
