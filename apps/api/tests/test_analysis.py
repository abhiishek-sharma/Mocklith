"""Tests for document extraction, JD analysis, and candidate profile processing."""

import io
import json

import docx
import pytest
from fastapi.testclient import TestClient
from pypdf import PdfWriter

from app.analysis.resume_review import ResumeDraft, render_sb2nov
from app.main import app
from app.providers.adapters import OpenAICompatibleAdapter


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


def test_extract_txt_and_docx_and_reject_invalid() -> None:
    with TestClient(app) as client:
        # TXT
        resp = client.post(
            "/api/v1/analysis/extract-document",
            files={
                "file": (
                    "jd.txt",
                    b"Senior Backend Engineer\nPython   and   FastAPI",
                    "text/plain",
                )
            },
        )
        assert resp.status_code == 200
        assert resp.json()["source_type"] == "txt"
        assert "Python and FastAPI" in resp.json()["text"]

        # DOCX
        doc = docx.Document()
        doc.add_paragraph("Staff Distributed Systems Engineer")
        buf = io.BytesIO()
        doc.save(buf)
        resp_docx = client.post(
            "/api/v1/analysis/extract-document",
            files={
                "file": (
                    "resume.docx",
                    buf.getvalue(),
                    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                )
            },
        )
        assert resp_docx.status_code == 200
        assert resp_docx.json()["source_type"] == "docx"
        assert "Staff Distributed Systems Engineer" in resp_docx.json()["text"]

        # Invalid extension
        resp_bad = client.post(
            "/api/v1/analysis/extract-document",
            files={"file": ("malware.exe", b"MZ...", "application/octet-stream")},
        )
        assert resp_bad.status_code == 400

        # Invalid PDF header
        resp_fake_pdf = client.post(
            "/api/v1/analysis/extract-document",
            files={"file": ("fake.pdf", b"not a pdf", "application/pdf")},
        )
        assert resp_fake_pdf.status_code == 400


def test_analyze_jd_returns_explicit_and_inferred(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_complete(self, config, messages, **kwargs):  # noqa: ANN001
        return """{
          "job_title": "Senior Backend Engineer",
          "company_context": "B2B SaaS",
          "seniority": "Senior",
          "role_type": "Backend Engineering",
          "responsibilities": ["Design REST APIs", "Scale PostgreSQL"],
          "required_skills": [
            {"text": "Python and FastAPI", "source": "explicit", "importance": "must_have"},
            {"text": "API observability basics", "source": "inferred", "importance": "must_have"}
          ],
          "preferred_skills": [],
          "technical_competencies": ["API Design", "Database Scaling"],
          "domain_requirements": ["Multi-tenant SaaS"],
          "experience_expectations": ["5+ years backend"],
          "tools_and_technologies": ["Python", "FastAPI", "PostgreSQL"],
          "likely_interview_categories": ["technical", "coding", "system_design"],
          "assessment_criteria": ["Correctness", "Scalability"],
          "raw_summary": "Senior Python/FastAPI role."
        }"""

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)

    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/analysis/jd",
            json={
                "jd_text": (
                    "We are hiring a Senior Backend Engineer with Python, FastAPI, and PostgreSQL."
                ),
                "provider_configs": [_sample_provider()],
            },
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["analysis"]["job_title"] == "Senior Backend Engineer"
    sources = {item["source"] for item in data["analysis"]["required_skills"]}
    assert sources == {"explicit", "inferred"}
    assert data["meta"]["model"] == "gpt-4o-mini"


def test_profile_skip_does_not_call_ai() -> None:
    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/analysis/profile",
            json={"skipped": True, "linkedin_url": "https://linkedin.com/in/example"},
        )
    assert resp.status_code == 200
    body = resp.json()
    assert body["profile"]["skipped"] is True
    assert body["profile"]["experiences"] == []
    assert body["meta"] is None


def test_analyze_resume_uses_one_extraction_without_a_jd(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls = []

    async def fake_complete(self, config, messages, **kwargs):
        calls.append(messages)
        return """{
          "headline": "Backend Engineer",
          "summary": "Built a FastAPI service.",
          "skills": ["FastAPI"],
          "inferred_skills": ["Kubernetes"],
          "projects": [
            {"name": "Event Relay", "description": "Built a FastAPI service."},
            {"name": "Unconfirmed project", "source": "inferred"}
          ]
        }"""

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/analysis/resume",
            json={
                "raw_text": "Built Event Relay, a FastAPI service for delivering events.",
                "provider_configs": [_sample_provider()],
            },
        )

    assert response.status_code == 200
    assert len(calls) == 1
    body = response.json()
    assert body["analysis"]["source"] == "resume"
    assert body["analysis"]["technical_competencies"] == ["Event Relay", "FastAPI"]
    assert body["profile"]["projects"][0]["description"] == "Built a FastAPI service."


def test_resume_review_returns_evidence_links_and_escaped_latex(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls = []
    summary = (
        "Software engineer with experience building internal services, data pipelines, "
        "and accessible web applications. Collaborates with designers and analysts to "
        "ship maintainable software. Works with Python & TypeScript."
    )

    async def fake_complete(self, config, messages, **kwargs):
        calls.append(messages)
        assert "candidate/event-relay" in messages[1].content
        assert json.loads(messages[1].content)["target_job"] == "Improve retries by 10%."
        response = json.loads(r"""{
          "edits": [
            {"section": "Projects", "change": "Describe retry handling.",
             "reason": "The repository shows retries.", "repository": "candidate/event-relay",
             "source_excerpt": "Built Event Relay,  a service for delivering events."},
            {"section": "Experience", "change": "Clarify team size.",
             "reason": "Ownership is unclear.", "repository": "unknown/project",
             "source_excerpt": "Led a team of 20."}
          ],
          "draft": {"name": "A & B", "sections": [
            {"title": "Projects", "entries": [
              {"title": "event_relay", "bullets": ["Handled 10% retries", "\\input{other-file}"]}
            ]}
          ]}
        }""")
        response["draft"]["sections"].insert(
            0, {"title": "Summary", "entries": [{"title": summary}]}
        )
        return json.dumps(response)

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", fake_complete)
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/analysis/resume/review",
            json={
                "resume_text": "Built Event Relay, a service for delivering events.",
                "job_description": "Improve retries by 10%.",
                "provider_configs": [_sample_provider()],
                "evidence": [{"repository": "candidate/event-relay", "authored_commits": 4}],
            },
        )

    assert response.status_code == 200
    # The draft adds Python and 10%, so the model is asked once more, with the reasons.
    assert len(calls) == 2
    assert "10% is not in your resume." in calls[1][-1].content
    body = response.json()
    assert "“Python” is not in your resume." in [item["message"] for item in body["warnings"]]
    assert [edit["repository"] for edit in body["edits"]] == ["candidate/event-relay", ""]
    assert [edit["source_excerpt"] for edit in body["edits"]] == [
        "Built Event Relay, a service for delivering events.",
        "",
    ]
    assert body["draft"]["sections"][0]["entries"][0]["title"] == summary
    # The resume says nothing of 10%.
    assert body["unsupported_figures"] == ["10%"]
    assert body["edits"][0]["unsupported_figures"] == []
    assert r"A \& B" in body["latex"]
    assert summary.replace("&", r"\&") + r"\par" in body["latex"]
    assert r"event\_relay" in body["latex"]
    assert r"10\%" in body["latex"]
    assert r"\input{other-file}" not in body["latex"]
    assert r"\end{document}" in body["latex"]


def _upload(client: TestClient, name: str, content: bytes):
    return client.post(
        "/api/v1/analysis/extract-document",
        files={"file": (name, content, "application/octet-stream")},
    )


@pytest.mark.parametrize("encoding", ["utf-16", "utf-8-sig", "cp1252"])
def test_txt_saved_by_windows_notepad_is_read_correctly(encoding: str) -> None:
    text = "José – Backend Engineer at Zoë’s"
    with TestClient(app) as client:
        response = _upload(client, "Resume.TXT", text.encode(encoding))
    assert response.status_code == 200
    assert response.json()["text"] == text


def test_docx_keeps_reading_order_header_and_nested_tables() -> None:
    document = docx.Document()
    document.sections[0].header.paragraphs[0].text = "asha@example.com"
    document.add_paragraph("Asha Rao")
    table = document.add_table(rows=2, cols=2)
    merged = table.cell(0, 0).merge(table.cell(0, 1))
    merged.text = "Experience"
    table.cell(1, 0).text = "2024"
    inner = table.cell(1, 1).add_table(rows=1, cols=1)
    inner.cell(0, 0).text = "Backend Engineer, Example Co"
    document.add_paragraph("Education")
    buffer = io.BytesIO()
    document.save(buffer)

    with TestClient(app) as client:
        response = _upload(client, "resume.docx", buffer.getvalue())

    assert response.json()["text"].splitlines() == [
        "asha@example.com",
        "Asha Rao",
        "Experience",
        "2024 | Backend Engineer, Example Co",
        "Education",
    ]


def test_password_protected_pdf_says_what_to_do() -> None:
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    writer.encrypt("secret", algorithm="RC4-128")
    buffer = io.BytesIO()
    writer.write(buffer)

    with TestClient(app) as client:
        response = _upload(client, "resume.pdf", buffer.getvalue())

    assert response.status_code == 400
    assert "without a password" in response.json()["detail"]


def test_latex_bullet_that_opens_with_a_bracket_stays_text() -> None:
    draft = ResumeDraft(
        name="Asha",
        sections=[{"title": "Work", "entries": [{"title": "Role", "bullets": ["[Python] API"]}]}],
    )
    assert r"\item{} [Python] API" in render_sb2nov(draft)
