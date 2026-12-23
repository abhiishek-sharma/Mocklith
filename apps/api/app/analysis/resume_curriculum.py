"""Turn resume text into source points that can each receive a learning checkpoint."""

import re
import textwrap
from collections.abc import Iterator
from typing import Literal

from pydantic import BaseModel

ResumeArea = Literal["experience", "projects", "skills", "education", "achievements"]

HEADINGS: dict[str, ResumeArea] = {
    "experience": "experience",
    "work experience": "experience",
    "professional experience": "experience",
    "relevant experience": "experience",
    "employment": "experience",
    "employment history": "experience",
    "projects": "projects",
    "selected projects": "projects",
    "personal projects": "projects",
    "academic projects": "projects",
    "skills": "skills",
    "technical skills": "skills",
    "technologies": "skills",
    "technical competencies": "skills",
    "education": "education",
    "qualifications": "education",
    "achievements": "achievements",
    "awards": "achievements",
    "certifications": "achievements",
    "publications": "achievements",
    "honors and awards": "achievements",
}
OTHER_HEADINGS = {
    "summary",
    "profile",
    "professional summary",
    "objective",
    "interests",
    "languages",
    "volunteering",
}
BULLET = re.compile(r"^\s*(?:[•●▪◦*–-]\s+|\d+[.)]\s+)")
CONTACT = re.compile(
    r"^(?:e-?mail|phone|mobile|contact|address)\s*:|^\+?[\d ()-]{8,}$|"
    r"^(?:https?://|www\.)\S+$|^[^\s@]+@[^\s@]+\.[^\s@]+$",
    re.IGNORECASE,
)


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
    for line in resume.splitlines():
        text = BULLET.sub("", line).strip()
        if not any(character.isalnum() for character in text) or CONTACT.search(text):
            continue
        heading = text.rstrip(":").strip().casefold()
        if heading in HEADINGS or heading in OTHER_HEADINGS:
            area = HEADINGS.get(heading)
            continue

        prefix, separator, body = text.partition(":")
        prefix = prefix.strip().casefold()
        if separator and (prefix in HEADINGS or prefix in OTHER_HEADINGS):
            area = HEADINGS.get(prefix)
            text = body.strip()
        items = re.split(r"[,;|]", text) if area == "skills" else [text]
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
