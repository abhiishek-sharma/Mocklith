"""The coach's curriculum: one Markdown file per track, read once at start."""

import re
from functools import cache
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

TRACKS = Path(__file__).parent / "tracks"
Level = Literal["basic", "intermediate", "advanced"]
LEVELS: tuple[Level, ...] = ("basic", "intermediate", "advanced")
Group = Literal["languages", "tools", "frameworks", "data", "devops", "foundations", "interview"]

HEADER = re.compile(r"\A---\n(?P<fields>.*?)\n---\n(?P<body>.*)\Z", re.S)
LESSON = re.compile(
    r"\A(?P<teach>.+?)\n\n"
    r"(?:```(?P<language>[\w+#-]+)\n(?P<code>.*?)\n```\n\n"
    r"(?:Output:\n```text\n(?P<output>.*?)\n```\n\n)?)?"
    r"Question: (?P<question>[^\n]+)\nAnswer: (?P<answer>[^\n]+)\Z",
    re.S,
)


class LessonSummary(BaseModel):
    id: str
    title: str = Field(min_length=3, max_length=70)
    level: Level


class Lesson(LessonSummary):
    teach: str = Field(min_length=120, max_length=1200)
    language: str = ""
    code: str = Field(default="", max_length=1200)
    output: str = Field(default="", max_length=500)
    question: str = Field(min_length=15, max_length=300)
    answer: str = Field(min_length=20, max_length=600)


class TrackSummary(BaseModel):
    id: str
    title: str
    group: Group
    summary: str = Field(min_length=20, max_length=140)
    aliases: list[str]
    lessons: list[LessonSummary]


class Track(TrackSummary):
    lessons: list[Lesson]


def slug(text: str) -> str:
    text = text.lower().replace("c++", "cpp").replace("c#", "csharp").replace("&", " and ")
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def parse_track(track_id: str, text: str) -> Track:
    header = HEADER.match(text)
    if not header:
        raise ValueError(f"{track_id}: the header is missing.")
    fields = dict(line.split(": ", 1) for line in header["fields"].splitlines())
    lessons = []
    levels = re.split(r"^# (Basic|Intermediate|Advanced)\n", _hide_code(header["body"]), flags=re.M)
    if tuple(name.lower() for name in levels[1::2]) != LEVELS:
        raise ValueError(
            f"{track_id}: use the headings Basic, Intermediate and Advanced once each."
        )
    for level, body in zip(LEVELS, levels[2::2], strict=True):
        parts = re.split(r"^## (.+)\n", body, flags=re.M)
        for title, content in zip(parts[1::2], parts[2::2], strict=True):
            match = LESSON.match(_show_code(content).strip())
            if not match:
                raise ValueError(f"{track_id}: the lesson “{title}” does not follow the format.")
            found = {name: value for name, value in match.groupdict().items() if value}
            lessons.append(Lesson(id=slug(title), title=title.strip(), level=level, **found))
    if len({lesson.id for lesson in lessons}) != len(lessons):
        raise ValueError(f"{track_id}: two lessons have the same title.")
    aliases = [alias.strip() for alias in fields.get("aliases", "").split(",") if alias.strip()]
    return Track(
        id=track_id,
        title=fields["title"],
        group=fields["group"],
        summary=fields["summary"],
        aliases=[fields["title"], *aliases],
        lessons=lessons,
    )


def _hide_code(text: str) -> str:
    """Keep a # comment inside a code block from reading as a heading."""
    return re.sub(r"^```.*?^```$", lambda m: m[0].replace("\n#", "\n\0#"), text, flags=re.M | re.S)


def _show_code(text: str) -> str:
    return text.replace("\0", "")


@cache
def tracks() -> dict[str, Track]:
    return {
        path.stem: parse_track(path.stem, path.read_text(encoding="utf-8"))
        for path in sorted(TRACKS.glob("*.md"))
    }


def find_lesson(track_id: str, lesson_id: str) -> tuple[Track, Lesson] | None:
    track = tracks().get(track_id)
    lesson = next((item for item in track.lessons if item.id == lesson_id), None) if track else None
    return (track, lesson) if track and lesson else None
