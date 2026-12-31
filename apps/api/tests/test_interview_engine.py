"""Tests for interview planning, adaptive state transitions, coverage, and SSE streaming."""

import asyncio
import json

import pytest
from fastapi.testclient import TestClient

from app.interview.engine import adjust_difficulty, decide_transition, has_sufficient_coverage
from app.interview.schemas import (
    AnswerAssessmentOutput,
    CompetencyCoverageItem,
    InterviewPlan,
    InterviewStage,
    InterviewStatePayload,
    InterviewTurn,
    RequestedCodingQuestion,
    RequestedQuestion,
)
from app.main import app
from app.providers.adapters import OpenAICompatibleAdapter, ProviderError


def _sample_provider() -> dict:
    return {
        "id": "p1",
        "name": "Test OpenAI",
        "provider_id": "openai",
        "base_url": "https://api.openai.com/v1",
        "api_key": "sk-test",
        "selected_model": "gpt-4o-mini",
        "is_default": True,
        "enabled": True,
    }


def _sample_state() -> InterviewStatePayload:
    return InterviewStatePayload(
        id="sess-1",
        title="Backend Engineer",
        status="in_progress",
        jd_analysis={
            "job_title": "Backend Engineer",
            "seniority": "Senior",
            "role_type": "Backend",
            "raw_summary": "Python & SQL backend.",
        },
        candidate_profile={"skipped": True},
        interview_plan=InterviewPlan(
            id="plan-1",
            role_title="Backend Engineer",
            interview_type="technical",
            intensity="standard",
            company_environment="SaaS",
            estimated_total_minutes=30,
            stages=[
                InterviewStage(
                    id="stage-1",
                    title="Architecture",
                    category="technical",
                    competencies=["API Design", "Databases"],
                    expected_difficulty="intermediate",
                ),
                InterviewStage(
                    id="stage-2",
                    title="Reliability",
                    category="system_design",
                    competencies=["Caching"],
                    expected_difficulty="advanced",
                ),
            ],
        ),
        current_stage_index=0,
        current_difficulty="intermediate",
        current_question="How do you design idempotent REST APIs?",
        current_competency="API Design",
        turns=[
            InterviewTurn(
                id="t1",
                turn_index=1,
                stage_id="stage-1",
                role="interviewer",
                content="How do you design idempotent REST APIs?",
                competency="API Design",
                created_at="2026-01-01T00:00:00Z",
            )
        ],
        follow_up_streak=0,
        competency_coverage=[
            CompetencyCoverageItem(competency="API Design"),
            CompetencyCoverageItem(competency="Databases"),
            CompetencyCoverageItem(competency="Caching"),
        ],
    )


def test_resume_plan_gets_named_work_examples(monkeypatch: pytest.MonkeyPatch) -> None:
    state = _sample_state()

    async def fake_complete(self, config, messages, **kwargs):
        prompt = messages[1].content
        assert "Event Relay: Batched webhook retries" in prompt
        assert "Backend Engineer at Example: Prevented duplicate deliveries" in prompt
        assert "Unverified project" not in prompt
        return state.interview_plan.model_dump_json()

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/interview/plan",
            json={
                "jd_analysis": {**state.jd_analysis.model_dump(), "source": "resume"},
                "candidate_profile": {
                    "projects": [
                        {"name": "Event Relay", "description": "Batched webhook retries"},
                        {"name": "Unverified project", "source": "inferred"},
                    ],
                    "experiences": [
                        {
                            "role": "Backend Engineer",
                            "company": "Example",
                            "highlights": ["Prevented duplicate deliveries"],
                        }
                    ],
                },
                "provider_configs": [_sample_provider()],
            },
        )
    assert response.status_code == 200


def test_difficulty_ladder_and_coverage_guard() -> None:
    assert adjust_difficulty("intermediate", 1) == "advanced"
    assert adjust_difficulty("staff", 1) == "staff"
    assert adjust_difficulty("foundational", -1) == "foundational"

    state = _sample_state()
    partial_cov = [
        CompetencyCoverageItem(
            competency="API Design", assessed_count=1, evidence_strength="strong"
        ),
        CompetencyCoverageItem(competency="Databases", assessed_count=0),
        CompetencyCoverageItem(competency="Caching", assessed_count=0),
    ]
    assert has_sufficient_coverage(state, partial_cov) is False

    # Even if AI says no follow-up needed, backend must NOT complete before stage 2 / Databases
    assessment = AnswerAssessmentOutput(
        evidence_strength="strong",
        evidence_summary="Solid idempotency key explanation.",
        recommended_difficulty_delta=1,
        needs_follow_up=False,
        score_hint=85,
    )
    action, next_stage, streak, next_comp = decide_transition(state, assessment, partial_cov)
    assert action == "next_question"
    assert next_stage == 0
    assert streak == 0
    assert next_comp == "Databases"


@pytest.mark.parametrize(
    "answer",
    ["I don’t know.", "I don't know the answer of that coding question", ""],
)
def test_passing_moves_on_without_asking_the_provider(
    monkeypatch: pytest.MonkeyPatch, answer: str
) -> None:
    async def fail_if_called(*args, **kwargs):
        raise AssertionError("Skipping should not call the AI provider")

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fail_if_called)
    state = _sample_state()
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/interview/turn",
            json={
                "state": state.model_dump(),
                "candidate_answer": answer,
                "skip_question": not answer,
                "provider_configs": [],
            },
        )
    assert response.status_code == 200
    result = response.json()
    assert result["transition_action"] == "next_question"
    assert result["meta"] is None
    assert result["assessment"]["evidence_strength"] == "none"
    assert result["state"]["current_competency"] == "Databases"
    assert result["state"]["current_question"] != state.current_question
    assert result["state"]["follow_up_streak"] == 0


def test_followup_and_stream_endpoint(monkeypatch: pytest.MonkeyPatch) -> None:
    responses = iter(
        [
            # 1) AnswerAssessmentOutput (triggers follow-up)
            """{
              "evidence_strength": "weak",
              "evidence_summary": "Vague answer without idempotency key persistence.",
              "gaps_detected": ["Idempotency key storage", "Concurrency race conditions"],
              "incorrect_claims": [],
              "off_topic": false,
              "recommended_difficulty_delta": 0,
              "needs_follow_up": true,
              "follow_up_focus": "Probe how keys are stored atomically.",
              "score_hint": 45
            }""",
            # 2) GeneratedQuestionOutput
            """{
              "question": "How do you atomically store idempotency keys under retries?",
              "competency": "API Design",
              "requires_coding_task": false
            }""",
        ]
    )

    async def fake_complete(self, config, messages, **kwargs):  # noqa: ANN001
        return next(responses)

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)

    state = _sample_state().model_dump()
    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/interview/turn/stream",
            json={
                "state": state,
                "candidate_answer": "I would just check if the request happened before.",
                "provider_configs": [_sample_provider()],
            },
        )
    assert resp.status_code == 200
    body = resp.text
    assert "event: token" in body
    assert "event: state" in body
    assert '"transition_action":"follow_up"' in body
    assert '"follow_up_streak":1' in body


def test_provider_failure_returns_502_with_its_message(monkeypatch: pytest.MonkeyPatch) -> None:
    async def failing_complete(self, config, messages, **kwargs):  # noqa: ANN001
        raise ProviderError("Quota exceeded", category="quota", status_code=429, retryable=False)

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", failing_complete)

    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/interview/turn",
            json={
                "state": _sample_state().model_dump(),
                "candidate_answer": "My detailed answer",
                "provider_configs": [_sample_provider()],
            },
        )
    assert resp.status_code == 502
    assert resp.json()["detail"] == "Quota exceeded"


@pytest.mark.parametrize("source", ["jd", "resume"])
def test_interview_start_includes_confirmed_evidence(
    monkeypatch: pytest.MonkeyPatch, source: str
) -> None:
    async def fake_complete(self, config, messages, **kwargs):
        assert f"Interview source: {source}" in messages[1].content
        assert "15 accounts" in messages[1].content
        assert "Invented company" not in messages[1].content
        assert "Never assume" in messages[0].content
        assert "Event Relay: Delivers events with retry queues" in messages[1].content
        return """{
          "question": "How did you decide when Event Relay should retry an event?",
          "competency": "API Design",
          "requires_coding_task": false
        }"""

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)
    state = _sample_state().model_dump()
    state["status"] = "ready"
    state["turns"] = []
    state["jd_analysis"]["source"] = source
    state["candidate_profile"] = {
        "skills": ["FastAPI"],
        "experiences": [
            {"role": "Associate", "highlights": ["Onboarded 15 accounts"]},
            {"role": "Lead", "company": "Invented company", "source": "inferred"},
        ],
        "projects": [{"name": "Event Relay", "description": "Delivers events with retry queues"}],
    }
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/interview/start",
            json={"state": state, "provider_configs": [_sample_provider()]},
        )

    assert response.status_code == 200
    assert response.json()["state"]["status"] == "in_progress"
    assert "Event Relay" in response.json()["interviewer_message"]


def _reply_in_turn(monkeypatch: pytest.MonkeyPatch, *replies: dict) -> list[str]:
    """Answer each model call with the next reply and record the prompts."""
    prompts: list[str] = []
    queue = iter(replies)

    async def fake_complete(self, config, messages, **kwargs):  # noqa: ANN001
        prompts.append(messages[-1].content)
        return json.dumps(next(queue))

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)
    return prompts


def _post(path: str, state: InterviewStatePayload, **extra: object):
    with TestClient(app) as client:
        return client.post(
            f"/api/v1/interview/{path}",
            json={"state": state.model_dump(), "provider_configs": [_sample_provider()], **extra},
        )


STRONG = {
    "evidence_strength": "strong",
    "evidence_summary": "Clear.",
    "score_hint": 80,
}


def test_interview_can_start_after_the_first_attempt_failed(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _reply_in_turn(monkeypatch, {"question": "How do you version an API?", "competency": "x"})
    state = _sample_state()
    state.status = "error_recoverable"
    state.turns = []
    state.current_question = None
    response = _post("start", state)
    assert response.status_code == 200
    assert response.json()["state"]["status"] == "in_progress"
    # A second start must not wipe or duplicate the opening question.
    started = InterviewStatePayload(**response.json()["state"])
    assert _post("start", started).status_code == 400


def test_renamed_competency_does_not_leave_the_planned_one_unassessed(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    prompts = _reply_in_turn(
        monkeypatch,
        STRONG,
        {"question": "How do you index a table?", "competency": "Database indexing & tuning"},
        STRONG,
        {"question": "When do you cache?", "competency": "caching"},
    )
    first = _post("turn", _sample_state(), candidate_answer="With an idempotency key.").json()
    assert first["state"]["current_competency"] == "Databases"
    assert "Role: Backend Engineer (Senior)" in prompts[1]
    assert "With an idempotency key." in prompts[1]

    state = InterviewStatePayload(**first["state"])
    second = _post("turn", state, candidate_answer="A B-tree on the filter column.").json()
    assert second["transition_action"] == "advance_stage"
    assert second["state"]["current_competency"] == "Caching"
    assert [c["competency"] for c in second["state"]["competency_coverage"]] == [
        "API Design",
        "Databases",
        "Caching",
    ]


def test_ending_early_without_an_answer_is_not_graded_as_one(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _reply_in_turn(monkeypatch)
    state = _sample_state()
    nothing_yet = _post("turn", state, end_early=True)
    assert nothing_yet.status_code == 400
    assert "at least one question" in nothing_yet.json()["detail"]
    assert _post("turn", state, candidate_answer="   ").status_code == 400

    state.turns.append(
        InterviewTurn(
            id="a1",
            turn_index=2,
            stage_id="stage-1",
            role="candidate",
            content="Use a key.",
            created_at="2026-01-01T00:01:00Z",
        )
    )
    ended = _post("turn", state, end_early=True)
    assert ended.status_code == 200
    body = ended.json()
    assert body["state"]["status"] == "completed"
    assert [t["role"] for t in body["state"]["turns"]].count("candidate") == 1


def test_coding_stage_always_brings_a_task_for_the_question_on_screen(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    task = {
        "id": "task-1",
        "title": "Two Sum",
        "prompt": "Return two indices.",
        "competency": "Arrays",
        "test_cases": [{"id": "t", "name": "a"}, {"id": "t", "name": "b"}],
    }
    prompts = _reply_in_turn(
        monkeypatch,
        {"question": "Solve Two Sum.", "competency": "Arrays", "coding_task": task},
        {**STRONG, "needs_follow_up": True},
        {"question": "What is its complexity?", "competency": "Complexity"},
        STRONG,
        {"question": "Merge two sorted lists.", "competency": "Lists"},
    )
    state = _sample_state()
    state.status = "ready"
    state.turns = []
    state.competency_coverage = []
    state.interview_plan.stages = [
        InterviewStage(
            id="s1",
            title="Coding",
            category="coding",
            competencies=["Arrays", "Lists"],
            requires_coding=True,
        )
    ]
    opened = _post("start", state).json()["state"]
    first_task = opened["active_coding_task"]
    assert [case["id"] for case in first_task["test_cases"]] == ["case-1", "case-2"]

    followed = _post(
        "turn", InterviewStatePayload(**opened), candidate_answer="Use a hash map."
    ).json()["state"]
    assert "Return two indices." in prompts[1]
    assert followed["active_coding_task"]["id"] == first_task["id"]
    assert followed["current_competency"] == "Arrays"

    moved_on = _post("turn", InterviewStatePayload(**followed), candidate_answer="O(n).").json()[
        "state"
    ]
    assert moved_on["active_coding_task"]["prompt"] == "Merge two sorted lists."
    assert moved_on["active_coding_task"]["id"] != first_task["id"]


def test_coding_plan_always_has_a_coding_stage_and_unique_ids(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    stage = {"id": "stage", "category": "technical", "competencies": ["Arrays"]}
    _reply_in_turn(
        monkeypatch,
        {
            "id": "p",
            "role_title": "Engineer",
            "interview_type": "coding",
            "intensity": "standard",
            "company_environment": "",
            "estimated_total_minutes": 30,
            "stages": [{**stage, "title": "One"}, {**stage, "title": "Two"}],
        },
    )
    state = _sample_state()
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/interview/plan",
            json={
                "jd_analysis": state.jd_analysis.model_dump(),
                "candidate_profile": state.candidate_profile.model_dump(),
                "interview_type": "coding",
                "provider_configs": [_sample_provider()],
            },
        )
    stages = response.json()["plan"]["stages"]
    assert [s["id"] for s in stages] == ["stage-1", "stage-2"]
    assert [s["requires_coding"] for s in stages] == [True, False]


def test_stream_stays_alive_while_a_slow_model_thinks(monkeypatch: pytest.MonkeyPatch) -> None:
    async def slow_turn(payload):  # noqa: ANN001
        await asyncio.sleep(0.05)
        raise ValueError("done waiting")

    monkeypatch.setattr("app.routers.interview.HEARTBEAT_SECONDS", 0.01)
    monkeypatch.setattr("app.routers.interview.submit_candidate_turn", slow_turn)
    state = _sample_state()
    response = _post("turn/stream", state, candidate_answer="An answer")
    assert response.text.count(": waiting") >= 2
    assert "done waiting" in response.text


def test_weak_answers_never_raise_the_difficulty(monkeypatch: pytest.MonkeyPatch) -> None:
    state = _sample_state()
    _reply_in_turn(
        monkeypatch,
        {**STRONG, "evidence_strength": "weak", "recommended_difficulty_delta": 1},
        {"question": "What does an index do?", "competency": "Databases"},
    )
    response = _post("turn", state, candidate_answer="Not sure how that works.")
    assert response.json()["state"]["current_difficulty"] == state.current_difficulty


def test_a_repeated_question_is_asked_for_again(monkeypatch: pytest.MonkeyPatch) -> None:
    asked = "How would you design the HTTP methods and paths for a payments API?"
    state = _sample_state()
    state.turns[0].content = state.current_question = asked
    operations = _reply_in_turn(
        monkeypatch,
        STRONG,
        {"question": "How would you design HTTP methods and paths for the payments API?",
         "competency": "Databases"},
        {"question": "When does an index slow a table down?", "competency": "Databases"},
    )  # fmt: skip
    response = _post("turn", state, candidate_answer="With POST and an idempotency key.")
    assert response.json()["state"]["current_question"] == "When does an index slow a table down?"
    assert len(operations) == 3


def test_the_request_for_a_coding_question_asks_for_every_part_but_starter_code() -> None:
    task = RequestedCodingQuestion.model_json_schema()["$defs"]["RequestedCodingTask"]
    assert {"title", "prompt", "test_cases"} <= set(task["required"])
    assert "starter_code" not in task["properties"]
    assert "coding_task" not in RequestedQuestion.model_json_schema()["properties"]


def test_hosted_plan_prepares_only_opening_and_reviews_on_request(monkeypatch):
    calls = []

    async def respond(config, url, headers, body, timeout_seconds):
        calls.append((config.live, body))
        if not config.live:
            return {
                "message": {
                    "content": json.dumps(
                        dict(
                            evidence_strength="partial",
                            evidence_summary="Covered replay protection",
                            score_hint=70,
                        )
                    )
                }
            }
        assert body["options"]["stop"] == ["?"]
        assert body["options"]["num_predict"] <= 48
        assert timeout_seconds <= 10
        return {
            "message": {
                "content": "How would you design an API"
                if len(calls) == 1
                else "Was the token time limited"
            }
        }

    monkeypatch.setattr("app.providers.adapters._post_json", respond)
    state = _sample_state().model_dump()
    state.update(status="ready", turns=[], competency_coverage=[])
    with TestClient(app) as c:
        result = c.post(
            "/api/v1/interview/plan",
            json=dict(
                jd_analysis=state["jd_analysis"],
                candidate_profile=state["candidate_profile"],
                interview_type="technical",
                provider_configs=[],
            ),
        )
        assert result.status_code == 200
        state["interview_plan"] = result.json()["plan"]
        start = c.post(
            "/api/v1/interview/start", json=dict(state=state, provider_configs=[])
        ).json()
        assert start["interviewer_message"] == "How would you design an API?"
        assert len(calls) == 1
        result = c.post(
            "/api/v1/interview/turn/stream",
            json=dict(
                state=start["state"],
                candidate_answer="I issue a random token for each request",
                provider_configs=[],
            ),
        )
        assert result.text.count("event: token") == 1
        follow = json.loads(result.text.split("event: state\ndata: ")[1].splitlines()[0])
        assert follow["transition_action"] == "follow_up"
        assert follow["assessment"] is None
        assert follow["interviewer_message"] == "Was the token time limited?"
        assert len(calls) == 2 and calls[-1][0]
        assert "random token" in calls[-1][1]["messages"][-1]["content"]
        review = c.post("/api/v1/interview/assessment", json=dict(state=follow["state"]))
        assert review.json()["score_hint"] == 70
        assert len(calls) == 3 and not calls[-1][0]
        prompt = calls[-1][1]["messages"][-1]["content"]
        assert "design an API" in prompt and "token time limited" not in prompt
        assert "random token" in prompt


@pytest.mark.parametrize("failure", ["slow", "repeat", "invalid", "offline"])
def test_live_failure_never_retries_or_invents_grade(monkeypatch, failure):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "mocklith_live_timeout", 0.05)
    attempts = []

    async def answer(*args, **kwargs):
        attempts.append(1)
        if failure == "slow":
            await asyncio.sleep(2)
        if failure == "offline":
            raise ProviderError("offline", category="network")
        if failure == "repeat":
            return _sample_state().current_question
        return "OK"

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", answer)
    result = _post("turn", _sample_state(), provider_configs=[], candidate_answer="I used a nonce.")
    assert result.status_code == 200
    turn = result.json()
    assert attempts == [1]
    assert turn["assessment"] is None and turn["meta"] is None
    assert "nonce" in turn["interviewer_message"]
    assert turn["state"]["turns"][-2]["evaluation_snapshot"] is None


@pytest.mark.parametrize("relevant", [True, False])
def test_live_switch_keeps_latest_evidence_and_rejects_stale_topic(monkeypatch, relevant):
    calls = []

    async def answer(self, config, messages, **kwargs):
        calls.append(messages[-1].content)
        return "How would databases store the nonce?" if relevant else "What was the nonce for?"

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", answer)
    state = _sample_state()
    state.follow_up_streak = 1
    turn = _post("turn", state, provider_configs=[], candidate_answer="I used a nonce.").json()
    assert len(calls) == 1 and "I used a nonce." in calls[0]
    assert calls[0].endswith('New topic: "Databases"')
    assert state.current_question not in calls[0]
    assert bool(turn["meta"]) == relevant
    assert "database" in turn["interviewer_message"].lower()


def test_live_coding_uses_runnable_task_then_probes_submitted_code(monkeypatch):
    calls = []

    async def answer(self, config, messages, **kwargs):
        calls.append(messages[-1].content)
        return "What happens for an empty list"

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", answer)
    state = _sample_state()
    state.status = "ready"
    state.turns = []
    state.interview_plan.stages[0].requires_coding = True
    start = _post("start", state, provider_configs=[]).json()
    task = start["state"]["active_coding_task"]
    assert not calls and task["starter_code"]["python"] and len(task["test_cases"]) >= 2
    assert "solution" not in task
    result = _post(
        "turn",
        InterviewStatePayload.model_validate(start["state"]),
        provider_configs=[],
        code_submission={
            "language": "python",
            "code": "print(items[0])",
            "passed_tests": 1,
            "total_tests": 3,
        },
    )
    assert result.status_code == 200
    assert len(calls) == 1 and "items[0]" in calls[0] and "1/3" in calls[0]
    assert result.json()["state"]["active_coding_task"]["id"] == task["id"]


def test_busy_interviews_choose_probes_from_current_answer(monkeypatch):
    async def busy(*args, **kwargs):
        raise ProviderError("busy", category="rate_limit")

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", busy)
    cases = [
        ("I used Redis with short expiry.", "write"),
        ("I reproduced a flaky checkout in Playwright.", "defect"),
        ("I split the dataset chronologically.", "future"),
        ("I interviewed nine customers.", "sample"),
        ("I proposed a trial to compare both options.", "comparison"),
        ("I wrote a rollout checklist.", "pause"),
    ]
    for answer, expected in cases:
        turn = _post("turn", _sample_state(), provider_configs=[], candidate_answer=answer).json()
        assert turn["meta"] is None and turn["assessment"] is None
        assert expected in turn["interviewer_message"]


@pytest.mark.parametrize(
    ("answer", "question", "reject"),
    [
        ("I proposed a pilot.", "How did you ensure the pilot was completed?", True),
        ("I wrote a checklist.", "How did you finish under budget?", True),
        ("I cleaned the data.", "How did you handle missing values?", True),
        ("I wrote a checklist.", "How did you ensure it was effective in reducing errors?", True),
        ("I introduced a queue.", "What was the key to its success?", True),
        ("I ran the pilot and we finished on time.", "How did you finish on time?", False),
        ("I proposed an experiment.", "How would you measure success?", False),
        ("I updated the process.", "Did the error rate decrease?", False),
        ("I tried a new approach.", "How did you decide whether it was successful?", False),
    ],
)
def test_probe_does_not_treat_unstated_outcomes_as_facts(answer, question, reject):
    from app.interview.live import unsupported_premise

    assert unsupported_premise(question, answer) is reject


def test_ungrounded_live_probe_uses_neutral_question_without_grading(monkeypatch):
    async def assume_success(*args, **kwargs):
        return "How did you meet the target on time and under budget?"

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", assume_success)
    turn = _post(
        "turn",
        _sample_state(),
        provider_configs=[],
        candidate_answer="I wrote a rollout checklist.",
    ).json()
    assert "budget" not in turn["interviewer_message"]
    assert "rollout" in turn["interviewer_message"]
    assert turn["meta"] is None and turn["assessment"] is None


@pytest.mark.parametrize(
    ("answer", "irrelevant"),
    [
        ("I removed duplicate customer records by comparing IDs.", "retry"),
        ("I compared our forecast with actual spending.", "groups"),
        ("I used a checklist to inspect a shipment.", "rollout"),
        ("I added an index to the handbook.", "execution plan"),
        ("I checked the expiry date on each batch.", "races with a write"),
    ],
)
def test_overload_probes_do_not_infer_an_unrelated_domain(monkeypatch, answer, irrelevant):
    async def busy(*args, **kwargs):
        raise ProviderError("busy", category="rate_limit")

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", busy)
    result = _post("turn", _sample_state(), provider_configs=[], candidate_answer=answer).json()
    assert result["interviewer_message"].endswith("?")
    assert irrelevant not in result["interviewer_message"].lower()


@pytest.mark.parametrize(
    ("answer", "expected"),
    [
        ("I found duplicate transactions in our billing report.", "valid repeat"),
        ("We forecast demand using a rolling average.", "past results"),
        ("I interviewed 12 customers who stopped renewing.", "sample"),
        ("I used Redis with a short TTL.", "stale"),
        ("I used Redis without setting a TTL.", ""),
        ("I use SQL to build reports.", ""),
        ("We analyzed customer churn. I interviewed users about sign-up.", ""),
        ("I surveyed customers and corrected for sampling bias.", ""),
        ("I tuned cache expiry and monitored stale responses.", ""),
        ("I ran a test. There was intermittent rain.", ""),
    ],
)
def test_focused_probe_needs_clear_evidence(answer, expected):
    from app.interview.adaptive import focused_probe

    result = focused_probe(answer)
    assert expected in result if expected else not result


def test_local_first_reserves_generation_for_unresolved_prompts(monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "mocklith_local_first", True)
    calls = []

    async def generate(self, config, messages, **kwargs):
        calls.append(kwargs["timeout_seconds"])
        return "What would you do if the cache became unavailable?"

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", generate)
    state = _sample_state()
    answer = "I cached results in Redis with a 60 second expiry."
    response = _post("turn", state, provider_configs=[], candidate_answer=answer).json()
    assert "stale" in response["interviewer_message"]
    assert response["meta"] is None and response["assessment"] is None and calls == []
    state.current_question = state.turns[0].content = response["interviewer_message"]
    repeat = _post("turn", state, provider_configs=[], candidate_answer=answer).json()
    assert repeat["meta"] and "unavailable" in repeat["interviewer_message"]
    assert calls == [3.0]


def test_local_first_busy_does_not_probe_a_rejected_approach(monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "mocklith_local_first", True)

    async def busy(*args, **kwargs):
        raise ProviderError("busy", category="rate_limit")

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", busy)
    response = _post(
        "turn",
        _sample_state(),
        provider_configs=[],
        candidate_answer="We rejected Redis because expiry was unacceptable.",
    ).json()
    assert "in its place" in response["interviewer_message"]
    assert response["meta"] is None and response["assessment"] is None


async def test_twenty_distinct_local_turns_when_model_is_offline(monkeypatch):
    """Exercise both routing paths, including less technical roles and ambiguous answers."""
    import httpx

    from app.core.config import get_settings

    cases = [
        ("Collections", "We matched duplicate invoices by their vendor ID.", "repeat transaction"),
        ("Forecasting", "Our team forecast quarterly revenue by region.", "past results"),
        ("Performance", "I refreshed the cache with a new TTL.", "stale"),
        ("Release", "We redirected traffic in a canary deployment.", "roll back"),
        ("QA", "I traced an intermittent Selenium failure in login.", "flaky test"),
        ("Validation", "I sorted the dataset chronologically for validation.", "seasonal"),
        ("People", "I paired each hire with a buddy.", "mentoring"),
        ("Research", "I surveyed users about their billing experience.", "sample"),
        ("Growth", "I measured conversion in an A/B test.", "guardrail"),
        ("Storage", "I added a composite index to improve performance.", "writes"),
        ("Retention", "We studied churn among our new customers.", "warning"),
        ("Pricing", "We chose a monthly subscription.", ""),
        ("Procurement", "I compared costs across several suppliers.", ""),
        ("Risk", "I rejected a revenue forecast based on too few observations.", ""),
        ("Reporting", "I don't use Redis or set a TTL.", ""),
        ("Teaching", "I used pair work for reading comprehension.", ""),
        ("Accessibility", "I asked participants to review the new layout.", ""),
        ("Scheduling", "We staffed shifts by time zone.", ""),
        ("Care", "I ran a test for an intermittent fever.", ""),
        ("Planning", "We surveyed customers about churn and renewals.", ""),
    ]
    monkeypatch.setattr(get_settings(), "mocklith_local_first", True)
    attempts = []

    async def offline(*args, **kwargs):
        attempts.append(1)
        await asyncio.sleep(0)
        raise ProviderError("Unavailable", category="network")

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", offline)

    async def one(client, index, skill, answer, expected):
        state = _sample_state()
        state.id = f"distinct-{index}"
        state.current_competency = state.turns[0].competency = skill
        state.interview_plan.stages[0].competencies[0] = skill
        state.competency_coverage[0].competency = skill
        state.current_question = state.turns[0].content = f"How did you approach {skill}?"
        res = await client.post(
            "/api/v1/interview/turn",
            headers={"X-Mocklith-Client": state.id},
            json={"state": state.model_dump(), "provider_configs": [], "candidate_answer": answer},
        )
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["state"]["id"] == state.id
        assert data["state"]["turns"][-2]["content"] == answer
        assert data["meta"] is None and data["assessment"] is None
        # Without a ready question for the subject, the follow-up says the answer back.
        assert (expected or answer.split()[-1]) in data["interviewer_message"]

    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://testserver"
    ) as client:
        await asyncio.gather(*(one(client, i, *case) for i, case in enumerate(cases)))
    assert len(attempts) == 9


def test_cloud_consent_is_required_and_failures_stay_local(monkeypatch):
    from app.providers import workers_ai

    attempts = []

    async def unavailable(*args, **kwargs):
        attempts.append("cloud")
        raise ProviderError("busy", category="rate_limit")

    async def local(*args, **kwargs):
        attempts.append("local")
        return "What evidence would you gather?"

    monkeypatch.setattr(workers_ai, "available", lambda: True)
    monkeypatch.setattr(workers_ai, "follow_up", unavailable)
    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", local)
    inputs = dict(candidate_answer="I used a nonce for each request.", provider_configs=[])
    _post("turn", _sample_state(), **inputs)
    assert attempts == ["local"]
    assert _post("turn", _sample_state(), **inputs, cloud_followups="true").status_code == 422
    result = _post("turn", _sample_state(), **inputs, cloud_followups=True).json()
    assert result["meta"] is None and "nonce" in result["interviewer_message"]
    assert attempts == ["local", "cloud"]
    _post(
        "turn",
        _sample_state(),
        **inputs,
        cloud_followups=True,
        code_submission={
            "language": "python",
            "code": "print(2)",
            "passed_tests": 1,
            "total_tests": 2,
        },
    )
    assert attempts == ["local", "cloud", "local"]


def test_instant_setup_reaches_first_question_without_inference(monkeypatch):
    async def unexpected(*args, **kwargs):
        pytest.fail("Instant setup must never call a model")

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", unexpected)
    state = _sample_state().model_dump()
    state.update(status="ready", turns=[], competency_coverage=[])
    with TestClient(app) as client:
        plan = client.post(
            "/api/v1/interview/plan",
            json=dict(
                jd_analysis=state["jd_analysis"],
                candidate_profile=state["candidate_profile"],
                interview_type="technical",
                instant_opening=True,
                provider_configs=[],
            ),
        )
        assert plan.status_code == 200 and plan.json()["meta"] is None
        state["interview_plan"] = plan.json()["plan"]
        first = client.post(
            "/api/v1/interview/start", json=dict(state=state, provider_configs=[])
        ).json()
        assert first["interviewer_message"] == state["interview_plan"]["opening_question"]
        assert first["interviewer_message"].endswith("?")
