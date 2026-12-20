"""Pydantic schemas for JD analysis and Candidate Profile extraction."""

from typing import Literal

from pydantic import BaseModel, Field

from app.providers.schemas import ProviderInvocationMeta, RuntimeProviderConfig

InterviewType = Literal[
    "technical",
    "behavioral",
    "system_design",
    "coding",
    "managerial",
    "hr",
    "scenario",
    "domain",
    "mixed",
]


class RequirementItem(BaseModel):
    text: str
    source: Literal["explicit", "inferred"] = "explicit"
    importance: Literal["must_have", "preferred"] = "must_have"


class JDAnalysis(BaseModel):
    source: Literal["jd", "resume"] = "jd"
    job_title: str
    company_context: str = ""
    seniority: str
    role_type: str
    responsibilities: list[str] = Field(default_factory=list)
    required_skills: list[RequirementItem] = Field(default_factory=list)
    preferred_skills: list[RequirementItem] = Field(default_factory=list)
    technical_competencies: list[str] = Field(default_factory=list)
    domain_requirements: list[str] = Field(default_factory=list)
    experience_expectations: list[str] = Field(default_factory=list)
    tools_and_technologies: list[str] = Field(default_factory=list)
    likely_interview_categories: list[InterviewType] = Field(default_factory=list)
    assessment_criteria: list[str] = Field(default_factory=list)
    raw_summary: str


class CandidateExperienceItem(BaseModel):
    role: str
    company: str = ""
    duration: str = ""
    highlights: list[str] = Field(default_factory=list)
    source: Literal["confirmed", "inferred"] = "confirmed"


class CandidateProjectItem(BaseModel):
    name: str
    description: str = ""
    technologies: list[str] = Field(default_factory=list)
    source: Literal["confirmed", "inferred"] = "confirmed"


class CandidateProfile(BaseModel):
    headline: str = ""
    years_of_experience: float | None = None
    linkedin_url: str = ""
    summary: str = ""
    skills: list[str] = Field(default_factory=list)
    inferred_skills: list[str] = Field(default_factory=list)
    experiences: list[CandidateExperienceItem] = Field(default_factory=list)
    projects: list[CandidateProjectItem] = Field(default_factory=list)
    education: list[str] = Field(default_factory=list)
    discovery_notes: list[str] = Field(default_factory=list)
    skipped: bool = False


class AnalyzeJDRequest(BaseModel):
    jd_text: str = Field(min_length=20, max_length=50000)
    provider_configs: list[RuntimeProviderConfig]
    preferred_config_id: str | None = None
    allow_fallback: bool = False


class AnalyzeJDResponse(BaseModel):
    analysis: JDAnalysis
    meta: ProviderInvocationMeta


class AnalyzeProfileRequest(BaseModel):
    raw_text: str = ""
    linkedin_url: str = ""
    manual_skills: list[str] = Field(default_factory=list)
    manual_experience_notes: str = ""
    discovery_qa: list[dict[str, str]] = Field(default_factory=list)
    skipped: bool = False
    provider_configs: list[RuntimeProviderConfig] = Field(default_factory=list)
    preferred_config_id: str | None = None
    allow_fallback: bool = False


class AnalyzeProfileResponse(BaseModel):
    profile: CandidateProfile
    meta: ProviderInvocationMeta | None = None


class AnalyzeResumeRequest(BaseModel):
    raw_text: str = Field(min_length=20, max_length=50000)
    provider_configs: list[RuntimeProviderConfig]
    preferred_config_id: str | None = None
    allow_fallback: bool = False


class AnalyzeResumeResponse(AnalyzeProfileResponse):
    analysis: JDAnalysis


class DiscoveryQuestionRequest(BaseModel):
    jd_analysis: JDAnalysis
    current_profile_notes: str = ""
    previous_qa: list[dict[str, str]] = Field(default_factory=list)
    provider_configs: list[RuntimeProviderConfig]
    preferred_config_id: str | None = None
    allow_fallback: bool = False


class DiscoveryQuestionOutput(BaseModel):
    question: str
    rationale: str
    done: bool = False
