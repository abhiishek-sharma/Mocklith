"""Tests for interview planning, adaptive state transitions, coverage, and SSE streaming."""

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


def test_provider_failure_returns_502_with_category(monkeypatch: pytest.MonkeyPatch) -> None:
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
    assert "[quota]" in resp.json()["detail"]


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
