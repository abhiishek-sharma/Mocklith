"""Replies that are right in substance must not stop an interview over their form."""

from typing import Literal

import pytest
from pydantic import BaseModel, Field, ValidationError

from app.analysis.resume_review import ResumeEdit
from app.analysis.schemas import JDAnalysis
from app.interview.schemas import AnswerAssessmentOutput, CodingTask, GeneratedQuestionOutput
from app.providers.lenient import fit, read_json


class Item(BaseModel):
    text: str
    level: Literal["must_have", "nice_to_have"] = "must_have"


class Sample(BaseModel):
    title: str = Field(max_length=20)
    score: int = Field(ge=0, le=100)
    difficulty: Literal["foundational", "intermediate", "staff"] = "intermediate"
    delta: Literal[-1, 0, 1] = 0
    done: bool = False
    tags: list[str] = Field(default_factory=list, max_length=3)
    items: list[Item] = Field(default_factory=list)


@pytest.mark.parametrize(
    "reply",
    [
        'Here you go:\n```json\n{"a": 1}\n```\nTell me if {anything} is off!',
        '<think>{"a": 2}?</think>{"a": 1}',
        '{"a": 1,}',
        '[{"a": 1}]',
        '{oops} {"a": 1}',
    ],
)
def test_json_is_found_in_any_reply(reply: str) -> None:
    assert read_json(reply) == {"a": 1}


def test_a_stray_comma_does_not_hide_the_outer_object() -> None:
    assert read_json('{"a": 1, "b": {"c": 2},}') == {"a": 1, "b": {"c": 2}}


def test_raw_line_breaks_in_a_string_are_kept() -> None:
    assert read_json('{"a": "one\ntwo"}') == {"a": "one\ntwo"}


def test_a_reply_without_json_is_refused() -> None:
    with pytest.raises(ValueError, match="no valid JSON"):
        read_json("I cannot do that.")


@pytest.mark.parametrize(
    ("given", "field", "expected"),
    [
        ({"score": "85/100"}, "score", 85),
        ({"score": 84.6}, "score", 85),
        ({"score": 160}, "score", 100),
        ({"difficulty": "Intermediate"}, "difficulty", "intermediate"),
        ({"difficulty": "expert"}, "difficulty", "staff"),
        ({"difficulty": "purple"}, "difficulty", "intermediate"),
        ({"difficulty": None}, "difficulty", "intermediate"),
        ({"delta": "+1"}, "delta", 1),
        ({"delta": 3}, "delta", 1),
        ({"done": "True"}, "done", True),
        ({"tags": "one"}, "tags", ["one"]),
        ({"tags": "- one\n- two"}, "tags", ["one", "two"]),
        ({"tags": ["a", None, "b", "c", "d"]}, "tags", ["a", "b", "c"]),
        ({"tags": [{"name": "API design", "level": 3}]}, "tags", ["API design"]),
        ({"items": ["Python"]}, "items", [Item(text="Python")]),
        ({"items": [{"text": "Go", "level": "Nice to have"}]}, "items",
         [Item(text="Go", level="nice_to_have")]),
        ({"title": 42}, "title", "42"),
        ({"title": "a very long title indeed"}, "title", "a very long title i…"),
    ],
)  # fmt: skip
def test_form_is_corrected(given: dict, field: str, expected: object) -> None:
    result = fit(Sample, {"title": "Engineer", "score": 50, **given})
    assert getattr(result, field) == expected


def test_a_wrapped_reply_is_unwrapped() -> None:
    assert fit(Sample, {"result": {"title": "Engineer", "score": 5}}).score == 5


def test_missing_texts_are_asked_for_once_and_then_left_empty() -> None:
    reply = {"job_title": "Engineer", "seniority": "Senior", "role_type": "Backend"}
    with pytest.raises(ValidationError):
        fit(JDAnalysis, reply)
    assert fit(JDAnalysis, reply, fill_missing=True).raw_summary == ""


def test_substance_is_never_made_up() -> None:
    with pytest.raises(ValidationError):
        fit(GeneratedQuestionOutput, {"question": "", "competency": "APIs"}, fill_missing=True)
    with pytest.raises(ValidationError):
        fit(AnswerAssessmentOutput, {"evidence_summary": "Good", "evidence_strength": "strong"},
            fill_missing=True)  # fmt: skip
    # The start of a reply that was cut off.
    with pytest.raises(ValidationError):
        fit(CodingTask, {"title": "Sum"}, fill_missing=True)


def test_half_an_emoji_in_a_reply_is_dropped() -> None:
    assert read_json('{"a": "Great \\ud83d", "b": "\\ud83d\\ude80"}') == {"a": "Great ", "b": "🚀"}


@pytest.mark.parametrize("end", ["", "\n```", " Good luck!"])
def test_brackets_forgotten_at_the_end_are_closed(end: str) -> None:
    reply = '{"question": "Print }", "task": {"id": "t", "cases": [{"stdin": "[1"}]' + end
    assert read_json(reply) == {
        "question": "Print }",
        "task": {"id": "t", "cases": [{"stdin": "[1"}]},
    }


@pytest.mark.parametrize(
    ("given", "expected"),
    [("Skills", "Technical Skills"), ("Work Experience", "Experience"), ("Summary", "Other")],
)
def test_a_near_miss_finds_the_closest_choice(given: str, expected: str) -> None:
    edit = {"section": given, "change": "Name the tools.", "reason": "It is vague."}
    assert fit(ResumeEdit, edit).section == expected
