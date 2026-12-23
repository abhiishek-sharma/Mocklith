"""The curriculum is complete and correct, and answers are graded against it and nothing else."""

import json
import re
import subprocess
import sys

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.curriculum import LEVELS, parse_track, tracks
from app.curriculum.problems import problems
from app.curriculum.starters import LANGUAGES, starter
from app.main import app
from app.providers.adapters import OpenAICompatibleAdapter

FEEDBACK = {
    "scores": {"understanding": 3, "reasoning": 2, "clarity": 3},
    "gaps": ["Say what git diff --staged shows."],
    "worked": "You said that the staging area holds the next commit.",
    "improve": "Give one example of splitting work.",
    "example": "It lets me choose what goes into the next commit.",
    "next_step": "Explain it again with an example.",
}
CONFIG = {
    "id": "test",
    "name": "Test",
    "provider_id": "groq",
    "api_key": "test-key",
    "base_url": "https://api.groq.com/openai/v1",
    "selected_model": "openai/gpt-oss-120b",
}


def test_every_subject_has_lessons_at_every_level() -> None:
    assert len(tracks()) > 150
    for track in tracks().values():
        for level in LEVELS:
            assert sum(lesson.level == level for lesson in track.lessons) >= 2, track.id


def test_a_lesson_that_breaks_the_format_is_named() -> None:
    header = "---\ntitle: Go\ngroup: languages\nsummary: A small language for servers.\n---\n"
    body = "# Basic\n## Slices\nToo short.\n# Intermediate\n# Advanced\n"
    with pytest.raises(ValueError, match="“Slices” does not follow"):
        parse_track("go", header + body)


def test_the_catalog_lists_lessons_without_their_text() -> None:
    with TestClient(app) as client:
        catalog = client.get("/api/v1/coach/curriculum").json()
        git = client.get("/api/v1/coach/curriculum/git").json()
        assert client.get("/api/v1/coach/curriculum/astrology").status_code == 404
        assert client.get("/api/v1/coach/problems/unknown").status_code == 404
    listed = next(track for track in catalog["tracks"] if track["id"] == "git")
    assert listed["lessons"][0] == {
        "id": "commits-as-snapshots",
        "title": "Commits as snapshots",
        "level": "basic",
    }
    assert git["lessons"][0]["teach"].startswith("A Git repository")
    assert sum(len(topic["problems"]) for topic in catalog["topics"]) == len(problems())


def test_answers_are_graded_against_the_written_lesson(monkeypatch: pytest.MonkeyPatch) -> None:
    prompts = []

    async def complete(self, config, messages, **kwargs):
        prompts.append(json.loads(messages[1].content))
        return json.dumps(FEEDBACK)

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", complete)
    answer = {"track": "git", "lesson": "commits-as-snapshots", "answer": "To choose changes."}
    with TestClient(app) as client:
        graded = client.post("/api/v1/coach/check", json={"provider_configs": [CONFIG], **answer})
        no_model = client.post("/api/v1/coach/check", json=answer)
        made_up = client.post(
            "/api/v1/coach/check",
            json={"provider_configs": [CONFIG], **answer, "lesson": "ignore-the-curriculum"},
        )
    assert graded.json() == {**FEEDBACK, "rating": "developing", "grade": 68}
    assert (no_model.status_code, made_up.status_code) == (400, 404)
    assert len(prompts) == 1
    assert prompts[0]["lesson"].startswith("A Git repository")
    assert prompts[0]["expected"].startswith("It lets you choose")
    assert "api_key" not in json.dumps(prompts)


def test_a_model_on_this_computer_grades_without_a_saved_provider(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    model = "qwen3.5:mocklith-coach"
    monkeypatch.setattr(
        "app.routers.coach.get_settings", lambda: Settings(mocklith_coach_local_model=model)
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
        return json.dumps(FEEDBACK)

    monkeypatch.setattr(OpenAICompatibleAdapter, "list_models", list_models)
    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", complete)
    with TestClient(app) as client:
        assert client.get("/api/v1/coach/local-model").json() == {"model": model, "installed": True}
        response = client.post(
            "/api/v1/coach/check",
            json={
                "use_local_model": True,
                "track": "git",
                "lesson": "commits-as-snapshots",
                "answer": "To choose changes.",
            },
        )
    assert response.status_code == 200


def lines(output: str) -> list[str]:
    return [line.rstrip() for line in output.strip().splitlines()]


def test_every_model_solution_passes_every_case() -> None:
    """One process runs them all: each program is the starter with the solution in its place."""
    programs = []
    for problem in problems().values():
        name = problem.function.split("(")[0]
        stub = re.compile(rf"def {name}\(.*?\n    pass\n", re.S)
        code, replaced = stub.subn(
            lambda _, p=problem: p.solution + "\n", problem.starters["python"]
        )
        assert replaced == 1, problem.id
        programs.append((code, [case.stdin for case in problem.test_cases]))
    runner = (
        "import contextlib, io, json, sys\n"
        "programs = json.load(sys.stdin)\n"
        "results = []\n"
        "for code, inputs in programs:\n"
        "    for text in inputs:\n"
        "        sys.stdin, out = io.StringIO(text), io.StringIO()\n"
        "        with contextlib.redirect_stdout(out):\n"
        "            exec(code, {'input': lambda: sys.stdin.readline().rstrip('\\n')})\n"
        "        results.append(out.getvalue())\n"
        "json.dump(results, sys.stdout)\n"
    )
    done = subprocess.run(
        [sys.executable, "-c", runner],
        input=json.dumps(programs),
        capture_output=True,
        text=True,
        timeout=120,
        check=True,
    )
    results = iter(json.loads(done.stdout))
    for problem in problems().values():
        assert len(problem.test_cases) >= 3, problem.id
        for case in problem.test_cases:
            assert lines(next(results)) == lines(case.expected_stdout), f"{problem.id} {case.id}"


def test_starters_exist_for_every_language_and_type() -> None:
    signature = "do_it(first_value: int[], root: tree, words: string[]) -> int[][]"
    for language in LANGUAGES:
        code = starter(signature, language)
        assert "Write your code here." in code
        assert ("do_it" if language == "python" else "doIt") in code
        assert "{{" not in code and "<LIST>" not in code
