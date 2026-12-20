import { describe, expect, it } from "vitest";
import { buildDeterministicReportJson, buildTranscriptMarkdown } from "./exports";
import type { InterviewReport, InterviewSessionState } from "@/types/mocklith";

const sampleReport: InterviewReport = {
  id: "rep-1",
  sessionId: "sess-1",
  schemaVersion: "1.0.0",
  simulatedAssessmentNotice: "Simulated Interview Assessment: practice only.",
  roleTitle: "Backend Engineer",
  overallScore: 84,
  technicalScore: 82,
  problemSolvingEvaluation: "Strong decomposition.",
  writtenCommunicationEvaluation: "Clear written responses.",
  competencyScores: [
    {
      competency: "API Design",
      score: 86,
      evidenceLevel: "strong",
      summary: "Good idempotency design.",
    },
  ],
  strengths: ["Clear reasoning"],
  weaknesses: ["Missed TTL details"],
  knowledgeGaps: ["Rate-limit headers"],
  recommendations: ["Review RFC 9110"],
  hiringRecommendation: "Hire",
  jobReadinessAssessment: "Ready for interviews.",
  questionEvaluations: [
    {
      questionId: "q1",
      question: "How do you make POST idempotent?",
      candidateResponse: "Use Idempotency-Key header.",
      competencyAssessed: "API Design",
      score: 86,
      evaluation: "Correct core idea.",
      correctElements: ["Idempotency-Key"],
      missingConcepts: ["TTL"],
      incorrectClaims: [],
      idealAnswer: "Store key + response hash atomically with TTL.",
      improvementGuidance: "Mention payload mismatch handling.",
    },
  ],
  generatedBy: { providerId: "openai", model: "gpt-4o-mini" },
  generatedAt: "2026-01-01T00:00:00Z",
};

describe("report exports", () => {
  it("validates and serializes report JSON deterministically without secrets", () => {
    const json = buildDeterministicReportJson(sampleReport);
    const parsed = JSON.parse(json) as InterviewReport;
    expect(parsed.schemaVersion).toBe("1.0.0");
    expect(parsed.hiringRecommendation).toBe("Hire");
    expect(json).not.toContain("sk-");
  });

  it("formats markdown transcript cleanly", () => {
    const session: InterviewSessionState = {
      id: "sess-1",
      title: "Backend Engineer",
      status: "completed",
      jdRawText: "Backend role",
      jdSourceType: "text",
      currentStageIndex: 0,
      currentDifficulty: "intermediate",
      turns: [
        {
          id: "t1",
          turnIndex: 1,
          stageId: "stage-1",
          role: "interviewer",
          content: "Explain CAP theorem.",
          createdAt: "2026-01-01T00:00:00Z",
        },
      ],
      followUpStreak: 0,
      competencyCoverage: [],
      modelHistory: [],
      updatedAt: "2026-01-01T00:00:00Z",
    };
    const md = buildTranscriptMarkdown(session);
    expect(md).toContain("# Mocklith Interview Transcript — Backend Engineer");
    expect(md).toContain("Explain CAP theorem.");
  });
});
