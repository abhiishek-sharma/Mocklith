export type ProviderId =
  | "openai"
  | "anthropic"
  | "gemini"
  | "groq"
  | "openrouter"
  | "together"
  | "deepseek"
  | "mistral"
  | "ollama"
  | "custom";

export interface ProviderCatalogEntry {
  id: ProviderId;
  name: string;
  defaultBaseUrl: string;
  requiresApiKey: boolean;
  supportsStreaming: boolean;
  supportsJsonSchema: boolean;
  supportsModelDiscovery: boolean;
  suggestedModels: string[];
}

export interface ProviderConfig {
  id: string;
  name: string;
  providerId: ProviderId;
  baseUrl: string;
  apiKey: string;
  selectedModel: string;
  availableModels: string[];
  isDefault: boolean;
  enabled: boolean;
  lastTestedAt?: string;
  lastTestStatus?: "ok" | "error";
  lastTestMessage?: string;
  createdAt: string;
  updatedAt: string;
}

export type InterviewType =
  | "technical"
  | "behavioral"
  | "system_design"
  | "coding"
  | "managerial"
  | "hr"
  | "scenario"
  | "domain"
  | "mixed";

export type InterviewIntensity = "standard" | "challenging" | "intensive";
export type DifficultyLevel = "foundational" | "intermediate" | "advanced" | "staff";
export type CodingLanguage = "python" | "javascript" | "typescript" | "java" | "cpp" | "go";

export interface RequirementItem {
  text: string;
  source: "explicit" | "inferred";
  importance: "must_have" | "preferred";
}

export interface JDAnalysis {
  source?: "jd" | "resume";
  jobTitle: string;
  companyContext?: string;
  seniority: string;
  roleType: string;
  responsibilities: string[];
  requiredSkills: RequirementItem[];
  preferredSkills: RequirementItem[];
  technicalCompetencies: string[];
  domainRequirements: string[];
  experienceExpectations: string[];
  toolsAndTechnologies: string[];
  likelyInterviewCategories: InterviewType[];
  assessmentCriteria: string[];
  rawSummary: string;
}

export interface CandidateExperienceItem {
  role: string;
  company: string;
  duration: string;
  highlights: string[];
  source: "confirmed" | "inferred";
}

export interface CandidateProjectItem {
  name: string;
  description: string;
  technologies: string[];
  source: "confirmed" | "inferred";
}

export interface CandidateProfile {
  id: string;
  headline: string;
  yearsOfExperience?: number;
  linkedinUrl?: string;
  summary: string;
  skills: string[];
  inferredSkills: string[];
  experiences: CandidateExperienceItem[];
  projects: CandidateProjectItem[];
  education: string[];
  discoveryNotes: string[];
  skipped: boolean;
  updatedAt: string;
}

export interface InterviewStage {
  id: string;
  title: string;
  category: InterviewType;
  competencies: string[];
  assessmentObjectives: string[];
  questionCategories: string[];
  estimatedMinutes: number;
  expectedDifficulty: DifficultyLevel;
  evaluationCriteria: string[];
  requiresCoding: boolean;
}

export interface InterviewPlan {
  id: string;
  roleTitle: string;
  interviewType: InterviewType;
  intensity: InterviewIntensity;
  companyEnvironment: string;
  estimatedTotalMinutes: number;
  stages: InterviewStage[];
  createdAt: string;
}

export interface CompetencyCoverageItem {
  competency: string;
  targetDepth: number;
  assessedCount: number;
  evidenceStrength: "none" | "weak" | "partial" | "strong";
  notes: string[];
}

export interface InterviewTurn {
  id: string;
  turnIndex: number;
  stageId: string;
  role: "interviewer" | "candidate";
  content: string;
  competency?: string;
  questionType?: "primary" | "follow_up" | "coding" | "wrap_up";
  difficulty?: DifficultyLevel;
  codeSubmission?: {
    language: CodingLanguage;
    code: string;
    stdout?: string;
    stderr?: string;
    passedTests?: number;
    totalTests?: number;
  };
  evaluationSnapshot?: {
    evidenceSummary: string;
    gapsDetected: string[];
    incorrectClaims: string[];
    scoreHint: number;
  };
  providerUsed?: string;
  modelUsed?: string;
  createdAt: string;
}

export interface CodingTask {
  id: string;
  title: string;
  prompt: string;
  competency: string;
  recommendedLanguage: CodingLanguage;
  starterCode: Partial<Record<CodingLanguage, string>>;
  testCases: Array<{
    id: string;
    name: string;
    stdin: string;
    expectedStdout: string;
    hidden?: boolean;
  }>;
}

export type SessionStatus =
  | "draft"
  | "ready"
  | "in_progress"
  | "paused"
  | "completed"
  | "error_recoverable";

/** What the candidate has typed for the current question but not sent yet. */
export interface InterviewDraft {
  answer: string;
  language?: CodingLanguage;
  code?: Partial<Record<CodingLanguage, string>>;
}

export interface InterviewSessionState {
  id: string;
  title: string;
  status: SessionStatus;
  jdRawText: string;
  jdSourceType: "text" | "pdf" | "docx" | "txt";
  jdAnalysis?: JDAnalysis;
  candidateProfile?: CandidateProfile;
  interviewPlan?: InterviewPlan;
  currentStageIndex: number;
  currentDifficulty: DifficultyLevel;
  currentQuestion?: string;
  currentCompetency?: string;
  activeCodingTask?: CodingTask;
  draft?: InterviewDraft;
  turns: InterviewTurn[];
  followUpStreak: number;
  competencyCoverage: CompetencyCoverageItem[];
  activeProviderConfigId?: string;
  modelHistory: Array<{
    operation: string;
    providerId: string;
    model: string;
    timestamp: string;
  }>;
  lastError?: string;
  startedAt?: string;
  completedAt?: string;
  updatedAt: string;
}

export type HiringRecommendation = "Strong Hire" | "Hire" | "Borderline" | "Not Recommended";

export interface CompetencyScore {
  competency: string;
  score: number;
  evidenceLevel: "insufficient" | "developing" | "proficient" | "strong";
  summary: string;
}

export interface QuestionEvaluation {
  questionId: string;
  question: string;
  candidateResponse: string;
  competencyAssessed: string;
  score: number;
  evaluation: string;
  correctElements: string[];
  missingConcepts: string[];
  incorrectClaims: string[];
  idealAnswer: string;
  improvementGuidance: string;
}

export interface InterviewReport {
  id: string;
  sessionId: string;
  schemaVersion: "1.0.0";
  simulatedAssessmentNotice: string;
  roleTitle: string;
  overallScore: number;
  technicalScore: number;
  problemSolvingEvaluation: string;
  writtenCommunicationEvaluation: string;
  competencyScores: CompetencyScore[];
  strengths: string[];
  weaknesses: string[];
  knowledgeGaps: string[];
  recommendations: string[];
  hiringRecommendation: HiringRecommendation;
  jobReadinessAssessment: string;
  questionEvaluations: QuestionEvaluation[];
  generatedBy: {
    providerId: string;
    model: string;
  };
  generatedAt: string;
}

export type CoachLane = "resume" | "read_code" | "concepts";
export type CoachResumeArea = "experience" | "projects" | "skills" | "education" | "achievements";
export type CoachRating = "needs_work" | "developing" | "ready";

export interface CoachClaim {
  id: string;
  label: string;
  evidence: string;
  area?: CoachResumeArea;
  mastery?: string[];
  source_only?: boolean;
}

export interface CoachDrill {
  title: string;
  why: string;
  lesson?: string;
  prompt: string;
  code: string;
  success_check: string;
}

export interface CoachPractice {
  lane: CoachLane | "write_code";
  language?: CodingLanguage;
  claimId?: string;
  criterion?: string;
  focus: string;
  drill: CoachDrill;
}

export interface CoachFeedback {
  rating: CoachRating;
  worked: string;
  improve: string;
  example: string;
  next_step: string;
  grade?: number;
  gaps?: string[];
  scores?: { understanding: number; reasoning: number; clarity: number };
}

export interface CoachAttempt {
  id: string;
  lane: CoachLane | "write_code";
  claimId?: string;
  criterion?: string;
  title: string;
  feedback: CoachFeedback;
  completedAt: string;
}

export interface CoachWorkspace {
  claims: CoachClaim[];
  practice?: CoachPractice;
  attempts: CoachAttempt[];
}

export interface AppPreferences {
  githubProfile?: string;
  coach?: CoachWorkspace;
  coachProviderConfigId?: string;
  coachLanguage?: CodingLanguage;
  id: "default";
  saveHistory: boolean;
  telemetryConsent: boolean;
  allowProviderFallback: boolean;
  defaultInterviewType: InterviewType;
  defaultIntensity: InterviewIntensity;
  defaultCodingLanguage: CodingLanguage;
  onboardingDismissed: boolean;
  updatedAt: string;
}
