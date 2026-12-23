"""Turn resume text into source points that can each receive a learning checkpoint."""

import re
import textwrap
from collections.abc import Iterator
from typing import Literal

from pydantic import BaseModel

ResumeArea = Literal["experience", "projects", "skills", "education", "achievements"]

HEADING_AREAS: dict[str, ResumeArea | None] = {
    **dict.fromkeys(("experience", "employment", "internship", "internships"), "experience"),
    **dict.fromkeys(("project", "projects", "source"), "projects"),
    **dict.fromkeys(("skills", "technologies", "competencies", "expertise", "stack"), "skills"),
    **dict.fromkeys(("education", "qualifications", "academics"), "education"),
    **dict.fromkeys(
        ("achievements", "accomplishments", "awards", "honors", "honours", "certifications")
        + ("certificates", "publications", "patents"),
        "achievements",
    ),
    # Real sections, but nothing in them belongs to one area.
    **dict.fromkeys(
        ("summary", "profile", "objective", "interests", "hobbies", "languages", "volunteering")
        + ("references", "declaration", "contact", "about"),
        None,
    ),
}
# These only say more about a heading: "Relevant work experience", "Open source".
HEADING_EXTRAS = re.compile(
    r"academic|activities|additional|and|background|career|core|details|extracurricular|history|"
    r"industry|key|me|my|notable|open|other|personal|professional|programming|relevant|selected|"
    r"side|soft|software|tech|technical|tools|training|work"
)
BULLET = re.compile(r"^\s*(?:[•●▪◦*–-]\s+|\d+[.)]\s+)")
CONTACT = re.compile(
    r"^(?:e-?mail|phone|mobile|contact|address)\s*:|^\+?[\d ()-]{8,}$|"
    r"^(?:https?://|www\.)\S+$|^(?:\S+\s+){0,11}?[^\s@]+@[^\s@]+\.[^\s@]+(?:\s+\S+){0,11}$",
    re.IGNORECASE,
)
NOT_A_TOPIC = re.compile(
    r"^(?:page \d+(?: of \d+)?|references (?:are )?available.*|(?:c?gpa|percentage)\b.{0,20})$",
    re.IGNORECASE,
)
# A comma inside brackets belongs to one skill: "AWS (EC2, S3)".
SKILL_SEPARATOR = re.compile(r"[,;|•·](?![^()]*\))")


def _heading(text: str) -> tuple[bool, ResumeArea | None]:
    """Say whether the text is a section heading, and of which area."""
    words = re.sub(r"[^a-z]+", " ", text.casefold()).split()
    if not words or len(words) > 5 or re.search(r"\d", text):
        return False, None
    if any(word not in HEADING_AREAS and not HEADING_EXTRAS.fullmatch(word) for word in words):
        return False, None
    if words[-2:] == ["work", "history"] or words == ["history"]:
        return True, "experience"
    if words == ["programming", "languages"]:
        return True, "skills"
    named = [word for word in words if word in HEADING_AREAS]
    return bool(named), HEADING_AREAS[named[0]] if named else None


class ResumePoint(BaseModel):
    id: int
    text: str
    area: ResumeArea | None = None


class ResumePointsInput(BaseModel):
    points: list[ResumePoint]


def resume_points(resume: str) -> list[ResumePoint]:
    """Keep each bullet or line, and split skill lists into separate topics."""
    points: list[ResumePoint] = []
    seen: set[tuple[ResumeArea | None, str]] = set()
    area: ResumeArea | None = None
    lines = [BULLET.sub("", line).strip() for line in resume.splitlines()]
    # The name, job title and address stand above the first heading. They are not topics.
    above = next((i for i, line in enumerate(lines) if _heading(line.partition(":")[0])[0]), 0)
    for number, text in enumerate(lines):
        if not any(character.isalnum() for character in text):
            continue
        if CONTACT.search(text) or NOT_A_TOPIC.match(text):
            continue
        if number < above and len(text.split()) <= 8:
            continue
        label, separator, body = text.partition(":")
        is_heading, heading_area = _heading(label)
        if is_heading and (separator or label == text):
            # "Languages: Python, Go" inside the skills is a group of skills.
            if not (area == "skills" and heading_area is None and body.strip()):
                area = heading_area
            text = body.strip()
            if not text:
                continue
        elif separator and area == "skills" and body.strip() and len(label.split()) <= 5:
            text = body.strip()
        items = SKILL_SEPARATOR.split(text) if area == "skills" else [text]
        for item in items:
            for part in textwrap.wrap(item.strip(), width=400, break_on_hyphens=False):
                key = (area, part.casefold())
                if key in seen:
                    continue
                seen.add(key)
                points.append(ResumePoint(id=len(points) + 1, text=part, area=area))
    return points


def point_batches(points: list[ResumePoint]) -> Iterator[list[ResumePoint]]:
    """Keep requests small enough for the hosted coaching models' quotas."""
    batch: list[ResumePoint] = []
    size = 0
    for point in points:
        if batch and (len(batch) >= 14 or size + len(point.text) > 3000):
            yield batch
            batch = []
            size = 0
        batch.append(point)
        size += len(point.text)
    if batch:
        yield batch
