"""A rewritten resume is compared with the original, whatever model wrote it."""

import json

import pytest

from app.analysis import resume_review
from app.analysis.draft_check import Original, check_draft, check_line, find_excerpt
from app.analysis.resume_review import (
    ResumeDraft,
    ResumeReviewOutput,
    ResumeReviewRequest,
    review_resume,
    source_draft,
)

RESUME = """MEERA IYENGAR
Nagpur, India | meera@example.com

EXPERIENCE

Backend Engineer | Tidal Books | Mar 2021 - Present
• Cut report time from 40 minutes to 6 by adding an index in Postgres
• Helped move 3 services to k8s

Support Engineer | Lanternfish Ltd | Jun 2018 - Feb 2021
• Answered 25 tickets a day and wrote guides for new colleagues

EDUCATION
B.Sc. Computer Science, Orange City College, 2018
ISTQB Foundation Level, 2019

SKILLS
Python, Postgres, k8s, Git
"""


def draft() -> dict:
    return {
        "name": "Meera Iyengar",
        "contact": ["Nagpur, India", "meera@example.com"],
        "sections": [
            {
                "title": "Experience",
                "entries": [
                    {
                        "title": "Backend Engineer",
                        "subtitle": "Tidal Books",
                        "dates": "03/2021 to Present",
                        "bullets": [
                            "Added a PostgreSQL index that cut report time from 40 minutes to 6",
                            "Supported the move of 3 services to Kubernetes",
                        ],
                    },
                    {
                        "title": "Support Engineer, Lanternfish Ltd",
                        "dates": "June 2018 – February 2021",
                        "bullets": ["Resolved 25 tickets a day and wrote guides for colleagues"],
                    },
                ],
            },
            {
                "title": "Education",
                "entries": [
                    {"title": "B.Sc. Computer Science, Orange City College", "dates": "2018"},
                    {"title": "ISTQB Foundation Level", "dates": "2019"},
                ],
            },
            {
                "title": "Skills",
                "entries": [{"title": "Tools", "bullets": ["Python, PostgreSQL, Git"]}],
            },
        ],
    }


def messages(data: dict) -> str:
    findings = check_draft(ResumeDraft(**data), Original(RESUME))
    return "\n".join(item.message for item in findings)


def test_a_faithful_rewrite_raises_nothing() -> None:
    assert messages(draft()) == ""
    # The original wording, laid out without a model, is faithful too.
    assert check_draft(source_draft(RESUME), Original(RESUME)) == []


@pytest.mark.parametrize(
    ("old", "new", "expected"),
    [
        ("from 40 minutes", "from 90 minutes", "90 is not in your resume"),
        ("25 tickets", "40 tickets", "40 is in your resume, but about something else"),
        ("03/2021 to", "03/2018 to", "other dates for “Backend Engineer”"),
        ("Python, PostgreSQL", "Python, Terraform, PostgreSQL", "“Terraform” is not"),
        ("wrote guides", "wrote Zendesk guides", "“Zendesk” is not"),
        ("Tidal Books", "Amber Books", "does not show “Amber”"),
        ('"Backend Engineer"', '"Senior Backend Engineer"', "does not show “Senior”"),
        ("Supported the move", "Single-handedly led the move", "claims a bigger part"),
    ],
)
def test_each_kind_of_invention_is_named(old: str, new: str, expected: str) -> None:
    text = json.dumps(draft(), ensure_ascii=False)
    assert old in text
    assert expected in messages(json.loads(text.replace(old, new, 1)))


def test_lost_jobs_degrees_and_contact_details_are_named() -> None:
    data = draft()
    data["contact"].pop()
    data["sections"][0]["entries"].pop()
    data["sections"][1]["entries"].pop()
    found = messages(data)
    assert "leaves out “Support Engineer | Lanternfish Ltd" in found
    assert "leaves out “ISTQB Foundation Level, 2019”" in found
    assert "leaves out meera@example.com" in found


def test_quotes_are_matched_by_their_words_and_returned_as_written() -> None:
    resume = "• Won “Best Team” award – twice\nPython"
    assert find_excerpt('won "best team" award - twice', resume) == "Won “Best Team” award – twice"
    assert find_excerpt("Won a national award", resume) == ""
    assert find_excerpt("", resume) == ""


def test_a_merged_line_may_use_figures_from_both_lines() -> None:
    line = "Cut report time to 6 minutes with an index and moved 3 services to Kubernetes"
    assert check_line(line, Original(RESUME)) == []


PROVIDER = {
    "id": "p1",
    "name": "Test",
    "provider_id": "openai",
    "base_url": "https://api.openai.com/v1",
    "api_key": "sk-test",
    "selected_model": "gpt-4o-mini",
    "is_default": True,
    "enabled": True,
}


async def review(monkeypatch, replies: list[dict], provider_id: str = "openai"):
    asked = []

    async def generate(_configs, sent, *_args, **_kwargs):
        asked.append(sent)
        return ResumeReviewOutput(**replies[min(len(asked), len(replies)) - 1]), None

    monkeypatch.setattr(resume_review, "generate_structured_output", generate)
    result = await review_resume(
        ResumeReviewRequest(
            resume_text=RESUME, provider_configs=[{**PROVIDER, "provider_id": provider_id}]
        )
    )
    return result, asked


def reply(data: dict) -> dict:
    edit = {
        "section": "Experience",
        "change": "Moved 3 services to Kubernetes with the team",
        "reason": "Clearer.",
        "source_excerpt": "Helped move 3 services to k8s",
    }
    return {"edits": [edit], "draft": data}


async def test_a_draft_with_mistakes_is_corrected_once(monkeypatch) -> None:
    wrong = json.loads(json.dumps(draft()).replace("Tidal Books", "Amber Books"))
    result, asked = await review(monkeypatch, [reply(wrong), reply(draft())])
    assert len(asked) == 2
    assert "Amber" in asked[1][-1].content
    assert result["warnings"] == []
    assert result["draft"].sections[0].entries[0].subtitle == "Tidal Books"


async def test_a_correction_that_is_no_better_is_dropped_and_warned_about(monkeypatch) -> None:
    wrong = json.loads(json.dumps(draft()).replace("Tidal Books", "Amber Books"))
    worse = json.loads(json.dumps(wrong).replace("Lanternfish", "Copper"))
    result, asked = await review(monkeypatch, [reply(wrong), reply(worse)])
    assert len(asked) == 2
    assert "Lanternfish" in result["draft"].sections[0].entries[1].title
    assert any("Amber" in item.message for item in result["warnings"])


async def test_good_drafts_and_local_models_are_asked_once(monkeypatch) -> None:
    _, asked = await review(monkeypatch, [reply(draft())])
    assert len(asked) == 1
    wrong = json.loads(json.dumps(draft()).replace("Tidal Books", "Amber Books"))
    result, asked = await review(monkeypatch, [reply(wrong)], provider_id="ollama")
    assert len(asked) == 1
    assert result["warnings"]
