"""Exercise the coach's resume-to-practice flow with a mocked model."""

import json

import pytest
from fastapi.testclient import TestClient

from app.analysis.resume_curriculum import point_batches, resume_points
from app.core.config import Settings
from app.main import app
from app.providers.adapters import OpenAICompatibleAdapter


def test_resume_drill_and_feedback(monkeypatch: pytest.MonkeyPatch) -> None:
    claim = {
        "label": "Event Relay",
        "evidence": "Built a webhook retry service.",
        "area": "projects",
        "mastery": ["Explain how you verified retry behavior."],
    }
    drill = {
        "title": "Explain Event Relay",
        "why": "Practise describing your own contribution.",
        "lesson": "Separate your decision, action, and verification.",
        "prompt": "How did you check that a retry could not deliver an event twice?",
        "code": "",
        "success_check": "Explain your change and how you tested it.",
    }
    feedback = {
        "scores": {"understanding": 3, "reasoning": 2, "clarity": 3},
        "gaps": ["No concrete verification step."],
        "worked": "You described the deduplication change.",
        "improve": "Explain how you verified it.",
        "example": "I tested by submitting the same event twice.",
        "next_step": "Repeat the answer with the exact test you ran.",
    }
    outputs = iter(
        [
            {
                "points": [
                    {
                        "source_id": 1,
                        "label": claim["label"],
                        "area": claim["area"],
                        "mastery": claim["mastery"],
                    }
                ]
            },
            drill,
            feedback,
        ]
    )
    prompts = []

    async def complete(self, config, messages, **kwargs):
        prompts.append(json.loads(messages[1].content))
        return json.dumps(next(outputs))

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", complete)
    config = {
        "id": "test",
        "name": "Test",
        "provider_id": "groq",
        "api_key": "test-key",
        "base_url": "https://api.groq.com/openai/v1",
        "selected_model": "openai/gpt-oss-120b",
    }
    with TestClient(app) as client:
        base = {"provider_configs": [config]}
        mapped = client.post(
            "/api/v1/coach/resume",
            json={
                **base,
                "resume": "Projects\nBuilt a webhook retry service.\nSkills: Python, FastAPI",
            },
        )
        exercise = client.post(
            "/api/v1/coach/drill",
            json={**base, "lane": "resume", "language": "python", "focus": claim["label"]},
        )
        checked = client.post(
            "/api/v1/coach/check",
            json={**base, "lane": "resume", "drill": drill, "answer": "I added deduplication."},
        )

    assert mapped.status_code == exercise.status_code == checked.status_code == 200
    mapped_claims = mapped.json()["claims"]
    assert mapped_claims[0] == {**claim, "source_only": False}
    assert [
        (item["evidence"], item["area"], item["source_only"]) for item in mapped_claims[1:]
    ] == [
        ("Python", "skills", True),
        ("FastAPI", "skills", True),
    ]
    assert exercise.json() == drill
    assert checked.json() == {**feedback, "rating": "developing", "grade": 68}
    assert all("provider_configs" not in prompt for prompt in prompts)
    assert [point["text"] for point in prompts[0]["points"]] == [
        "Built a webhook retry service.",
        "Python",
        "FastAPI",
    ]


def test_an_ordinary_resume_becomes_topics_without_its_name_and_headings() -> None:
    points = resume_points(
        """ASHA RAO
Backend Engineer
Noida, India | asha@example.com | +91 98765 43210
PROFESSIONAL SUMMARY
Backend engineer with four years of experience in payments.
WORK HISTORY
Senior Engineer, Paytone | Jan 2023 - Present
• Built an event relay in FastAPI
Page 1 of 2
TECHNICAL SKILLS
Languages: Python, Go
Tools & Cloud: Docker, AWS (EC2, S3)
CERTIFICATIONS & AWARDS
AWS Solutions Architect, 2024
Education
B.Tech in Computer Science, 2022
CGPA: 8.4/10"""
    )
    assert [(point.area, point.text) for point in points] == [
        (None, "Backend engineer with four years of experience in payments."),
        ("experience", "Senior Engineer, Paytone | Jan 2023 - Present"),
        ("experience", "Built an event relay in FastAPI"),
        ("skills", "Python"),
        ("skills", "Go"),
        ("skills", "Docker"),
        ("skills", "AWS (EC2, S3)"),
        ("achievements", "AWS Solutions Architect, 2024"),
        ("education", "B.Tech in Computer Science, 2022"),
    ]


def test_curriculum_batches_keep_all_source_points() -> None:
    projects = [f"Built a distinct service for team {index}." for index in range(34)]
    points = resume_points(
        "\n".join(
            [
                "name@example.com",
                "----------",
                "Projects",
                *projects,
                "Education: BSc in Computer Science",
                "Technical skills: Python, TypeScript",
                "Certifications",
                "Cloud Practitioner",
            ]
        )
    )
    batches = list(point_batches(points))
    assert len(batches) > 1
    assert [point.text for batch in batches for point in batch] == [
        *projects,
        "BSc in Computer Science",
        "Python",
        "TypeScript",
        "Cloud Practitioner",
    ]
    assert [point.area for point in points[-4:]] == [
        "education",
        "skills",
        "skills",
        "achievements",
    ]


def test_local_coach_uses_ollama_even_without_a_saved_provider(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    model = "qwen3.5:mocklith-coach"
    lesson = {
        "title": "Functions",
        "why": "Practise scope.",
        "lesson": "A local variable lives inside its function.",
        "prompt": "Why can another function not read that local variable?",
        "success_check": "Explain scope and where the variable was declared.",
    }

    monkeypatch.setattr(
        "app.routers.coach.get_settings",
        lambda: Settings(mocklith_coach_local_model=model),
    )

    async def list_models(self, config, **kwargs):
        return [model]

    async def complete(self, config, messages, **kwargs):
        assert config.provider_id == "ollama"
        assert config.base_url == "http://127.0.0.1:11434/v1"
        assert config.selected_model == model
        assert not config.api_key
        # The adapter then allows a model on this computer ten minutes.
        assert kwargs["timeout_seconds"] is None
        return json.dumps(lesson)

    monkeypatch.setattr(OpenAICompatibleAdapter, "list_models", list_models)
    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", complete)
    with TestClient(app) as client:
        assert client.get("/api/v1/coach/local-model").json() == {"model": model, "installed": True}
        response = client.post(
            "/api/v1/coach/drill",
            json={"use_local_model": True, "language": "python", "lane": "concepts"},
        )
    assert response.status_code == 200
    assert response.json()["title"] == "Functions"
