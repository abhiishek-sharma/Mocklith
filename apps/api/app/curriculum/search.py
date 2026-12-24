"""Find lessons by what they say, not only by their title."""

import re
from functools import cache

from pydantic import BaseModel

from app.curriculum import Block, Lesson, Level, tracks

SNIPPET = 160


class Hit(BaseModel):
    track: str
    track_title: str
    lesson: str
    title: str
    level: Level
    snippet: str


class _Entry(BaseModel):
    track: str
    lesson: Lesson
    names: str
    text: str
    lower: str


def _plain(blocks: list[Block]) -> str:
    return " ".join(
        " ".join([block.text, *block.items, *(" ".join(row) for row in block.rows)]).strip()
        for block in blocks
        if block.kind != "code"
    ).replace("`", "")


@cache
def _index() -> list[_Entry]:
    entries = []
    for track_id, track in tracks().items():
        names = " ".join([track.summary.title, *track.summary.aliases]).lower()
        for lesson in track.lessons.values():
            text = " ".join([_plain(lesson.blocks), *lesson.points]).replace("**", "")
            entries.append(
                _Entry(track=track_id, lesson=lesson, names=names, text=text, lower=text.lower())
            )
    return entries


def _snippet(entry: _Entry, words: list[str]) -> str:
    places = [entry.lower.find(word) for word in words]
    found = [place for place in places if place >= 0]
    start = max(0, min(found) - 50) if found else 0
    if start:
        start = entry.text.find(" ", start) + 1
    piece = entry.text[start : start + SNIPPET]
    return ("…" if start else "") + piece.rsplit(" ", 1)[0].rstrip(".,;:") + "…"


def search(query: str, limit: int = 20) -> list[Hit]:
    words = list(dict.fromkeys(re.findall(r"[\w+#.-]+", query.lower())))[:8]
    if not words:
        return []
    scored = []
    for entry in _index():
        title = entry.lesson.title.lower()
        score = 0
        for word in words:
            count = min(entry.lower.count(word), 6)
            in_title, in_track = word in title, word in entry.names
            if not (count or in_title or in_track):
                break
            score += count + 12 * in_title + 4 * in_track
        else:
            score += 15 * (" ".join(words) in title)
            scored.append((score, entry))
    scored.sort(key=lambda pair: -pair[0])
    return [
        Hit(
            track=entry.track,
            track_title=tracks()[entry.track].summary.title,
            lesson=entry.lesson.id,
            title=entry.lesson.title,
            level=entry.lesson.level,
            snippet=_snippet(entry, words),
        )
        for _, entry in scored[:limit]
    ]
