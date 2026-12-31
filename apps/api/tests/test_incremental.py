"""Isolated report grading, request boundaries, and recovery under contention."""

import asyncio
import json
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.evaluation import incremental
from app.evaluation.compact import grade_pairs
from app.evaluation.incremental import AnswerGrades, Rating, item
from app.main import app
from app.providers.errors import ProviderError
from app.providers.schemas import ProviderInvocationMeta
from app.routers import coach
from app.routers import interview as interview_api
from scripts.pilot_repeatability import export_review
from scripts.pilot_results import summarize


def test_replay_binds_transcript_and_blinds_scores(tmp_path):
    folder = tmp_path / "synthetic"
    folder.mkdir()
    grades = []
    for session, score in (("first", 50), ("second", 75)):
        pair = dict(
            question_id="q", question="How?", answer="Try a rollback.", skill="SQL", probe=False
        )
        mark = dict(
            question_id="q", question="How?", candidate_response=pair["answer"], score=score
        )
        report = dict(session_id=session, generated_by_model="local", question_evaluations=[mark])
        row = dict(id=session, synthetic=True, role="QA", pairs=[pair], report=report)
        (folder / f"simulation-{session}.json").write_text(json.dumps(row))
        grades.append(dict(id=session, question_id="q", old=score, new=95, model="local"))
    data = dict(pairs=[grades])
    export_review(folder, data, tmp_path)
    html = (tmp_path / "review" / "review-A.html").read_text()
    assert "Try a rollback." in html and "isolated_a" not in html
    assert json.loads((tmp_path / "review" / "private" / "A.json").read_text())["demo"]
    grades[0]["old"] = 20
    with pytest.raises(ValueError, match="Replay does not match"):
        export_review(folder, data, tmp_path)


def test_recheck_requires_matching_synthetic_evidence(tmp_path):
    original = tmp_path / "simulation-001.json"
    again = tmp_path / "recheck"
    again.mkdir()
    p = dict(
        synthetic=True,
        id="simulation-001",
        role="QA",
        stage="Student",
        years=0,
        style="brief",
        model="local",
        budget=140,
        lesson={"answer": "Try again."},
        lesson_move=2,
        prompt="How?",
        seconds={},
    )
    original.write_text(json.dumps(p))
    for update in (dict(synthetic=False), dict(lesson={"answer": "Changed."}), dict(budget=420)):
        (again / original.name).write_text(json.dumps(dict(p, lessons_only=True) | update))
        with pytest.raises(ValueError, match="Mismatched lesson replay"):
            summarize(tmp_path, tmp_path / "export", again)


async def test_short_lesson_marks_keep_all_three_dimensions(monkeypatch):
    for invalid in ([4, 2, 1], {"understanding": 4, "reasoning": 5, "clarity": 2}):
        with pytest.raises(ValueError):
            coach.PracticeScores.model_validate(invalid)
    monkeypatch.setattr(get_settings(), "mocklith_compact_lesson_scores", True)

    async def assess(schema, operation, prompt, data, tokens):
        assert operation == "coach_feedback" and data["expected"] == "One atomic change."
        assert tokens == 40
        return schema.model_validate_json('{"understanding":4,"reasoning":2,"clarity":3}'), None

    monkeypatch.setattr(coach, "generate", assess)
    result = await coach.compact_assessment(
        coach.LessonAnswer(
            subject="Data",
            title="SQL",
            lesson="Transactions",
            question="Why use a transaction?",
            expected="One atomic change.",
            answer="Avoid a partial write.",
        )
    )
    assert result.scores.model_dump() == dict(understanding=4, reasoning=2, clarity=3)
    assert result.example == "One atomic change." and "example" in result.improve


def sample(answer="Use a transaction.", kind="primary", skipped=False):
    return (
        SimpleNamespace(
            id="q1",
            competency="SQL",
            content="How would you prevent a partial write?",
            role="interviewer",
            question_type=kind,
        ),
        SimpleNamespace(role="candidate", content=answer, skipped=skipped, code_submission=None),
        answer,
    )


def rating(label):
    return Rating(label), ProviderInvocationMeta(
        config_id="test",
        provider_id="ollama",
        model="local",
        operation="final_evaluation_report",
        latency_ms=10,
    )


@pytest.fixture
def model(monkeypatch):
    calls = []

    async def fake(data):
        calls.append(data)
        return rating("good" if data["answer"].startswith("Use") else "wrong")

    monkeypatch.setattr(incremental, "rate", fake)
    return calls


def test_only_probes_see_parent():
    unrelated = sample("Do not share this with other primaries.")
    assert item("Analyst", sample(), unrelated) == item("Analyst", sample(), None)
    follow = sample("By restarting.", kind="follow_up")
    context = item("Analyst", follow, unrelated)
    assert context["previous_answer"] == unrelated[2]
    assert "previous_answer" not in item("Analyst", follow, sample(skipped=True))


def test_only_known_primary_questions_receive_a_skill_criterion():
    q = sample()
    q[0].competency = "Asynchronous UI · React"
    assert "recent intent" in item("Engineer", q, None)["criterion"]
    assert "criterion" not in item("Engineer", sample(kind="follow_up"), q)
    q[0].competency = "User-supplied topic"
    assert "criterion" not in item("Engineer", q, None)


async def test_changed_text_session_role_model_and_expiry_require_fresh_evidence(
    model, monkeypatch
):
    book = AnswerGrades(limit=2)

    async def fetch(s="s", role="Analyst", pair=None):
        return await book.result(s, "q", item(role, pair or sample(), None))

    await fetch()
    await fetch()
    assert len(model) == 1
    await fetch(pair=sample("False"))
    await fetch("other")
    await fetch()
    await fetch(role="Director")
    monkeypatch.setattr(get_settings(), "mocklith_interview_model", "different")
    await fetch(role="Director")
    assert len(model) == 6
    assert "transaction" not in str(book._ready)
    book = AnswerGrades(ttl=0)
    await fetch()
    await fetch()
    assert len(model) == 8


async def test_text_after_coding_stays_on_full_report_path(model):
    book = AnswerGrades()
    state = SimpleNamespace(
        id="s",
        turns=[*sample(kind="coding")[:2], *sample()[:2], None],
        jd_analysis=SimpleNamespace(job_title="QA"),
    )
    book.prime(state)
    await book.close()
    assert book.started == 0


async def test_background_and_duplicate_reports_share_one_task(monkeypatch):
    book = AnswerGrades()
    pair = sample()
    state = SimpleNamespace(
        id="s", turns=[*pair[:2], None], jd_analysis=SimpleNamespace(job_title="QA")
    )
    started, finish = asyncio.Event(), asyncio.Event()

    async def slow(data):
        started.set()
        await finish.wait()
        return rating("excellent")

    monkeypatch.setattr(incremental, "rate", slow)
    book.prime(state)
    book.prime(state)
    await asyncio.wait_for(started.wait(), 1)

    async def submit():
        return await grade_pairs("QA", [pair], book=book, session="s", batch=True)

    abandoned = asyncio.create_task(submit())
    live = asyncio.create_task(submit())
    await asyncio.sleep(0)
    abandoned.cancel()
    with pytest.raises(asyncio.CancelledError):
        await abandoned
    finish.set()
    answer, _ = await live
    assert answer.technical_score == 95
    assert (await submit())[0].technical_score == 95
    assert (book.started, book.reused, book.joined) == (1, 1, 2)
    await book.close()
    assert not book._running and not book._ready


async def test_failure_is_never_a_score(monkeypatch):
    book = AnswerGrades()

    async def fail(data):
        raise ProviderError("offline", category="network")

    monkeypatch.setattr(incremental, "rate", fail)
    for _ in range(2):
        with pytest.raises(ProviderError):
            await grade_pairs("QA", [sample()], book=book, session="user")
    assert book.failed == book.started == 2 and not book._running


async def test_queue_is_bounded_and_cancels_on_shutdown(monkeypatch):
    book = AnswerGrades()

    async def block(data):
        await asyncio.Event().wait()

    monkeypatch.setattr(incremental, "rate", block)
    pair = sample()
    for i in range(45):
        book.prime(
            SimpleNamespace(
                id=str(i), turns=[*pair[:2], None], jd_analysis=SimpleNamespace(job_title="Manager")
            )
        )
    assert len(book._running) == 20
    await book.close()
    assert not book._running and not book._priming


async def test_overlapping_turns_leave_space_for_all_twenty_reports(monkeypatch):
    book = AnswerGrades()
    ready = asyncio.Event()
    entered = 0

    async def pause(data):
        nonlocal entered
        entered += 1
        await ready.wait()
        return rating("good")

    monkeypatch.setattr(incremental, "rate", pause)
    for i in range(20):
        for turn in range(3):
            pair = sample(str(turn))
            book.prime(
                SimpleNamespace(
                    id=str(i), turns=[*pair[:2], None], jd_analysis=SimpleNamespace(job_title="QA")
                )
            )
    assert book.started == 40 and book.deferred == 20
    reports = [
        asyncio.create_task(book.result(str(i), "q1", item("QA", sample("2"), None)))
        for i in range(20)
    ]
    await asyncio.sleep(0)
    await asyncio.sleep(0)
    assert entered == 20 and book.queued == 40
    with pytest.raises(ProviderError, match="queue full"):
        await book.result("overflow", "q1", {})
    ready.set()
    assert len(await asyncio.gather(*reports)) == 20 and entered == 60
    assert not book._priming and not book._running
    await book.close()


async def test_reordering_and_skips_keep_scores_attached(model):
    a, b = sample(), sample("Just try again")
    b[0].id = "q2"
    skip = sample(skipped=True)
    for group, grades in (([a, skip, b], [75, 20]), ([b, skip, a], [20, 75])):
        result, _ = await grade_pairs("Analyst", group, book=AnswerGrades(), session="s")
        assert [q.score for q in result.question_evaluations] == grades
        assert [q.question_id for q in result.question_evaluations] == ["Q1", "Q3"]
    assert len(model) == 4


async def test_five_interviews_can_finish_during_an_outage_and_retry_their_reports(monkeypatch):
    """Exercise API recovery and user isolation, without evaluating model quality."""
    settings = get_settings()
    for key in ("incremental_grading", "local_first", "local_probes_only"):
        monkeypatch.setattr(settings, "mocklith_" + key, True)
    online = False

    async def grader(data):
        await asyncio.sleep(0)
        if not online:
            raise ProviderError("Unavailable", category="network", status_code=503)
        return rating("good")

    monkeypatch.setattr(incremental, "rate", grader)
    async with (
        app.router.lifespan_context(app),
        httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app), base_url="http://localhost"
        ) as client,
    ):

        async def post(user, path, **payload):
            return await client.post(
                "/api/v1/" + path, json=payload, headers={"X-Mocklith-Client": user}
            )

        async def practice(i):
            user = f"practice-{i}"
            info = dict(
                jd_analysis=dict(
                    job_title="Database Engineer",
                    role_type="Engineer",
                    raw_summary="Maintain SQL databases",
                    seniority="mid",
                    technical_competencies=["SQL"],
                ),
                candidate_profile={"skipped": True},
            )
            plan = await post(
                user,
                "interview/plan",
                **info,
                duration_minutes=15,
                instant_opening=True,
                provider_configs=[],
            )
            state = dict(
                **info,
                id=user,
                title="Practice",
                status="ready",
                interview_plan=plan.json()["plan"],
            )
            start = await post(user, "interview/start", state=state, provider_configs=[])
            state = start.json()["state"]
            for idx in range(6):
                turn = await post(
                    user,
                    "interview/turn",
                    state=state,
                    provider_configs=[],
                    candidate_answer=f"{user} would check transaction {idx} before retrying.",
                )
                assert turn.is_success, turn.text
                state = turn.json()["state"]
                if idx == 1:
                    review = await post(user, "interview/assessment", state=state)
                    assert review.status_code == 503
            assert state["status"] == "completed"
            unavailable = await post(user, "evaluation/report", state=state, provider_configs=[])
            assert unavailable.status_code == 503 and "report" not in unavailable.json()
            return state

        states = await asyncio.gather(*(practice(i) for i in range(5)))
        online = True
        reports = await asyncio.gather(
            *(post(s["id"], "evaluation/report", state=s, provider_configs=[]) for s in states)
        )
        for state, result in zip(states, reports, strict=True):
            assert result.is_success
            report = result.json()["report"]
            assert report["session_id"] == state["id"]
            assert [q["candidate_response"] for q in report["question_evaluations"]] == [
                turn["content"] for turn in state["turns"] if turn["role"] == "candidate"
            ]


@pytest.mark.parametrize("stream", [True, False])
def test_report_reuses_grades_from_both_routes(stream, model, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "mocklith_incremental_grading", True)
    monkeypatch.setattr(settings, "mocklith_local_first", True)
    monkeypatch.setattr(settings, "mocklith_local_probes_only", True)
    info = dict(
        jd_analysis=dict(
            job_title="Database Engineer",
            role_type="Engineer",
            raw_summary="Maintain SQL databases",
            seniority="mid",
            technical_competencies=["SQL"],
        ),
        candidate_profile={"skipped": True},
    )
    with TestClient(app) as client:
        plan = client.post(
            "/api/v1/interview/plan",
            json=dict(**info, duration_minutes=15, instant_opening=True, provider_configs=[]),
        ).json()["plan"]
        state = client.post(
            "/api/v1/interview/start",
            json=dict(
                provider_configs=[],
                state=dict(
                    **info, id="session", title="Analyst", status="ready", interview_plan=plan
                ),
            ),
        ).json()["state"]
        path = "/api/v1/interview/turn" + ("/stream" if stream else "")
        result = client.post(
            path,
            json=dict(
                state=state,
                provider_configs=[],
                end_early=True,
                candidate_answer="Use a transaction.",
            ),
        )
        assert result.is_success
        state = (
            json.loads(result.text.split("event: state\ndata: ")[1].splitlines()[0])
            if stream
            else result.json()
        )["state"]
        assert app.state.answer_grades.started == 1

        def report():
            res = client.post(
                "/api/v1/evaluation/report", json=dict(state=state, provider_configs=[])
            )
            assert res.is_success
            return res.json()["report"]["question_evaluations"][0]["score"]

        review = client.post("/api/v1/interview/assessment", json={"state": state})
        assert review.is_success and review.json()["gaps_detected"]
        assert review.json()["score_hint"] == report() == 75 and len(model) == 1
        state["turns"][1]["content"] = "Just try again"
        assert report() == 20 and len(model) == 2
        assert (
            client.post("/api/v1/interview/assessment", json={"state": state}).json()["score_hint"]
            == 20
        )
        assert len(model) == 2
        previous = app.state.answer_grades.started
        state["turns"][1]["content"] = "A third response."

        async def slow(data):
            await asyncio.sleep(0.1)
            return rating("partial")

        monkeypatch.setattr(incremental, "rate", slow)
        monkeypatch.setattr(interview_api, "REVIEW_WAIT_SECONDS", 0.01)
        busy = client.post("/api/v1/interview/assessment", json={"state": state})
        assert busy.status_code == 503 and "still running" in busy.json()["detail"]
        assert report() == 50
        assert app.state.answer_grades.started == previous + 1
