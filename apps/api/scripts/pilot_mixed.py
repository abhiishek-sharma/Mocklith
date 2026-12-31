"""One local mixed burst per cohort, with a disposable database from pilot_load."""

# ruff: noqa: E402
import asyncio
import json
import os
import time

import httpx

os.environ.update(
    MOCKLITH_ENV="production",
    MOCKLITH_OLLAMA_URL="http://127.0.0.1:11434/v1",
    MOCKLITH_LIVE_REPLICAS="",
    MOCKLITH_GRADING_URL="",
    MOCKLITH_PREWARM_LIVE="false",
)
from pilot_load import PEOPLE, app

from app.interview.schemas import InterviewStatePayload

D = (
    "Customer Success Manager at Example. Lead customer onboarding, analyze account "
    "health and reduce churn. Collaborate with sales. Experience using Salesforce "
    "required."
)
CV = (
    "Alex Chen. Customer Success Associate, Example Co, 2022 to 2025. Led onboarding "
    "for 15 accounts, tracked churn and renewals in Salesforce."
)
Q = "How did you help a new customer adopt the product?"
A = (
    "I saw low activation in Salesforce. I ran a workshop with the account owner and "
    "checked the adoption dashboard two weeks later. The customer renewed."
)


def state(i, completed):
    role, skill, answer = PEOPLE[i % 5]
    typ = "behavioral"
    turns = [
        dict(
            id=f"t{i}-{k}",
            turn_index=k + 1,
            stage_id="s1",
            role="candidate" if k == 1 else "interviewer",
            content=text,
            competency=skill,
            created_at="2026-12-29T00:00:00Z",
        )
        for k, text in enumerate(
            [Q, A, "Thank you."] if completed else [f"How have you approached {skill}?"]
        )
    ]
    return InterviewStatePayload(
        id=f"synth-{i}",
        title=role,
        status="completed" if completed else "in_progress",
        current_competency=skill,
        current_question=turns[0]["content"],
        jd_analysis=dict(
            job_title=role,
            seniority="mid",
            role_type=role,
            raw_summary=skill,
            technical_competencies=[skill],
        ),
        candidate_profile={"skipped": True},
        interview_plan=dict(
            role_title=role,
            interview_type=typ,
            intensity="standard",
            company_environment="SaaS",
            stages=[dict(id="s1", category=typ, title=skill, competencies=[skill])],
        ),
        turns=turns,
    ).model_dump(mode="json")


async def run(n):
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://testserver"
        ) as c,
    ):

        async def one(i):
            task = i % 10
            path, payload = (
                [
                    ("evaluation/report", dict(state=state(i, True))),
                    ("analysis/resume/review", dict(job_description=D, resume_text=CV)),
                    ("analysis/jd", dict(jd_text=D)),
                    ("analysis/profile", dict(raw_text=CV)),
                ][task]
                if task < 4
                else (
                    "interview/turn",
                    dict(state=state(i, False), candidate_answer=PEOPLE[i % 5][2]),
                )
            )
            t = time.perf_counter()
            try:
                async with asyncio.timeout(180):
                    r = await c.post(
                        "/api/v1/" + path,
                        json={**payload, "provider_configs": []},
                        headers={"X-Mocklith-Client": f"candidate{i}"},
                    )
                obj = r.json()
                if path == "interview/turn" and r.is_success:
                    obj = {
                        "model": bool(obj.get("meta")),
                        "q": obj["interviewer_message"],
                        "sameSession": obj["state"]["id"] == f"synth-{i}",
                    }
                result = [n, i, path, r.status_code, round(time.perf_counter() - t, 2), obj]
            except Exception as ex:
                result = [
                    n,
                    i,
                    path,
                    type(ex).__name__,
                    round(time.perf_counter() - t, 2),
                    str(ex)[:140],
                ]
            print(json.dumps(result), flush=True)

        await asyncio.gather(*(one(i) for i in range(n)))


if __name__ == "__main__":
    for size in [int(os.environ["PILOT_USERS"])] if "PILOT_USERS" in os.environ else [10, 20]:
        asyncio.run(run(size))
