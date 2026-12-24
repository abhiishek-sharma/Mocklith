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


COURSE = "---\ntitle: Go\ngroup: languages\nsummary: A small language for servers.\n---\n"
LESSON = """## Slices
A slice is a view of an array.

- It has a length.
- It has a capacity.

| Part | Meaning |
|---|---|
| len | items `a \\| b` |

> Appending can copy the array.

```go
# not a heading
fmt.Println(1)
```

Output:
```text
1
```

### Exercise

Print two.

### Solution

```go
fmt.Println(2)
```

### Key points

- A slice shares its array.

### Questions

Question: What does a slice hold?
Answer: A pointer to an array, a length and a capacity.
"""


def chapter(level: str, body: str) -> str:
    return f"---\ntitle: A chapter\nlevel: {level}\n---\n\n{body}"


def course(body: str) -> dict[str, str]:
    return {
        "01-a.md": chapter("basic", body),
        "02-b.md": chapter("intermediate", LESSON.replace("## Slices", "## Maps")),
        "03-c.md": chapter("advanced", LESSON.replace("## Slices", "## Channels")),
    }


def test_every_subject_has_lessons_at_every_level() -> None:
    assert len(tracks()) > 150
    for track in tracks().values():
        levels = [lesson.level for lesson in track.lessons.values()]
        assert all(levels.count(level) >= 2 for level in LEVELS), track.summary.id


def test_a_lesson_is_read_into_blocks() -> None:
    lesson = parse_track("go", COURSE, course(LESSON)).lessons["slices"]
    assert [block.kind for block in lesson.blocks] == ["text", "list", "table", "note", "code"]
    assert lesson.blocks[2].rows == [["Part", "Meaning"], ["len", "items `a | b`"]]
    assert lesson.blocks[4].text.startswith("# not a heading")
    assert lesson.blocks[4].output == "1"
    assert lesson.exercises[0].solution[0].text == "fmt.Println(2)"
    assert lesson.points == ["A slice shares its array."]
    assert lesson.questions[0].question == "What does a slice hold?"


@pytest.mark.parametrize(
    ("change", "message"),
    [
        (("- It has a length", "Parts:\n- It has a length"), "empty line before it"),
        (("```go\n#", "```\n#"), "no language"),
        (("|---|---|\n", ""), "ruled line"),
        (("\nAnswer: A", "\n\nAnswer: A"), "one line each"),
        (("### Solution\n\n```go\nfmt.Println(2)\n```\n\n", ""), "no Solution"),
    ],
)
def test_a_lesson_that_breaks_the_format_is_named(change: tuple[str, str], message: str) -> None:
    with pytest.raises(ValueError, match=f"“Slices” is not right: .*{message}"):
        parse_track("go", COURSE, course(LESSON.replace(*change)))


def test_the_catalog_lists_lessons_without_their_text() -> None:
    with TestClient(app) as client:
        catalog = client.get("/api/v1/coach/curriculum").json()
        git = client.get("/api/v1/coach/curriculum/git").json()
        first = git["chapters"][0]["lessons"][0]
        lesson = client.get(f"/api/v1/coach/curriculum/git/{first['id']}").json()
        sheet = client.get("/api/v1/coach/revision/git").json()
        for path in ("curriculum/astrology", "curriculum/git/x", "revision/x", "problems/unknown"):
            assert client.get(f"/api/v1/coach/{path}").status_code == 404
    listed = next(track for track in catalog["tracks"] if track["id"] == "git")
    assert listed["lessons"][0] == {key: first[key] for key in ("id", "title", "level")}
    assert first.keys() == {"id", "title", "level", "minutes"}
    assert lesson["blocks"] and lesson["questions"] and lesson["previous"] is None
    assert lesson["next"]["id"] == listed["lessons"][1]["id"]
    assert (lesson["position"], lesson["total"]) == (1, len(listed["lessons"]))
    assert sheet["chapters"][0]["lessons"][0]["points"] == lesson["points"]
    assert sum(len(topic["problems"]) for topic in catalog["topics"]) == len(problems())


def test_search_reads_the_lessons() -> None:
    with TestClient(app) as client:
        hits = client.get("/api/v1/coach/search", params={"q": "staging area"}).json()
        nothing = client.get("/api/v1/coach/search", params={"q": "zzqx"}).json()
    assert any(hit["track"] == "git" for hit in hits)
    assert len(hits) <= 20 and nothing == []


def test_answers_are_graded_against_the_written_lesson(monkeypatch: pytest.MonkeyPatch) -> None:
    prompts = []

    async def complete(self, config, messages, **kwargs):
        prompts.append(json.loads(messages[1].content))
        return json.dumps(FEEDBACK)

    monkeypatch.setattr(OpenAICompatibleAdapter, "complete", complete)
    track = tracks()["git"]
    lesson = next(iter(track.lessons.values()))
    answer = {"track": "git", "lesson": lesson.id, "answer": "To choose changes."}
    with TestClient(app) as client:
        graded = client.post("/api/v1/coach/check", json={"provider_configs": [CONFIG], **answer})
        no_model = client.post("/api/v1/coach/check", json=answer)
        made_up = client.post(
            "/api/v1/coach/check",
            json={"provider_configs": [CONFIG], **answer, "lesson": "ignore-the-curriculum"},
        )
        no_question = client.post(
            "/api/v1/coach/check", json={"provider_configs": [CONFIG], **answer, "question": 20}
        )
    assert graded.json() == {**FEEDBACK, "rating": "developing", "grade": 68}
    assert (no_model.status_code, made_up.status_code, no_question.status_code) == (400, 404, 404)
    assert len(prompts) == 1
    assert prompts[0]["lesson"].startswith(lesson.blocks[0].text[:40])
    assert prompts[0]["expected"] == lesson.questions[0].answer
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
                "lesson": next(iter(tracks()["git"].lessons)),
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
