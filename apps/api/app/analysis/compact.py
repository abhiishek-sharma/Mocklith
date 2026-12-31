"""Extractive pilot analysis. Only original spans become candidate facts."""

import re

from pydantic import BaseModel, Field

from app.analysis.schemas import (
    AnalyzeJDResponse,
    AnalyzeProfileRequest,
    AnalyzeProfileResponse,
    CandidateExperienceItem,
    CandidateProfile,
    CandidateProjectItem,
    JDAnalysis,
    RequirementItem,
)
from app.providers.compact import generate
from app.providers.errors import ProviderError


def window(text: str, limit: int = 3600) -> str:
    if len(text) <= limit:
        return text
    return text[: limit // 2] + "\n[…]\n" + text[-limit // 2 :]


def spans(source: str, guesses: list[str]) -> list[str]:
    """Discard paraphrased names and substrings such as Java in JavaScript."""
    source = " ".join(source.split())
    found = {}
    for value in guesses:
        clean = " ".join(value.split()).strip(" •")
        if not clean or len(clean) > 180:
            continue
        match = re.search(r"(?<![\w+#])" + re.escape(clean) + r"(?![\w+#])", source, re.I)
        if match:
            found[clean.casefold()] = match[0]
    return list(found.values())


class JobFacts(BaseModel):
    title: str
    company: str
    skills: list[str] = Field(max_length=10)
    duties: list[str] = Field(max_length=5)


async def job(source: str) -> AnalyzeJDResponse:
    facts, meta = await generate(
        JobFacts,
        "jd_analysis",
        "Copy exact job title and company. Copy short verbatim skill names and up to "
        "four short duty phrases. Use empty strings or arrays when unknown.",
        {"posting": window(source)},
        230,
    )
    titles = spans(source, [facts.title])
    if not titles:
        raise ProviderError(
            "Could not verify the title against the posting.",
            category="invalid_output",
            status_code=503,
        )
    skills = spans(source, facts.skills)
    duties = spans(source, facts.duties)
    senior = re.search(
        r"\b(junior|senior|lead|principal|staff|entry[- ]level|intern)\b", titles[0], re.I
    )
    required, preferred = [], []
    for line in re.split(r"[\n;]|(?<=[.!?])\s+", source):
        if re.search(r"\b(no|not|without|optional|either|or)\b", line, re.I):
            continue
        if re.search(r"\b(preferred|desirable|nice.to.have|bonus)\b", line, re.I):
            preferred.extend(spans(line, skills))
        elif re.search(r"\b(required|must|mandatory|essential)\b", line, re.I):
            required.extend(spans(line, skills))
    return AnalyzeJDResponse(
        analysis=JDAnalysis(
            job_title=titles[0],
            role_type=titles[0],
            company_context=next(iter(spans(source, [facts.company])), ""),
            seniority=senior[0] if senior else "unspecified",
            responsibilities=duties,
            tools_and_technologies=skills,
            technical_competencies=list(dict.fromkeys(skills + duties))[:8],
            required_skills=[RequirementItem(text=t) for t in dict.fromkeys(required)],
            preferred_skills=[
                RequirementItem(text=t, importance="preferred")
                for t in dict.fromkeys(preferred)
                if t not in required
            ],
            raw_summary=source[:800],
        ),
        meta=meta,
    )


class Background(BaseModel):
    title: str
    employer: str
    skills: list[str] = Field(max_length=12)
    projects: list[str] = Field(max_length=4)
    highlights: list[str] = Field(max_length=4)


async def profile(req: AnalyzeProfileRequest) -> AnalyzeProfileResponse:
    notes = [row["answer"].strip() for row in req.discovery_qa if row.get("answer")]
    source = "\n".join(
        [
            req.raw_text[:30000],
            req.manual_experience_notes[:15000],
            ", ".join(req.manual_skills),
            *notes,
        ]
    ).strip()
    facts, meta = await generate(
        Background,
        "profile_extraction",
        "Copy only verbatim text from this resume. Extract the latest role title, its "
        "employer, skill names, project names and short highlights for that role. "
        "No guesses. Use empty strings or arrays for absent facts.",
        {"resume": window(source)},
        235,
    )
    title = next(iter(spans(source, [facts.title])), "")
    roles = []
    if title:
        # Do not combine employers and achievements from separate sections.
        lines = source.splitlines()
        idx = next((i for i, line in enumerate(lines) if title.lower() in line.lower()), None)
        if idx is not None:
            line = lines[idx]
            employer = next(iter(spans(line, [facts.employer])), "")
            roles.append(
                CandidateExperienceItem(
                    role=title, company=employer, highlights=spans(line, facts.highlights)
                )
            )
    skills = list(dict.fromkeys([*req.manual_skills, *spans(source, facts.skills)]))
    projects = [
        CandidateProjectItem(name=t)
        for t in spans(source, facts.projects)
        if t not in facts.highlights
        and any(
            spans(line, [t]) and re.search(r"\bprojects?\b", line, re.I)
            for line in source.splitlines()
        )
    ]
    if not (roles or skills or projects or notes):
        raise ProviderError(
            "Could not verify any extracted experience or skills.",
            category="invalid_output",
            status_code=503,
        )
    # Preserve source facts for interview planning without exporting contact details.
    summary = " ".join(spans(source, facts.highlights))
    return AnalyzeProfileResponse(
        profile=CandidateProfile(
            headline=title,
            summary=summary or title,
            skills=skills,
            experiences=roles,
            projects=projects,
            discovery_notes=notes,
            linkedin_url=req.linkedin_url.strip(),
        ),
        meta=meta,
    )
