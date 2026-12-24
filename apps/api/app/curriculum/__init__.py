"""The curriculum: a folder per course, with a Markdown file per chapter."""

import re
from functools import cache
from pathlib import Path
from typing import Literal

from pydantic import BaseModel, Field

TRACKS = Path(__file__).parent / "tracks"
Level = Literal["basic", "intermediate", "advanced"]
LEVELS: tuple[Level, ...] = ("basic", "intermediate", "advanced")
Group = Literal["languages", "tools", "frameworks", "data", "devops", "foundations", "interview"]
WORDS_A_MINUTE = 160

HEADER = re.compile(r"\A---\n(?P<fields>.*?)\n---\n(?P<body>.*)\Z", re.S)
FENCE = re.compile(r"```([\w+#-]+)\n(.*?)\n?```", re.S)
ITEM = re.compile(r"(?:- |\d+\. )")
SECTIONS = ("Exercise", "Solution", "Key points", "Questions")


class Block(BaseModel):
    """One piece of a lesson, ready to draw."""

    kind: Literal["text", "heading", "list", "steps", "table", "note", "code"]
    text: str = ""
    items: list[str] = []
    rows: list[list[str]] = []
    language: str = ""
    output: str = ""


class Exercise(BaseModel):
    task: list[Block] = Field(min_length=1)
    solution: list[Block] = Field(min_length=1)


class Question(BaseModel):
    question: str = Field(min_length=15, max_length=400)
    answer: str = Field(min_length=20, max_length=1200)


class LessonSummary(BaseModel):
    id: str
    title: str = Field(min_length=3, max_length=80)
    level: Level


class LessonLine(LessonSummary):
    minutes: int


class Lesson(LessonLine):
    chapter: str
    blocks: list[Block] = Field(min_length=1)
    exercises: list[Exercise]
    points: list[str] = Field(min_length=1, max_length=8)
    questions: list[Question] = Field(min_length=1, max_length=8)


class Chapter(BaseModel):
    title: str = Field(min_length=3, max_length=70)
    level: Level
    lessons: list[LessonLine] = Field(min_length=1)


class TrackSummary(BaseModel):
    id: str
    title: str
    group: Group
    summary: str = Field(min_length=20, max_length=140)
    aliases: list[str]
    minutes: int
    lessons: list[LessonSummary]


class TrackOutline(BaseModel):
    id: str
    title: str
    group: Group
    summary: str
    minutes: int
    chapters: list[Chapter]


class Track(BaseModel):
    summary: TrackSummary
    outline: TrackOutline
    lessons: dict[str, Lesson]


def slug(text: str) -> str:
    text = text.lower().replace("c++", "cpp").replace("c#", "csharp").replace("&", " and ")
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def read_blocks(text: str) -> list[Block]:
    """Read the small part of Markdown that lessons use."""
    blocks: list[Block] = []
    # Code is taken out first, so that nothing inside it reads as a list or a heading.
    parts = FENCE.split(text.strip())
    if "```" in "".join(parts[::3]):
        raise ValueError("a code block has no language or is not closed.")
    for index, prose in enumerate(parts[::3]):
        wants_output = False
        for piece in re.split(r"\n\s*\n", prose.strip()):
            piece = piece.strip()
            if not piece:
                continue
            lines = piece.splitlines()
            if piece == "Output:":
                wants_output = True
            elif piece.startswith("#"):
                if len(lines) > 1 or not piece.startswith("### "):
                    raise ValueError(f"“{lines[0]}” needs ### and an empty line after it.")
                blocks.append(Block(kind="heading", text=piece[4:]))
            elif piece.startswith("|"):
                rows = [
                    [cell.strip().replace("\0", "|") for cell in line.strip("| ").split("|")]
                    for line in piece.replace("\\|", "\0").splitlines()
                ]
                if len({len(row) for row in rows}) != 1 or not re.fullmatch(
                    r"[-:| ]+", lines[1] if len(lines) > 2 else ""
                ):
                    raise ValueError(f"the table “{lines[0]}” has uneven rows or no ruled line.")
                blocks.append(Block(kind="table", rows=[rows[0], *rows[2:]]))
            elif piece.startswith("> "):
                note = " ".join(line.removeprefix(">").strip() for line in lines)
                blocks.append(Block(kind="note", text=note))
            elif ITEM.match(piece):
                items: list[str] = []
                for line in lines:
                    if ITEM.match(line):
                        items.append(ITEM.sub("", line, count=1))
                    else:
                        items[-1] += " " + line.strip()
                kind = "list" if piece.startswith("- ") else "steps"
                blocks.append(Block(kind=kind, items=items))
            else:
                if any(ITEM.match(line) for line in lines[1:]):
                    raise ValueError(f"the list after “{lines[0]}” needs an empty line before it.")
                blocks.append(Block(kind="text", text=" ".join(line.strip() for line in lines)))
        if index * 3 + 1 >= len(parts):
            break
        language, code = parts[index * 3 + 1], parts[index * 3 + 2]
        if wants_output:
            if not blocks or blocks[-1].kind != "code" or language != "text":
                raise ValueError("an Output needs a program right before it and a text block.")
            blocks[-1].output = code
        else:
            blocks.append(Block(kind="code", language=language, text=code))
    return blocks


def count_words(blocks: list[Block]) -> int:
    return sum(
        len(" ".join([block.text, *block.items, *(" ".join(row) for row in block.rows)]).split())
        for block in blocks
    )


def _read_lesson(title: str, content: str, level: Level, chapter: str) -> Lesson:
    names = "|".join(SECTIONS)
    body, *rest = re.split(rf"^### ({names})\n", _hide_code(content), flags=re.M)
    exercises, points, questions = [], [], []
    task: list[Block] = []
    for name, part in zip(rest[::2], rest[1::2], strict=True):
        part = _show_code(part).strip()
        if name == "Exercise":
            task = read_blocks(part)
        elif name == "Solution":
            exercises.append(Exercise(task=task, solution=read_blocks(part)))
            task = []
        elif name == "Key points":
            points = [item for block in read_blocks(part) for item in block.items]
        else:
            pairs = re.findall(r"^Question: (.+)\nAnswer: (.+)$", part, flags=re.M)
            if len(pairs) * 2 != len([line for line in part.splitlines() if line.strip()]):
                raise ValueError("every Question and its Answer take one line each.")
            questions = [Question(question=asked, answer=answer) for asked, answer in pairs]
    if task:
        raise ValueError("an Exercise has no Solution.")
    blocks = read_blocks(_show_code(body))
    words = count_words(blocks) + sum(count_words(item.task) for item in exercises)
    code = sum(block.text.count("\n") + 1 for block in blocks if block.kind == "code")
    return Lesson(
        id=slug(title),
        title=title.strip(),
        level=level,
        chapter=chapter,
        minutes=max(2, round(words / WORDS_A_MINUTE + code / 20 + 3 * len(exercises))),
        blocks=blocks,
        exercises=exercises,
        points=points,
        questions=questions,
    )


def _header(name: str, text: str) -> tuple[dict[str, str], str]:
    match = HEADER.match(text)
    if not match:
        raise ValueError(f"{name}: the header is missing.")
    return dict(line.split(": ", 1) for line in match["fields"].splitlines()), match["body"]


def parse_track(track_id: str, course: str, files: dict[str, str]) -> Track:
    """Read one course: course.md names it, and the other files are its chapters in order."""
    fields, _ = _header(f"{track_id}/course.md", course)
    chapters: list[Chapter] = []
    lessons: dict[str, Lesson] = {}
    for name, text in files.items():
        place = f"{track_id}/{name}"
        head, body = _header(place, text)
        parts = re.split(r"^## (.+)\n", _hide_code(body), flags=re.M)
        found = []
        for title, content in zip(parts[1::2], parts[2::2], strict=True):
            try:
                lesson = _read_lesson(title, content, head["level"], head["title"])
            except ValueError as exc:
                raise ValueError(f"{place}: the lesson “{title}” is not right: {exc}") from exc
            if lesson.id in lessons:
                raise ValueError(f"{place}: “{title}” is the title of two lessons.")
            lessons[lesson.id] = lesson
            found.append(lesson)
        chapters.append(Chapter(title=head["title"], level=head["level"], lessons=found))
    order = [LEVELS.index(chapter.level) for chapter in chapters]
    if order != sorted(order) or set(order) != {0, 1, 2}:
        raise ValueError(
            f"{track_id}: chapters go from basic to advanced, with some at each level."
        )
    aliases = [alias.strip() for alias in fields.get("aliases", "").split(",") if alias.strip()]
    about = {
        "id": track_id,
        "title": fields["title"],
        "group": fields["group"],
        "summary": fields["summary"],
        "minutes": sum(lesson.minutes for lesson in lessons.values()),
    }
    return Track(
        summary=TrackSummary(
            **about, aliases=[fields["title"], *aliases], lessons=list(lessons.values())
        ),
        outline=TrackOutline(**about, chapters=chapters),
        lessons=lessons,
    )


def _hide_code(text: str) -> str:
    """Keep a # comment inside a code block from reading as a heading."""
    return re.sub(
        r"^```.*?^```$",
        lambda match: re.sub(r"^#", "\0#", match[0], flags=re.M),
        text,
        flags=re.M | re.S,
    )


def _show_code(text: str) -> str:
    return text.replace("\0", "")


def read_track(folder: Path) -> Track:
    files = {
        path.name: path.read_text(encoding="utf-8")
        for path in sorted(folder.glob("*.md"))
        if path.name != "course.md"
    }
    return parse_track(folder.name, (folder / "course.md").read_text(encoding="utf-8"), files)


@cache
def tracks() -> dict[str, Track]:
    return {path.name: read_track(path) for path in sorted(TRACKS.iterdir()) if path.is_dir()}


def find_lesson(track_id: str, lesson_id: str) -> tuple[Track, Lesson] | None:
    track = tracks().get(track_id)
    lesson = track.lessons.get(lesson_id) if track else None
    return (track, lesson) if track and lesson else None
