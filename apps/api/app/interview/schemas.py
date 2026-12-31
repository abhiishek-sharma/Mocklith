"""Pydantic schemas for Interview Planning and Adaptive Interview State."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.analysis.schemas import CandidateProfile, InterviewType, JDAnalysis
from app.providers.schemas import ProviderInvocationMeta, RuntimeProviderConfig

InterviewIntensity = Literal["standard", "challenging", "intensive"]
DifficultyLevel = Literal["foundational", "intermediate", "advanced", "staff"]
CodingLanguage = Literal["python", "javascript", "typescript", "java", "cpp", "go"]
EvidenceStrength = Literal["none", "weak", "partial", "strong"]
SessionStatus = Literal[
    "draft",
    "ready",
    "in_progress",
    "paused",
    "completed",
    "error_recoverable",
]


class InterviewStage(BaseModel):
    id: str = ""
    title: str
    category: InterviewType
    competencies: list[str] = Field(min_length=1)
    primary_questions: list[str] = Field(default_factory=list)
    assessment_objectives: list[str] = Field(default_factory=list)
    question_categories: list[str] = Field(default_factory=list)
    estimated_minutes: int = Field(default=10, ge=3, le=60)
    expected_difficulty: DifficultyLevel = "intermediate"
    evaluation_criteria: list[str] = Field(default_factory=list)
    requires_coding: bool = False

    @model_validator(mode="after")
    def validate_questions(self):
        if self.primary_questions and (
            len(self.primary_questions) != len(self.competencies)
            or len(set(self.competencies)) != len(self.competencies)
            or (not self.requires_coding and any(not q.strip() for q in self.primary_questions))
        ):
            raise ValueError("Each planned question needs a distinct competency and a prompt.")
        return self


class InterviewPlan(BaseModel):
    opening_question: str = Field(default="", max_length=600)
    id: str = ""
    role_title: str
    interview_type: InterviewType
    intensity: InterviewIntensity
    company_environment: str
    estimated_total_minutes: int = Field(default=30, ge=10, le=180)
    stages: list[InterviewStage] = Field(min_length=1)


class CreatePlanRequest(BaseModel):
    duration_minutes: Literal[15, 30, 60, 90] = 30
    instant_opening: bool = False
    jd_analysis: JDAnalysis
    candidate_profile: CandidateProfile
    interview_type: InterviewType = "mixed"
    intensity: InterviewIntensity = "standard"
    company_environment: str = "Product Engineering Team"
    provider_configs: list[RuntimeProviderConfig]
    preferred_config_id: str | None = None
    allow_fallback: bool = False


class CreatePlanResponse(BaseModel):
    plan: InterviewPlan
    meta: ProviderInvocationMeta | None = None


class CompetencyCoverageItem(BaseModel):
    competency: str
    target_depth: int = 2
    assessed_count: int = 0
    evidence_strength: EvidenceStrength = "none"
    notes: list[str] = Field(default_factory=list)


class CodeSubmissionPayload(BaseModel):
    language: CodingLanguage
    code: str
    stdout: str = ""
    stderr: str = ""
    passed_tests: int = 0
    total_tests: int = 0


class EvaluationSnapshot(BaseModel):
    evidence_summary: str
    gaps_detected: list[str] = Field(default_factory=list)
    incorrect_claims: list[str] = Field(default_factory=list)
    score_hint: int = Field(ge=0, le=100)


SKIPPED_SUMMARY = "Question skipped. No answer to assess."


class InterviewTurn(BaseModel):
    id: str
    turn_index: int
    stage_id: str
    role: Literal["interviewer", "candidate"]
    content: str
    competency: str | None = None
    question_type: Literal["primary", "follow_up", "coding", "wrap_up"] | None = None
    difficulty: DifficultyLevel | None = None
    code_submission: CodeSubmissionPayload | None = None
    evaluation_snapshot: EvaluationSnapshot | None = None
    provider_used: str | None = None
    model_used: str | None = None
    created_at: str

    @property
    def skipped(self) -> bool:
        snapshot = self.evaluation_snapshot
        return snapshot is not None and snapshot.evidence_summary == SKIPPED_SUMMARY


class CodingTestCase(BaseModel):
    id: str = ""
    name: str
    stdin: str = ""
    expected_stdout: str = ""
    hidden: bool = False


class CodingTask(BaseModel):
    id: str = ""
    title: str
    prompt: str
    competency: str
    recommended_language: CodingLanguage = "python"
    starter_code: dict[str, str] = Field(default_factory=dict)
    test_cases: list[CodingTestCase] = Field(default_factory=list)


class InterviewStatePayload(BaseModel):
    id: str
    title: str
    status: SessionStatus
    jd_analysis: JDAnalysis
    candidate_profile: CandidateProfile
    interview_plan: InterviewPlan
    current_stage_index: int = 0
    current_difficulty: DifficultyLevel = "intermediate"
    current_question: str | None = None
    current_competency: str | None = None
    active_coding_task: CodingTask | None = None
    turns: list[InterviewTurn] = Field(default_factory=list)
    follow_up_streak: int = 0
    competency_coverage: list[CompetencyCoverageItem] = Field(default_factory=list)


class StartInterviewRequest(BaseModel):
    state: InterviewStatePayload
    provider_configs: list[RuntimeProviderConfig]
    preferred_config_id: str | None = None
    allow_fallback: bool = False


class SubmitTurnRequest(BaseModel):
    cloud_followups: bool = Field(default=False, strict=True)
    state: InterviewStatePayload
    candidate_answer: str = Field(default="", max_length=25000)
    code_submission: CodeSubmissionPayload | None = None
    skip_question: bool = False
    end_early: bool = False
    provider_configs: list[RuntimeProviderConfig]
    preferred_config_id: str | None = None
    allow_fallback: bool = False


class AnswerAssessmentOutput(BaseModel):
    evidence_strength: EvidenceStrength
    evidence_summary: str
    gaps_detected: list[str] = Field(default_factory=list)
    incorrect_claims: list[str] = Field(default_factory=list)
    off_topic: bool = False
    recommended_difficulty_delta: Literal[-1, 0, 1] = 0
    needs_follow_up: bool = False
    follow_up_focus: str = ""
    score_hint: int = Field(ge=0, le=100)


class GeneratedQuestionOutput(BaseModel):
    question: str = Field(min_length=1)
    competency: str
    requires_coding_task: bool = False
    coding_task: CodingTask | None = None


class RequestedQuestion(BaseModel):
    """What a model is asked for when the stage needs no code."""

    model_config = ConfigDict(title="GeneratedQuestionOutput")

    question: str
    competency: str


class RequestedTestCase(BaseModel):
    name: str
    stdin: str
    expected_stdout: str


class RequestedCodingTask(BaseModel):
    """Without starter code: models put the solution in it. The editor opens on its own template."""

    title: str
    prompt: str
    competency: str
    recommended_language: CodingLanguage
    test_cases: list[RequestedTestCase] = Field(min_length=2, max_length=3)


class RequestedCodingQuestion(RequestedQuestion):
    """The same with every part of the task, since small models leave out what is optional."""

    coding_task: RequestedCodingTask


class InterviewTurnResponse(BaseModel):
    state: InterviewStatePayload
    interviewer_message: str
    transition_action: Literal["start", "follow_up", "next_question", "advance_stage", "complete"]
    assessment: AnswerAssessmentOutput | None = None
    # Absent for a prepared opening or a transition without inference.
    meta: ProviderInvocationMeta | None = None
