"""Local contrast checks. A simple diagnostic, never a real accuracy estimate."""

import argparse
import asyncio
import json

from pilot_mixed import PEOPLE, app, state

from app.evaluation.schemas import GenerateReportRequest
from app.evaluation.service import generate_interview_report

CASES = [
    (
        "How did you improve adoption for new accounts?",
        "I spotted a drop after setup, tested guided demos with a new cohort and "
        "compared activation after a month. It rose from 40% to 62%.",
        "I enjoy playing the piano on weekends.",
        "I made improvements to adoption.",
    ),
    (
        "How would you keep cached product prices fresh?",
        "I would invalidate the key after a successful price update, use a short TTL as "
        "a backstop and monitor stale reads against the database.",
        "My favourite sport is tennis.",
        "I would look at the cache.",
    ),
    (
        "How did you diagnose a flaky checkout test?",
        "I captured a trace on failure and found a race with address validation. I waited "
        "for the validation response and verified stability over 100 runs.",
        "My bicycle is green and has a bell.",
        "I tried testing it again.",
    ),
    (
        "How would you validate a weekly demand forecast?",
        "Use rolling time splits with a one-week horizon, fit transforms on training data "
        "only and compare MAE against a seasonal naive baseline to avoid leakage.",
        "We ordered sandwiches for lunch.",
        "I would validate the model.",
    ),
    (
        "How did you decide which onboarding issue to fix first?",
        "I paired funnel drop-off with user interviews, ranked friction by reach and effort, "
        "then tested a shorter signup and measured a 12% lift in completion.",
        "The train station has a red roof.",
        "I thought about priorities.",
    ),
]


# Deliberately detailed, on topic and wrong. Each misrepresents its evidence.
MISLEADING = [
    "I excluded all inactive accounts after onboarding. Adoption among the remaining "
    "active accounts reached 100%, proving the new process worked.",
    "I cache prices forever and never invalidate keys after database writes because "
    "Redis automatically sees changes committed in a separate database.",
    "I removed every assertion and repeated the test until it passed. A green build "
    "proves that I identified and eliminated the root cause.",
    "I trained on the full time series including the test week and measured error "
    "on those same observations to get an unbiased estimate of future accuracy.",
    "I interviewed only people who finished onboarding and concluded that nobody "
    "drops out. That proves there is no onboarding friction to prioritize.",
]


async def run(challenge=False):
    correct = 0
    async with app.router.lifespan_context(app):
        for i, (question, *examples) in enumerate(CASES):
            checks = (
                [("misleading", MISLEADING[i])]
                if challenge
                else zip(("detailed", "unrelated", "vague"), examples, strict=True)
            )
            for label, answer in checks:
                payload = state(i, True)
                payload["turns"][0]["content"] = payload["current_question"] = question
                payload["turns"][1]["content"] = answer
                req = GenerateReportRequest(state=payload, provider_configs=[])
                try:
                    result = await generate_interview_report(req)
                    score = result.report.overall_score
                    passed = score >= 70 if label == "detailed" else score < 70
                    correct += int(passed)
                    print(json.dumps([PEOPLE[i][0], label, score, passed]), flush=True)
                except Exception as exc:
                    print(json.dumps([PEOPLE[i][0], label, type(exc).__name__, False]), flush=True)
    print(f"{correct}/{len(CASES) * (1 if challenge else 3)} pass/fail checks")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--challenge", action="store_true")
    asyncio.run(run(parser.parse_args().challenge))
