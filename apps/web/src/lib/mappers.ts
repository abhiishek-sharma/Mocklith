import { newId } from "@/lib/utils";
import type {
  CandidateProfile,
  CodingTask,
  InterviewPlan,
  JDAnalysis,
  ProviderConfig,
} from "@/types/mocklith";

export function toRuntimeProviderPayload(config: ProviderConfig) {
  return {
    id: config.id,
    name: config.name,
    provider_id: config.providerId,
    base_url: config.baseUrl,
    api_key: config.apiKey,
    selected_model: config.selectedModel,
    available_models: config.availableModels,
    is_default: config.isDefault,
    enabled: config.enabled,
    last_test_status: config.lastTestStatus ?? null,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapJDAnalysisFromApi(raw: any): JDAnalysis {
  return {
    source: raw.source ?? "jd",
    jobTitle: raw.job_title ?? "Target Role",
    companyContext: raw.company_context ?? "",
    seniority: raw.seniority ?? "Mid-Senior",
    roleType: raw.role_type ?? "Engineering",
    responsibilities: raw.responsibilities ?? [],
    requiredSkills: raw.required_skills ?? [],
    preferredSkills: raw.preferred_skills ?? [],
    technicalCompetencies: raw.technical_competencies ?? [],
    domainRequirements: raw.domain_requirements ?? [],
    experienceExpectations: raw.experience_expectations ?? [],
    toolsAndTechnologies: raw.tools_and_technologies ?? [],
    likelyInterviewCategories: raw.likely_interview_categories ?? ["mixed"],
    assessmentCriteria: raw.assessment_criteria ?? [],
    rawSummary: raw.raw_summary ?? "",
  };
}

export function mapJDAnalysisToApi(jd: JDAnalysis) {
  return {
    source: jd.source ?? "jd",
    job_title: jd.jobTitle,
    company_context: jd.companyContext ?? "",
    seniority: jd.seniority,
    role_type: jd.roleType,
    responsibilities: jd.responsibilities,
    required_skills: jd.requiredSkills,
    preferred_skills: jd.preferredSkills,
    technical_competencies: jd.technicalCompetencies,
    domain_requirements: jd.domainRequirements,
    experience_expectations: jd.experienceExpectations,
    tools_and_technologies: jd.toolsAndTechnologies,
    likely_interview_categories: jd.likelyInterviewCategories,
    assessment_criteria: jd.assessmentCriteria,
    raw_summary: jd.rawSummary,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapProfileFromApi(raw: any, id = newId()): CandidateProfile {
  return {
    id,
    headline: raw.headline ?? "",
    yearsOfExperience: raw.years_of_experience ?? undefined,
    linkedinUrl: raw.linkedin_url ?? "",
    summary: raw.summary ?? "",
    skills: raw.skills ?? [],
    inferredSkills: raw.inferred_skills ?? [],
    experiences: raw.experiences ?? [],
    projects: raw.projects ?? [],
    education: raw.education ?? [],
    discoveryNotes: raw.discovery_notes ?? [],
    skipped: Boolean(raw.skipped),
    updatedAt: new Date().toISOString(),
  };
}

export function mapProfileToApi(profile: CandidateProfile) {
  return {
    headline: profile.headline,
    years_of_experience: profile.yearsOfExperience ?? null,
    linkedin_url: profile.linkedinUrl ?? "",
    summary: profile.summary,
    skills: profile.skills,
    inferred_skills: profile.inferredSkills,
    experiences: profile.experiences,
    projects: profile.projects,
    education: profile.education,
    discovery_notes: profile.discoveryNotes,
    skipped: profile.skipped,
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapPlanFromApi(raw: any): InterviewPlan {
  return {
    id: raw.id ?? newId(),
    openingQuestion: raw.opening_question ?? "",
    roleTitle: raw.role_title ?? "Target Role",
    interviewType: raw.interview_type ?? "mixed",
    intensity: raw.intensity ?? "standard",
    companyEnvironment: raw.company_environment ?? "Product Tech",
    estimatedTotalMinutes: raw.estimated_total_minutes ?? 30,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    stages: (raw.stages ?? []).map((s: any) => ({
      id: s.id,
      title: s.title,
      category: s.category,
      competencies: s.competencies ?? [],
      assessmentObjectives: s.assessment_objectives ?? [],
      questionCategories: s.question_categories ?? [],
      estimatedMinutes: s.estimated_minutes ?? 10,
      primaryQuestions: s.primary_questions ?? [],
      expectedDifficulty: s.expected_difficulty ?? "intermediate",
      evaluationCriteria: s.evaluation_criteria ?? [],
      requiresCoding: Boolean(s.requires_coding),
    })),
    createdAt: new Date().toISOString(),
  };
}

export function mapPlanToApi(plan: InterviewPlan) {
  return {
    id: plan.id,
    opening_question: plan.openingQuestion ?? "",
    role_title: plan.roleTitle,
    interview_type: plan.interviewType,
    intensity: plan.intensity,
    company_environment: plan.companyEnvironment,
    estimated_total_minutes: plan.estimatedTotalMinutes,
    stages: plan.stages.map((s) => ({
      id: s.id,
      title: s.title,
      category: s.category,
      competencies: s.competencies,
      assessment_objectives: s.assessmentObjectives,
      question_categories: s.questionCategories,
      estimated_minutes: s.estimatedMinutes,
      primary_questions: s.primaryQuestions ?? [],
      expected_difficulty: s.expectedDifficulty,
      evaluation_criteria: s.evaluationCriteria,
      requires_coding: s.requiresCoding,
    })),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapCodingTaskFromApi(raw: any): CodingTask | undefined {
  if (!raw) return undefined;
  return {
    id: raw.id ?? newId(),
    title: raw.title ?? "Coding Exercise",
    prompt: raw.prompt ?? "",
    competency: raw.competency ?? "Problem Solving",
    recommendedLanguage: raw.recommended_language ?? "python",
    starterCode: raw.starter_code ?? {},
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    testCases: (raw.test_cases ?? []).map((t: any) => ({
      id: t.id,
      name: t.name,
      stdin: t.stdin ?? "",
      expectedStdout: t.expected_stdout ?? "",
      hidden: Boolean(t.hidden),
    })),
  };
}
