import { postJson } from "@/lib/api-client";
import { toRuntimeProviderPayload } from "@/lib/mappers";
import { mapSessionToApiPayload } from "@/lib/session-mapper";
import type { InterviewReport, InterviewSessionState, ProviderConfig } from "@/types/mocklith";

export async function generateInterviewReport(
  session: InterviewSessionState,
  enabledConfigs: ProviderConfig[],
  configId: string,
  allowFallback: boolean,
) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const data = await postJson<any>(
    "/api/v1/evaluation/report",
    {
      state: mapSessionToApiPayload(session),
      provider_configs: enabledConfigs.map(toRuntimeProviderPayload),
      preferred_config_id: configId || undefined,
      allow_fallback: allowFallback,
    },
    "Report generation failed",
    undefined,
    enabledConfigs.length ? undefined : AbortSignal.timeout(165_000),
  );
  const raw = data.report;
  const mapped: InterviewReport = {
    id: raw.id,
    sessionId: raw.session_id,
    schemaVersion: raw.schema_version,
    simulatedAssessmentNotice: raw.simulated_assessment_notice,
    roleTitle: raw.role_title,
    overallScore: raw.overall_score,
    technicalScore: raw.technical_score,
    problemSolvingEvaluation: raw.problem_solving_evaluation,
    writtenCommunicationEvaluation: raw.written_communication_evaluation,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    competencyScores: (raw.competency_scores ?? []).map((c: any) => ({
      competency: c.competency,
      score: c.score,
      evidenceLevel: c.evidence_level,
      summary: c.summary,
    })),
    strengths: raw.strengths ?? [],
    weaknesses: raw.weaknesses ?? [],
    knowledgeGaps: raw.knowledge_gaps ?? [],
    recommendations: raw.recommendations ?? [],
    hiringRecommendation: raw.hiring_recommendation,
    jobReadinessAssessment: raw.job_readiness_assessment,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    questionEvaluations: (raw.question_evaluations ?? []).map((q: any) => ({
      questionId: q.question_id,
      question: q.question,
      candidateResponse: q.candidate_response,
      competencyAssessed: q.competency_assessed,
      score: q.score,
      scored: q.scored !== false,
      evaluation: q.evaluation,
      correctElements: q.correct_elements ?? [],
      missingConcepts: q.missing_concepts ?? [],
      incorrectClaims: q.incorrect_claims ?? [],
      idealAnswer: q.ideal_answer,
      improvementGuidance: q.improvement_guidance,
    })),
    generatedBy: {
      providerId: raw.generated_by_provider,
      model: raw.generated_by_model,
    },
    generatedAt: raw.generated_at,
  };
  return { report: mapped, latencyMs: data.meta?.latency_ms as number | undefined };
}
