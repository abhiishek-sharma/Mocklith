"""Tests for post-interview evaluation scoring, recommendation bands, and report generation."""

import copy
import json

import pytest
from fastapi.testclient import TestClient

from app.evaluation.service import map_score_to_recommendation
from app.interview.schemas import SKIPPED_SUMMARY
from app.main import app
from app.providers.adapters import OpenAICompatibleAdapter


def test_recommendation_band_thresholds() -> None:
    assert map_score_to_recommendation(90) == "Strong Hire"
    assert map_score_to_recommendation(75) == "Hire"
    assert map_score_to_recommendation(60) == "Borderline"
    assert map_score_to_recommendation(40) == "Not Recommended"


EVALUATION = """{
  "technical_score": 82,
  "problem_solving_evaluation": "Structured decomposition of edge cases.",
  "written_communication_evaluation": "Clear and concise written explanations.",
  "competency_scores": [
    {
      "competency": "API Design",
      "score": 86,
      "evidence_level": "strong",
      "summary": "Demonstrated idempotency and pagination design."
    }
  ],
  "strengths": ["Clear trade-off reasoning"],
  "weaknesses": ["Missed rate-limit header conventions"],
  "knowledge_gaps": ["Retry-After header semantics"],
  "recommendations": ["Practice RFC 9110 caching/rate-limit headers"],
  "job_readiness_assessment": "Ready for senior backend interviews.",
  "question_evaluations": [
    {
      "question_id": "q1",
      "question": "How do you design idempotent REST APIs?",
      "candidate_response": "Use an Idempotency-Key header stored atomically.",
      "competency_assessed": "API Design",
      "score": 86,
      "evaluation": "Accurate atomic persistence approach.",
      "correct_elements": ["Idempotency-Key header", "Atomic DB constraint"],
      "missing_concepts": ["TTL expiration policy"],
      "incorrect_claims": [],
      "ideal_answer": "Persist request hash and response atomically with TTL.",
      "improvement_guidance": "Discuss key TTL and payload mismatch handling."
    }
  ]
}"""

PAYLOAD = {
    "state": {
        "id": "sess-eval-1",
        "title": "Backend Engineer",
        "status": "completed",
        "jd_analysis": {
            "job_title": "Backend Engineer",
            "seniority": "Senior",
            "role_type": "Backend",
            "raw_summary": "Backend role.",
            "assessment_criteria": ["API correctness"],
        },
        "candidate_profile": {"skipped": True},
        "interview_plan": {
            "id": "plan-1",
            "role_title": "Backend Engineer",
            "interview_type": "technical",
            "intensity": "standard",
            "company_environment": "SaaS",
            "estimated_total_minutes": 25,
            "stages": [
                {
                    "id": "stage-1",
                    "title": "APIs",
                    "category": "technical",
                    "competencies": ["API Design"],
                }
            ],
        },
        "turns": [
            {
                "id": "q1",
                "turn_index": 1,
                "stage_id": "stage-1",
                "role": "interviewer",
                "content": "How do you design idempotent REST APIs?",
                "competency": "API Design",
                "created_at": "2026-01-01T00:00:00Z",
            },
            {
                "id": "a1",
                "turn_index": 2,
                "stage_id": "stage-1",
                "role": "candidate",
                "content": "Use an Idempotency-Key header stored atomically.",
                "competency": "API Design",
                "created_at": "2026-01-01T00:01:00Z",
            },
        ],
        "competency_coverage": [
            {
                "competency": "API Design",
                "assessed_count": 1,
                "evidence_strength": "strong",
            }
        ],
    },
    "provider_configs": [
        {
            "id": "p1",
            "name": "OpenAI",
            "provider_id": "openai",
            "base_url": "https://api.openai.com/v1",
            "api_key": "sk-test",
            "selected_model": "gpt-4o-mini",
            "is_default": True,
            "enabled": True,
        }
    ],
}


def test_generate_report_endpoint(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_complete(self, config, messages, **kwargs):  # noqa: ANN001
        return EVALUATION

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)

    with TestClient(app) as client:
        resp = client.post("/api/v1/evaluation/report", json=PAYLOAD)
    assert resp.status_code == 200
    report = resp.json()["report"]
    assert report["schema_version"] == "1.0.0"
    assert report["overall_score"] == 84
    assert report["hiring_recommendation"] == "Hire"
    assert "Simulated Interview Assessment" in report["simulated_assessment_notice"]
    assert len(report["question_evaluations"]) == 1


def test_report_covers_every_answer_even_when_the_model_skips_some(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def fake_complete(self, config, messages, **kwargs):  # noqa: ANN001
        evaluation = json.loads(EVALUATION)
        evaluation["question_evaluations"][0] = {
            "question_id": "Q2",
            "score": 90,
            "evaluation": "Good.",
            "ideal_answer": "Use cursors.",
            "improvement_guidance": "None.",
        }
        evaluation["competency_scores"].append(
            {
                "competency": "Leadership",
                "score": 0,
                "evidence_level": "insufficient",
                "summary": "Not discussed.",
            }
        )
        return json.dumps(evaluation)

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)
    payload = copy.deepcopy(PAYLOAD)
    state = payload["state"]
    question, answer = state["turns"]
    answer["evaluation_snapshot"] = {"evidence_summary": "Mostly right.", "score_hint": 65}
    state["turns"] += [
        {**question, "id": "q2", "turn_index": 3, "content": "How do you paginate?"},
        {**answer, "id": "a2", "turn_index": 4, "content": "With cursors."},
        # Asked, but the candidate ended the interview before answering.
        {**question, "id": "q3", "turn_index": 5, "content": "How do you cache?"},
    ]
    state["competency_coverage"].append({"competency": "Leadership", "assessed_count": 0})

    with TestClient(app) as client:
        report = client.post("/api/v1/evaluation/report", json=payload).json()["report"]

    first, second = report["question_evaluations"]
    assert (first["score"], first["evaluation"]) == (65, "Mostly right.")
    assert (second["score"], second["question"]) == (90, "How do you paginate?")
    assert second["candidate_response"] == "With cursors."
    # The competency nobody asked about neither lowers the score nor shows up as a zero.
    assert report["overall_score"] == 84
    assert [c["competency"] for c in report["competency_scores"]] == ["API Design"]
    assert "Leadership" in report["recommendations"][-1]


def test_a_skipped_question_scores_nothing_however_kind_the_model_is(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def fake_complete(self, config, messages, **kwargs):  # noqa: ANN001
        return EVALUATION

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)
    payload = copy.deepcopy(PAYLOAD)
    question, answer = payload["state"]["turns"]
    answer["evaluation_snapshot"] = {"evidence_summary": SKIPPED_SUMMARY, "score_hint": 0}
    with TestClient(app) as client:
        nothing_answered = client.post("/api/v1/evaluation/report", json=payload)
        payload["state"]["turns"] += [
            {**question, "id": "q2", "turn_index": 3},
            {**answer, "id": "a2", "turn_index": 4, "evaluation_snapshot": None},
        ]
        one_answered = client.post("/api/v1/evaluation/report", json=payload)
    assert nothing_answered.status_code == 400
    assert "skipped" in nothing_answered.json()["detail"]
    skipped = one_answered.json()["report"]["question_evaluations"][0]
    assert (skipped["score"], skipped["correct_elements"]) == (0, [])


def test_hosted_report_uses_percentage_anchors(monkeypatch: pytest.MonkeyPatch) -> None:
    async def respond(self, config, messages, **kwargs):
        assert "percentages from 0 to 100" in messages[0].content
        schema = kwargs["output_schema"]
        for score in [
            schema["properties"]["technical_score"],
            schema["$defs"]["HostedCompetency"]["properties"]["score"],
            schema["$defs"]["HostedQuestion"]["properties"]["score"],
        ]:
            assert score["enum"] == list(range(0, 101, 10))
        output = json.loads(EVALUATION)
        output["technical_score"] = 70
        for key in ["competency_scores", "question_evaluations"]:
            for row in output[key]:
                row["score"] = 80
        valid = output["competency_scores"][0]
        output["competency_scores"].extend(
            [
                {**valid, "competency": "Invented skill", "score": 0},
                {**valid, "competency": "  API DESIGN ", "score": 10},
            ]
        )
        return json.dumps(output)

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", respond)
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/evaluation/report", json={**PAYLOAD, "provider_configs": []}
        )
    assert response.status_code == 200
    assert response.json()["report"]["overall_score"] == 76
    assert len(response.json()["report"]["competency_scores"]) == 1


def _report(monkeypatch: pytest.MonkeyPatch, evaluation: dict, payload: dict = PAYLOAD) -> dict:
    async def fake_complete(self, config, messages, **kwargs):  # noqa: ANN001
        return json.dumps(evaluation)

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)
    with TestClient(app) as client:
        return client.post("/api/v1/evaluation/report", json=payload).json()["report"]


def test_totals_stay_near_the_answers_they_sum_up(monkeypatch: pytest.MonkeyPatch) -> None:
    evaluation = json.loads(EVALUATION)
    evaluation["question_evaluations"][0]["score"] = 25
    report = _report(monkeypatch, evaluation)
    assert report["overall_score"] == 35
    assert report["competency_scores"][0]["score"] == 35
    assert report["hiring_recommendation"] == "Not Recommended"


def test_an_answer_the_model_left_out_is_unscored_and_not_a_zero(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    payload = copy.deepcopy(PAYLOAD)
    question, answer = payload["state"]["turns"]
    payload["state"]["turns"] += [
        {**question, "id": "q2", "turn_index": 3, "content": "How do you paginate?"},
        {**answer, "id": "a2", "turn_index": 4, "content": "With cursors."},
    ]
    report = _report(monkeypatch, json.loads(EVALUATION), payload)
    assert [item["scored"] for item in report["question_evaluations"]] == [True, False]
    assert report["overall_score"] == 84
    assert "could not be scored" in " ".join(report["recommendations"])


def test_credit_for_something_the_answer_never_said_is_dropped(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    payload = copy.deepcopy(PAYLOAD)
    payload["state"]["turns"][1]["content"] = (
        "I store the key and the result in one transaction, and a second call reads it."
    )
    evaluation = json.loads(EVALUATION)
    evaluation["question_evaluations"][0]["correct_elements"] = [
        "Stores key and result in one transaction",
        "Rate limiting with a token bucket",
    ]
    report = _report(monkeypatch, evaluation, payload)
    assert report["question_evaluations"][0]["correct_elements"] == [
        "Stores key and result in one transaction"
    ]
