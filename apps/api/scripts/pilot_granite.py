"""Run only on request. Uses the local API and 30 fixed, synthetic responses."""

import asyncio
import json
import math
import re
import time

import httpx
from pilot_mixed import state

# Last field is a crude topic check. Inspect the questions separately for quality.
CASES = [
    (
        "Backend engineer",
        "I cached search results in Redis for one minute.",
        "redis|cach|search|stale",
    ),
    (
        "Product manager",
        "I interviewed eight customers who abandoned checkout.",
        "checkout|customer|interview|sample|abandon",
    ),
    (
        "QA engineer",
        "I traced an intermittent checkout failure with Playwright.",
        "playwright|checkout|intermittent|flaky|failure",
    ),
    (
        "Data scientist",
        "I split training and validation records by date to limit leakage.",
        "leak|split|date|training|validation|temporal",
    ),
    (
        "Accountant",
        "I flagged duplicate invoices by supplier and invoice number.",
        "invoice|supplier|duplicate",
    ),
    ("Teacher", "I used reading groups to teach vocabulary.", "reading|vocab|group"),
    ("Sales associate", "I prioritized leads who had attended our webinars.", "lead|webinar"),
    (
        "UX designer",
        "I proposed usability tests with screen reader users.",
        "usability|screen reader|accessib",
    ),
    (
        "Logistics planner",
        "I grouped parcels by delivery zone before scheduling vans.",
        "parcel|zone|van|deliver|rout",
    ),
    (
        "Customer success",
        "I offered onboarding calls to accounts with low activation.",
        "onboard|call|activat",
    ),
    (
        "Marketing manager",
        "I proposed testing shorter email subject lines.",
        "email|subject|open rate",
    ),
    ("Data analyst", "I removed duplicate transaction IDs in SQL.", "transact|sql|duplicat"),
    (
        "Frontend developer",
        "I cancelled stale search requests using AbortController.",
        "stale|cancel|search|abort|request",
    ),
    (
        "Project manager",
        "I negotiated a smaller scope to protect the release date.",
        "scope|release|date|deadline",
    ),
    (
        "Recruiter",
        "I introduced structured interviews with a shared rubric.",
        "rubric|structured|interview",
    ),
    (
        "Operations analyst",
        "I forecast weekly demand using a rolling average.",
        "demand|forecast|rolling|average",
    ),
    (
        "Reliability engineer",
        "I proposed a canary release for a payment service.",
        "canary|release|payment",
    ),
    (
        "Support agent",
        "I escalated billing complaints after two failed refunds.",
        "bill|complaint|refund|escalat",
    ),
    ("Store manager", "I adjusted shifts to cover the evening rush.", "shift|evening|rush|staff"),
    ("Engineering manager", "I paired each new hire with a mentor.", "mentor|hire|pair"),
]


async def main():
    async with httpx.AsyncClient(
        base_url="http://127.0.0.1:8100/api/v1/interview/", timeout=10, trust_env=False
    ) as client:
        if not (await client.get("capabilities")).raise_for_status().json()["cloud_followups"]:
            raise SystemExit("Cloud follow-ups unavailable")

        async def one(i, n):
            role, answer, pattern = CASES[i]
            s = state(i, False)
            s["jd_analysis"]["job_title"] = role
            s["id"] = f"granite-{n}-{i}"
            s["current_competency"] = "Decision making"
            s["turns"][0]["content"] = s["current_question"] = "Describe a decision in your work."
            t = time.monotonic()
            try:
                r = await client.post(
                    "turn",
                    json=dict(
                        state=s, candidate_answer=answer, provider_configs=[], cloud_followups=True
                    ),
                    headers={"X-Mocklith-Client": s["id"]},
                )
                d = r.raise_for_status().json()
                q = d["interviewer_message"]
                cloud = (d.get("meta") or {}).get("provider_id") == "cloudflare"
                return dict(
                    i=i,
                    seconds=round(time.monotonic() - t, 3),
                    same=d["state"]["id"] == s["id"]
                    and d["state"]["turns"][-2]["content"] == answer,
                    cloud=cloud,
                    topic=bool(re.search(pattern, q, re.I)),
                    question=q,
                )
            except (httpx.HTTPError, ValueError, KeyError, IndexError) as exc:
                return dict(
                    i=i,
                    seconds=round(time.monotonic() - t, 3),
                    same=False,
                    cloud=False,
                    topic=False,
                    error=type(exc).__name__,
                )

        for n in (10, 20):
            rows = await asyncio.gather(*(one(i, n) for i in range(n)))
            for row in rows:
                print(json.dumps(row))
            print(
                json.dumps(
                    dict(
                        n=n,
                        same=sum(r["same"] for r in rows),
                        cloud=sum(r["cloud"] for r in rows),
                        topic=sum(r["topic"] for r in rows),
                        p95=sorted(r["seconds"] for r in rows)[math.ceil(n * 0.95) - 1],
                    )
                ),
                flush=True,
            )


if __name__ == "__main__":
    asyncio.run(main())
