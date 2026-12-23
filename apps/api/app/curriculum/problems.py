"""Interview problems to solve in the code editor: one Markdown file per topic."""

import json
import re
from functools import cache
from pathlib import Path

from pydantic import BaseModel, Field

from app.curriculum import Level, slug
from app.curriculum.starters import LANGUAGES, Signature, encode, starter

TOPICS = Path(__file__).parent / "problems"
VISIBLE_CASES = 2
PROBLEM = re.compile(
    r"\ALevel: (?P<level>\w+)\nFunction: (?P<function>[^\n]+)\n\n"
    r"(?P<statement>.+?)\n\n"
    r"Cases:\n(?P<cases>.+?)\n\n"
    r"(?P<hints>(?:Hint: [^\n]+\n)+)"
    r"Approach: (?P<approach>[^\n]+)\n\n"
    r"```python\n(?P<solution>.+?)\n```\Z",
    re.S,
)


class ProblemSummary(BaseModel):
    id: str
    title: str = Field(max_length=60)
    level: Level


class TestCase(BaseModel):
    id: str
    name: str
    stdin: str
    expected_stdout: str
    hidden: bool


class Example(BaseModel):
    input: str
    output: str


class Problem(ProblemSummary):
    topic: str
    function: str
    statement: str = Field(min_length=40, max_length=900)
    examples: list[Example]
    test_cases: list[TestCase]
    hints: list[str]
    approach: str
    solution: str
    starters: dict[str, str]


class Topic(BaseModel):
    id: str
    title: str
    summary: str
    problems: list[Problem]


def _read_case(signature: Signature, line: str, number: int) -> tuple[Example, TestCase]:
    given, expected = line.rsplit(" => ", 1)
    values = json.loads(f"[{given}]")
    answer = json.loads(expected)
    if len(values) != len(signature.params):
        raise ValueError(f"The case “{line}” has the wrong number of values.")
    pairs = list(zip(signature.params, values, strict=True))
    hidden = number > VISIBLE_CASES
    return (
        Example(
            input=", ".join(f"{name} = {json.dumps(value)}" for (name, _), value in pairs),
            output=expected,
        ),
        TestCase(
            id=str(number),
            name=f"Hidden case {number}" if hidden else f"Example {number}",
            stdin="\n".join(encode(kind, value) for (_, kind), value in pairs) + "\n",
            expected_stdout=encode(signature.returns, answer),
            hidden=hidden,
        ),
    )


def parse_topic(topic_id: str, text: str) -> Topic:
    _, header, body = text.split("---\n", 2)
    fields = dict(line.split(": ", 1) for line in header.splitlines())
    problems = []
    parts = re.split(r"^## (.+)\n", body, flags=re.M)
    for title, content in zip(parts[1::2], parts[2::2], strict=True):
        match = PROBLEM.match(content.strip())
        if not match:
            raise ValueError(f"{topic_id}: the problem “{title}” does not follow the format.")
        signature = Signature(match["function"])
        cases = [
            _read_case(signature, line, number)
            for number, line in enumerate(match["cases"].splitlines(), 1)
        ]
        problems.append(
            Problem(
                id=slug(title),
                title=title,
                level=match["level"],
                topic=topic_id,
                function=match["function"],
                statement=match["statement"],
                examples=[example for example, _ in cases[:VISIBLE_CASES]],
                test_cases=[case for _, case in cases],
                hints=[line.removeprefix("Hint: ") for line in match["hints"].splitlines()],
                approach=match["approach"],
                solution=match["solution"],
                starters={name: starter(match["function"], name) for name in LANGUAGES},
            )
        )
    return Topic(id=topic_id, title=fields["title"], summary=fields["summary"], problems=problems)


@cache
def topics() -> list[Topic]:
    return [
        parse_topic(path.stem.split("-", 1)[1], path.read_text(encoding="utf-8"))
        for path in sorted(TOPICS.glob("*.md"))
    ]


@cache
def problems() -> dict[str, Problem]:
    return {problem.id: problem for topic in topics() for problem in topic.problems}
