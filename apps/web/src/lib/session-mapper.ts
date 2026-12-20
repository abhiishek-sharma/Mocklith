import {
  mapCodingTaskFromApi,
  mapJDAnalysisFromApi,
  mapJDAnalysisToApi,
  mapPlanFromApi,
  mapPlanToApi,
  mapProfileFromApi,
  mapProfileToApi,
} from "@/lib/mappers";
import type { InterviewSessionState, InterviewTurn } from "@/types/mocklith";

export function mapSessionToApiPayload(session: InterviewSessionState) {
  if (!session.jdAnalysis || !session.candidateProfile || !session.interviewPlan) {
    throw new Error("Session is missing required analysis or interview plan.");
  }

  return {
    id: session.id,
    title: session.title,
    status: session.status,
    jd_analysis: mapJDAnalysisToApi(session.jdAnalysis),
    candidate_profile: mapProfileToApi(session.candidateProfile),
    interview_plan: mapPlanToApi(session.interviewPlan),
    current_stage_index: session.currentStageIndex,
    current_difficulty: session.currentDifficulty,
    current_question: session.currentQuestion ?? null,
    current_competency: session.currentCompetency ?? null,
    active_coding_task: session.activeCodingTask
      ? {
          id: session.activeCodingTask.id,
          title: session.activeCodingTask.title,
          prompt: session.activeCodingTask.prompt,
          competency: session.activeCodingTask.competency,
          recommended_language: session.activeCodingTask.recommendedLanguage,
          starter_code: session.activeCodingTask.starterCode,
          test_cases: session.activeCodingTask.testCases.map((tc) => ({
            id: tc.id,
            name: tc.name,
            stdin: tc.stdin,
            expected_stdout: tc.expectedStdout,
            hidden: Boolean(tc.hidden),
          })),
        }
      : null,
    turns: session.turns.map((t) => ({
      id: t.id,
      turn_index: t.turnIndex,
      stage_id: t.stageId,
      role: t.role,
      content: t.content,
      competency: t.competency ?? null,
      question_type: t.questionType ?? null,
      difficulty: t.difficulty ?? null,
      code_submission: t.codeSubmission
        ? {
            language: t.codeSubmission.language,
            code: t.codeSubmission.code,
            stdout: t.codeSubmission.stdout ?? "",
            stderr: t.codeSubmission.stderr ?? "",
            passed_tests: t.codeSubmission.passedTests ?? 0,
            total_tests: t.codeSubmission.totalTests ?? 0,
          }
        : null,
      evaluation_snapshot: t.evaluationSnapshot
        ? {
            evidence_summary: t.evaluationSnapshot.evidenceSummary,
            gaps_detected: t.evaluationSnapshot.gapsDetected,
            incorrect_claims: t.evaluationSnapshot.incorrectClaims,
            score_hint: t.evaluationSnapshot.scoreHint,
          }
        : null,
      provider_used: t.providerUsed ?? null,
      model_used: t.modelUsed ?? null,
      created_at: t.createdAt,
    })),
    follow_up_streak: session.followUpStreak,
    competency_coverage: session.competencyCoverage.map((c) => ({
      competency: c.competency,
      target_depth: c.targetDepth,
      assessed_count: c.assessedCount,
      evidence_strength: c.evidenceStrength,
      notes: c.notes,
    })),
  };
}

export function mergeApiStateIntoSession(
  prev: InterviewSessionState,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  apiState: any,
  meta?: { operation: string; provider_id: string; model: string },
): InterviewSessionState {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const turns: InterviewTurn[] = (apiState.turns ?? []).map((t: any) => ({
    id: t.id,
    turnIndex: t.turn_index,
    stageId: t.stage_id,
    role: t.role,
    content: t.content,
    competency: t.competency ?? undefined,
    questionType: t.question_type ?? undefined,
    difficulty: t.difficulty ?? undefined,
    codeSubmission: t.code_submission
      ? {
          language: t.code_submission.language,
          code: t.code_submission.code,
          stdout: t.code_submission.stdout,
          stderr: t.code_submission.stderr,
          passedTests: t.code_submission.passed_tests,
          totalTests: t.code_submission.total_tests,
        }
      : undefined,
    evaluationSnapshot: t.evaluation_snapshot
      ? {
          evidenceSummary: t.evaluation_snapshot.evidence_summary,
          gapsDetected: t.evaluation_snapshot.gaps_detected ?? [],
          incorrectClaims: t.evaluation_snapshot.incorrect_claims ?? [],
          scoreHint: t.evaluation_snapshot.score_hint ?? 0,
        }
      : undefined,
    providerUsed: t.provider_used ?? undefined,
    modelUsed: t.model_used ?? undefined,
    createdAt: t.created_at,
  }));

  return {
    ...prev,
    status: apiState.status,
    jdAnalysis: apiState.jd_analysis ? mapJDAnalysisFromApi(apiState.jd_analysis) : prev.jdAnalysis,
    candidateProfile: apiState.candidate_profile
      ? mapProfileFromApi(apiState.candidate_profile, prev.candidateProfile?.id)
      : prev.candidateProfile,
    interviewPlan: apiState.interview_plan
      ? mapPlanFromApi(apiState.interview_plan)
      : prev.interviewPlan,
    currentStageIndex: apiState.current_stage_index ?? prev.currentStageIndex,
    currentDifficulty: apiState.current_difficulty ?? prev.currentDifficulty,
    currentQuestion: apiState.current_question ?? undefined,
    currentCompetency: apiState.current_competency ?? undefined,
    activeCodingTask: mapCodingTaskFromApi(apiState.active_coding_task),
    turns,
    followUpStreak: apiState.follow_up_streak ?? 0,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    competencyCoverage: (apiState.competency_coverage ?? []).map((c: any) => ({
      competency: c.competency,
      targetDepth: c.target_depth ?? 2,
      assessedCount: c.assessed_count ?? 0,
      evidenceStrength: c.evidence_strength ?? "none",
      notes: c.notes ?? [],
    })),
    modelHistory: meta
      ? [
          ...prev.modelHistory,
          {
            operation: meta.operation,
            providerId: meta.provider_id,
            model: meta.model,
            timestamp: new Date().toISOString(),
          },
        ]
      : prev.modelHistory,
    lastError: undefined,
    startedAt: prev.startedAt ?? new Date().toISOString(),
    completedAt:
      apiState.status === "completed" ? prev.completedAt ?? new Date().toISOString() : undefined,
    updatedAt: new Date().toISOString(),
  };
}
