"""Tests for post-interview evaluation scoring, recommendation bands, and report generation."""

import pytest
from fastapi.testclient import TestClient

from app.evaluation.service import map_score_to_recommendation
from app.main import app
from app.providers.adapters import OpenAICompatibleAdapter


def test_recommendation_band_thresholds() -> None:
    assert map_score_to_recommendation(90) == "Strong Hire"
    assert map_score_to_recommendation(75) == "Hire"
    assert map_score_to_recommendation(60) == "Borderline"
    assert map_score_to_recommendation(40) == "Not Recommended"


def test_generate_report_endpoint(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_complete(self, config, messages, **kwargs):  # noqa: ANN001
        return """{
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

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)

    payload = {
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

    with TestClient(app) as client:
        resp = client.post("/api/v1/evaluation/report", json=payload)
    assert resp.status_code == 200
    report = resp.json()["report"]
    assert report["schema_version"] == "1.0.0"
    assert report["overall_score"] == 84
    assert report["hiring_recommendation"] == "Hire"
    assert "Simulated Interview Assessment" in report["simulated_assessment_notice"]
    assert len(report["question_evaluations"]) == 1
