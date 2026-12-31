"""Pydantic schemas for competency-anchored interview evaluation and deterministic reports."""

from typing import Literal

from pydantic import BaseModel, Field

from app.interview.schemas import InterviewStatePayload
from app.providers.schemas import ProviderInvocationMeta, RuntimeProviderConfig

HiringRecommendation = Literal["Strong Hire", "Hire", "Borderline", "Not Recommended"]
CompetencyLevel = Literal["insufficient", "developing", "proficient", "strong"]


class CompetencyScore(BaseModel):
    competency: str
    score: int = Field(ge=0, le=100)
    evidence_level: CompetencyLevel
    summary: str


class QuestionEvaluation(BaseModel):
    question_id: str
    question: str
    candidate_response: str
    competency_assessed: str
    score: int = Field(ge=0, le=100)
    evaluation: str
    correct_elements: list[str] = Field(default_factory=list)
    missing_concepts: list[str] = Field(default_factory=list)
    incorrect_claims: list[str] = Field(default_factory=list)
    ideal_answer: str
    improvement_guidance: str
    # False when the model returned nothing for this answer. The score then means nothing.
    scored: bool = True


class GeneratedQuestionEvaluation(BaseModel):
    """What the model writes per question. The transcript supplies the question and answer."""

    question_id: str
    score: int = Field(ge=0, le=100)
    evaluation: str
    correct_elements: list[str] = Field(default_factory=list)
    missing_concepts: list[str] = Field(default_factory=list)
    incorrect_claims: list[str] = Field(default_factory=list)
    ideal_answer: str
    improvement_guidance: str


class GeneratedEvaluationOutput(BaseModel):
    technical_score: int = Field(ge=0, le=100)
    problem_solving_evaluation: str
    written_communication_evaluation: str
    competency_scores: list[CompetencyScore] = Field(min_length=1)
    strengths: list[str] = Field(default_factory=list)
    weaknesses: list[str] = Field(default_factory=list)
    knowledge_gaps: list[str] = Field(default_factory=list)
    recommendations: list[str] = Field(default_factory=list)
    job_readiness_assessment: str
    question_evaluations: list[GeneratedQuestionEvaluation] = Field(default_factory=list)


# A small local model can confuse a 1–5 rating with a percentage. Constrain
# generation itself instead of guessing a conversion after receiving a score.
PercentBand = Literal[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]


class HostedCompetency(CompetencyScore):
    score: PercentBand


class HostedQuestion(GeneratedQuestionEvaluation):
    score: PercentBand


class HostedEvaluation(GeneratedEvaluationOutput):
    technical_score: PercentBand
    competency_scores: list[HostedCompetency] = Field(min_length=1)
    question_evaluations: list[HostedQuestion] = Field(min_length=1)


class InterviewReport(BaseModel):
    id: str
    session_id: str
    schema_version: Literal["1.0.0"] = "1.0.0"
    simulated_assessment_notice: str
    role_title: str
    overall_score: int = Field(ge=0, le=100)
    technical_score: int = Field(ge=0, le=100)
    problem_solving_evaluation: str
    written_communication_evaluation: str
    competency_scores: list[CompetencyScore]
    strengths: list[str]
    weaknesses: list[str]
    knowledge_gaps: list[str]
    recommendations: list[str]
    hiring_recommendation: HiringRecommendation
    job_readiness_assessment: str
    question_evaluations: list[QuestionEvaluation]
    generated_by_provider: str
    generated_by_model: str
    generated_at: str


class GenerateReportRequest(BaseModel):
    state: InterviewStatePayload
    provider_configs: list[RuntimeProviderConfig]
    preferred_config_id: str | None = None
    allow_fallback: bool = False


class GenerateReportResponse(BaseModel):
    report: InterviewReport
    meta: ProviderInvocationMeta
