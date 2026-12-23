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
                    "experiences": [{
                        "role": "Backend Engineer",
                        "company": "Example",
                        "highlights": ["Prevented duplicate deliveries"],
                    }],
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


def test_resume_interview_start_includes_project_evidence(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_complete(self, config, messages, **kwargs):
        assert "Interview source: resume" in messages[1].content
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
    state["jd_analysis"]["source"] = "resume"
    state["candidate_profile"] = {
        "skills": ["FastAPI"],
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

    moved_on = _post(
        "turn", InterviewStatePayload(**followed), candidate_answer="O(n)."
    ).json()["state"]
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
