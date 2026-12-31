"""Exercise real Mocklith HTTP endpoints. Fictional sessions only, never submit ratings."""

import argparse
import asyncio
import json
import os
import shutil
import time
from pathlib import Path

os.environ.update(
    MOCKLITH_COMPACT_INFERENCE="true",
    MOCKLITH_BATCH_REPORTS="true",
    MOCKLITH_INCREMENTAL_GRADING=os.environ.get("PILOT_PER_ANSWER", "false"),
    MOCKLITH_COMPACT_LESSON_SCORES=os.environ.get("PILOT_PER_ANSWER", "false"),
    MOCKLITH_LOCAL_FIRST="true",
    MOCKLITH_LOCAL_PROBES_ONLY="true",
    MOCKLITH_GRADING_URL="",
    MOCKLITH_COACH_LOCAL_MODEL="",
    MOCKLITH_INTERVIEW_MODEL=os.environ.get("PILOT_MODEL", "qwen3.5:4b-q4_K_M"),
    CLOUDFLARE_ACCOUNT_ID="",
    CLOUDFLARE_API_TOKEN="",
)
from pilot_http import exercise  # noqa: E402

DATA = Path(__file__).with_name("scenarios")


def cases(name):
    return [
        line.split("|")
        for line in (DATA / f"{name}.txt").read_text().splitlines()
        if line and not line.startswith("#")
    ]


ROLES, RESPONSES, LESSONS = map(cases, ("roles", "responses", "lessons"))
# Each row describes a different career stage. Vary reasoning independently within stages.
STAGES = [
    ("Year 1", 0, "intern", "For a class exercise"),
    ("Year 2", 0, "intern", "On our student club project"),
    ("Year 3", 0, "intern", "During a summer placement"),
    ("Final year", 0, "entry", "For my capstone"),
    ("Final year", 0, "entry", "In a project for a local business"),
    ("2–3 years", 2, "junior", "In a small startup"),
    ("2–3 years", 3, "mid", "On my last client rollout"),
    ("5–10 years", 5, "senior", "As the owner of the rollout"),
    ("5–10 years", 9, "senior", "When two teams share responsibility"),
    ("10+ years", 13, "staff", "For a phased rollout across regions"),
]
# 0 misconception, 1 unsure, 2 concise, 3 detailed. Independent of the app's scores.
STYLES = [
    ("tentative", [1, 0, 1, 2], 1),
    ("overconfident", [0, 0, 0, 0], 0),
    ("learning", [1, 2, 0, 2], 2),
    ("concise", [2, 2, 2, 2], 2),
    ("corrects course", [0, 2, 0, 3], 3),
    ("uneven", [3, 0, 2, 1], 0),
    ("methodical", [3, 2, 3, 2], 3),
    ("rushed", [2, 1, 3, 0], 1),
    ("evidence led", [3, 3, 3, 3], 3),
    ("analytical", [3, 3, 2, 3], 2),
]


def persona(i):
    field = i % 10
    stage = (i // 10 + field) % 10
    label, years, level, context = STAGES[stage]
    style, moves, lesson_move = STYLES[(stage + field * 3) % 10]
    role, skill, track, jd = ROLES[field]
    return dict(
        id=f"simulation-{i + 1:03d}",
        synthetic=True,
        model=os.environ["MOCKLITH_INTERVIEW_MODEL"],
        budget=int(os.getenv("MOCKLITH_ASSESSMENT_SECONDS", "140")),
        role=role,
        skill=skill,
        track=track,
        description=jd,
        field=field,
        stage=label,
        years=years,
        level=level,
        context=context,
        style=style,
        moves=moves,
        lesson_move=lesson_move,
        lesson_index=(stage + field // 2) % 2,
    )


def inputs(person):
    role, skill, jd = (person[k] for k in ("role", "skill", "description"))
    return dict(
        jd_analysis=dict(
            job_title=role,
            seniority=person["level"],
            role_type=role,
            raw_summary=jd,
            responsibilities=jd.split(". "),
            technical_competencies=[skill],
        ),
        candidate_profile=dict(
            headline=person["stage"],
            skills=[skill],
            years_of_experience=person["years"],
            summary=f"{person['context']}, I worked on {skill.lower()}.",
        ),
    )


def answer(person, slot, question, probe):
    key, wrong, short, extra = RESPONSES[4 * person["field"] + slot]
    move = person["moves"][slot]
    if not probe:
        if key.casefold() not in question.casefold():
            raise ValueError(f"Review changed prompt before running: {question}")
        text = [
            wrong,
            "I'm still learning this. My first thought is to ask a teammate.",
            short,
            short + " " + extra,
        ][move]
        if slot == 0:
            text = f"{person['context']}, this is how I would start. {text}"
        return text
    if person["style"] == "corrects course":
        return "Wait, that misses a failure case. I'd change my answer. " + short
    if move == 0:
        return "I'd stick with my first idea. It seems simplest to me."
    if move == 1:
        return (
            "I don't know how to check that yet."
            if slot == 0
            else "Maybe this would work. " + short
        )
    q = question.casefold()
    for signal, response in [
        (
            "performing the action twice",
            "Persist a unique request key and return its previous result on retry.",
        ),
        ("tenth of", "Rank by customer impact and recent changes. Start with payment and retry."),
        ("cancel out", "Match each individual ID and compare debits and credits separately."),
        ("missing from", "I'd recruit people who abandoned the task as well as active users."),
        ("chunk size", "I'd vary only the size and compare recall at k on held-out queries."),
    ]:
        if signal in q:
            return response
    if move == 2:
        return extra
    return (
        [
            "I'd replay an unknown status on the oldest supported client "
            "and compare stored payloads.",
            "I'd type two queries, clear the field, then resolve both requests "
            "and assert no stale results.",
            "I would check bank references either side of midnight and "
            "allow for the settlement time zone.",
            "I'd recreate an old decision with only fields that were logged before it happened.",
            "I'd inject latency at peak traffic, checking retry volume and p99 against a control.",
            "I'd rerun a failed payment after reconnecting and verify one order and one receipt.",
            "I would ask for a figure unique to one page and check the cited page number and text.",
            "I'd send a short recap and ask the customer to verify the environment and timeline.",
            "I'd compare renewal risk with the cost of delaying the change for everyone else.",
            "I'd fix the product mix at last month's weights and check "
            "that the residual disappears.",
        ][person["field"]]
        if slot == 0
        else [
            "I'd deliberately stop a worker after committing a batch and "
            "count duplicates after restart.",
            "I'd remove a required key in the provider fixture and require "
            "the contract check to fail.",
            "I'd try a small order with two line items. The order total "
            "should be counted just once.",
            "I would withhold release if the rare segment has too few labels "
            "to judge the regression.",
            "After rollback I'd compare customer-facing errors and not "
            "rely on successful pod starts.",
            "I'd remove the fix temporarily to prove the regression test "
            "fails for the right reason.",
            "I would hold the passage fixed and compare each generated "
            "claim with a quoted source line.",
            "I'd measure success at renewal against the customer's own target, not seat counts.",
            "I'd offer a manual version to new users and track whether "
            "they return unaided next week.",
            "I'd hold back the most recent quarter to estimate forecast "
            "error with and without outliers.",
        ][person["field"]]
    )


def steps(client, args, *, live=False):
    async def request(p, endpoint, body=None):
        started = time.monotonic()
        headers = {"X-Mocklith-Client": p["id"], "X-Forwarded-For": f"192.0.2.{int(p['id'][-3:])}"}
        try:
            reply = await client.request(
                "POST" if body is not None else "GET",
                "/api/v1/" + endpoint,
                json=body,
                headers=headers,
            )
            if reply.status_code == 503:
                raise RuntimeError(f"503 {reply.text[:150]}")
            reply.raise_for_status()
            return reply.json()
        finally:
            p.setdefault("seconds", {}).setdefault(endpoint, []).append(
                round(time.monotonic() - started, 3)
            )

    async def interview(p):
        async def post(route, **data):
            return await request(p, "interview/" + route, dict(provider_configs=[], **data))

        info = inputs(p)
        plan = await post(
            "plan", **info, interview_type="domain", instant_opening=True, duration_minutes=15
        )
        start = await post(
            "start",
            state=dict(
                **info, id=p["id"], title=p["role"], status="ready", interview_plan=plan["plan"]
            ),
        )
        state = start["state"]
        started = time.monotonic()
        slot = -1
        p["pairs"] = []
        while state["status"] != "completed":
            assert len(p["pairs"]) < 6
            if live and len(p["pairs"]) == 2:
                assessment, _ = await asyncio.gather(
                    request(p, "interview/assessment", dict(state=state)),
                    asyncio.sleep(args.interval),
                    return_exceptions=True,
                )
                if isinstance(assessment, Exception):
                    # An optional review failure must count without abandoning the interview.
                    p["errors"].append(["assessment", type(assessment).__name__])
                else:
                    p["live_score"] = assessment["score_hint"]
            elif p["pairs"] and args.interval:
                # Simulate time spent writing. Never wait on grade completion.
                await asyncio.sleep(args.interval)
            q = state["turns"][-1]
            probe = q["question_type"] == "follow_up"
            if not probe:
                slot += 1
            a = answer(p, slot, q["content"], probe)
            p["pairs"].append(
                dict(
                    question=q["content"],
                    answer=a,
                    probe=probe,
                    slot=slot,
                    skill=q["competency"],
                    question_id=q["id"],
                )
            )
            state = (await post("turn", state=state, candidate_answer=a))["state"]
            assert state["id"] == p["id"] and state["turns"][-2]["content"] == a
        assert len(p["pairs"]) == 6 and slot == 3
        p["interview_seconds"] = round(time.monotonic() - started, 3)
        p["state"] = state

    async def report(p):
        result = await request(p, "evaluation/report", dict(state=p["state"], provider_configs=[]))
        r = result["report"]
        assert r["session_id"] == p["id"] and len(r["question_evaluations"]) == 6
        for pair, mark in zip(p["pairs"], r["question_evaluations"], strict=True):
            assert (
                pair["question_id"] == mark["question_id"]
                and pair["answer"] == mark["candidate_response"]
            )
            assert mark["improvement_guidance"] and mark["evaluation"] != "Not evaluated."
        assert r["generated_by_model"] == p["model"]
        p["report"] = r
        p["generations"] = result["meta"]["attempts"]

    async def lesson(p):
        track = p["track"]
        outline = await request(p, "coach/curriculum/" + track)
        idx = p["lesson_index"]
        slug = outline["chapters"][0]["lessons"][idx]["id"]
        page = await request(p, f"coach/curriculum/{track}/{slug}")
        key, wrong, core, detail = LESSONS[2 * p["field"] + idx]
        assert key in slug and page["blocks"], slug
        text = [wrong, "I don't know.", core, core + " " + detail][p["lesson_move"]]
        p["lesson"] = dict(track=track, lesson=slug, question=0, answer=text, use_local_model=True)
        p["prompt"] = page["questions"][0]["question"]

    async def grade(p):
        feedback = await request(p, "coach/check", p["lesson"])
        assert 0 <= feedback["grade"] <= 100 and feedback["next_step"] and feedback["example"]
        p["feedback"] = feedback

    return interview, report, lesson, grade


async def simulate(client, args):
    output = args.output
    output.mkdir(parents=True, exist_ok=True)
    interview, report, lesson, grade = steps(client, args)

    async def execute(fn, p):
        try:
            await fn(p)
        except Exception as e:
            print(p["id"], fn.__name__, repr(e)[:220], flush=True)
            p.setdefault("errors", []).append([fn.__name__, repr(e)[:220]])
        path = output / (p["id"] + ".json")
        temp = path.with_suffix(".tmp")
        temp.write_text(json.dumps(p, ensure_ascii=False))
        temp.replace(path)

    failures = 0
    for start in range(0, args.users, 20):
        group = []
        for i in range(start, min(args.users, start + 20)):
            p = persona(i)
            p.update(
                interval=args.interval,
                incremental=args.incremental,
                short_lessons=args.short_lessons,
                lessons_only=args.lessons_only,
            )
            path = output / (p["id"] + ".json")
            if path.exists():
                existing = dict(
                    budget=140,
                    interval=0,
                    incremental=False,
                    short_lessons=False,
                    lessons_only=False,
                )
                existing.update(json.loads(path.read_text()))
                if any(existing.get(k) != v for k, v in p.items()):
                    raise ValueError("Mismatched scenario file")
                p = existing
            group.append(p)
        stages = [] if args.lessons_only else [(interview, "state")]
        if not args.prepare and not args.lessons_only:
            stages.append((report, "report"))
        stages.append((lesson, "lesson"))
        if not args.prepare:
            stages.append((grade, "feedback"))
        for fn, key in stages:
            pending = [
                p
                for p in group
                if key not in p
                and not any(failed == fn.__name__ for failed, _ in p.get("errors", []))
                and (key != "feedback" or "lesson" in p)
                and (key != "report" or "state" in p)
            ]
            if not pending:
                continue
            if shutil.disk_usage(output).free < 2 * 1024**3:
                raise RuntimeError("Pause and resume when memory pressure falls")
            then = time.monotonic()
            await asyncio.gather(*(execute(fn, p) for p in pending))
            print(
                start + 1,
                fn.__name__,
                sum(key in p for p in pending),
                "/",
                len(pending),
                round(time.monotonic() - then, 2),
                "s",
                flush=True,
            )
        failures += sum(bool(p.get("errors")) for p in group)
    return not failures


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--users", type=int, choices=range(1, 101), default=100)
    parser.add_argument("--prepare", action="store_true")
    parser.add_argument(
        "--interval", type=int, default=0, help="Seconds between answer submissions"
    )
    parser.add_argument(
        "--incremental",
        action="store_true",
        help="Assess answers during the interview and use the shorter local lesson rubric",
    )
    parser.add_argument(
        "--standard-lessons",
        action="store_true",
        help="Keep the original lesson grader in incremental runs",
    )
    parser.add_argument(
        "--lessons-only", action="store_true", help="Run only curriculum and lesson checks"
    )
    args = parser.parse_args()
    if args.interval < 0 or args.interval > 110:
        parser.error("Choose 0–110 seconds between submissions for these 15-minute plans")
    if args.incremental and args.prepare:
        parser.error("Preparation must not use a grading model")
    os.environ["MOCKLITH_INCREMENTAL_GRADING"] = str(args.incremental).lower()
    args.short_lessons = args.incremental and not args.standard_lessons
    os.environ["MOCKLITH_COMPACT_LESSON_SCORES"] = str(args.short_lessons).lower()
    raise SystemExit(
        0
        if asyncio.run(
            exercise(min(args.users, 20), False, scenario=lambda client: simulate(client, args))
        )
        else 1
    )
