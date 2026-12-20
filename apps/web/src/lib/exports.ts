import { jsPDF } from "jspdf";
import { z } from "zod";
import type { InterviewReport, InterviewSessionState } from "@/types/mocklith";

export const reportExportSchema = z.object({
  schemaVersion: z.literal("1.0.0"),
  id: z.string().min(1),
  sessionId: z.string().min(1),
  simulatedAssessmentNotice: z.string().min(1),
  roleTitle: z.string().min(1),
  overallScore: z.number().min(0).max(100),
  technicalScore: z.number().min(0).max(100),
  hiringRecommendation: z.enum(["Strong Hire", "Hire", "Borderline", "Not Recommended"]),
  competencyScores: z.array(
    z.object({
      competency: z.string(),
      score: z.number().min(0).max(100),
      evidenceLevel: z.string(),
      summary: z.string(),
    }),
  ),
  questionEvaluations: z.array(
    z.object({
      questionId: z.string(),
      question: z.string(),
      candidateResponse: z.string(),
      competencyAssessed: z.string(),
      score: z.number().min(0).max(100),
      evaluation: z.string(),
      correctElements: z.array(z.string()),
      missingConcepts: z.array(z.string()),
      incorrectClaims: z.array(z.string()),
      idealAnswer: z.string(),
      improvementGuidance: z.string(),
    }),
  ),
});

export function buildDeterministicReportJson(report: InterviewReport): string {
  const validated = reportExportSchema.safeParse(report);
  if (!validated.success) {
    throw new Error("Report export failed schema validation.");
  }
  return JSON.stringify(report, null, 2);
}

export function buildTranscriptMarkdown(session: InterviewSessionState): string {
  const lines: string[] = [
    `# Mocklith Interview Transcript — ${session.title}`,
    `Session ID: ${session.id}`,
    `Status: ${session.status}`,
    `Generated: ${new Date().toISOString()}`,
    "",
    "---",
    "",
  ];

  for (const turn of session.turns) {
    const speaker = turn.role === "interviewer" ? "Interviewer" : "Candidate";
    const meta = [turn.competency, turn.questionType, turn.difficulty].filter(Boolean).join(" · ");
    lines.push(`### Turn ${turn.turnIndex}: ${speaker}${meta ? ` (${meta})` : ""}`);
    lines.push(turn.content);
    if (turn.codeSubmission) {
      lines.push("");
      lines.push(
        `**Attached Code (${turn.codeSubmission.language})** — Passed ${turn.codeSubmission.passedTests ?? 0}/${turn.codeSubmission.totalTests ?? 0} tests`,
      );
      lines.push("```" + turn.codeSubmission.language);
      lines.push(turn.codeSubmission.code);
      lines.push("```");
    }
    lines.push("");
  }
  return lines.join("\n");
}

export function downloadReportPdf(report: InterviewReport): void {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 44;
  const maxWidth = pageWidth - margin * 2;
  let y = 50;

  const addWrapped = (text: string, fontSize = 10, bold = false, spacing = 14) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(fontSize);
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    for (const line of lines) {
      if (y > 780) {
        doc.addPage();
        y = 50;
      }
      doc.text(line, margin, y);
      y += spacing;
    }
  };

  addWrapped("Mocklith — Interview Evaluation Report", 16, true, 22);
  addWrapped(report.simulatedAssessmentNotice, 9, false, 14);
  y += 6;
  addWrapped(`Role: ${report.roleTitle}`, 12, true, 16);
  addWrapped(
    `Overall Score: ${report.overallScore}/100  |  Technical Score: ${report.technicalScore}/100  |  Recommendation: ${report.hiringRecommendation}`,
    11,
    true,
    18,
  );
  y += 6;

  addWrapped("Problem Solving Evaluation", 12, true, 16);
  addWrapped(report.problemSolvingEvaluation, 10, false, 14);
  y += 4;
  addWrapped("Written Communication Evaluation", 12, true, 16);
  addWrapped(report.writtenCommunicationEvaluation, 10, false, 14);
  y += 6;

  addWrapped("Competency Scores", 12, true, 16);
  for (const c of report.competencyScores) {
    addWrapped(`• ${c.competency}: ${c.score}/100 (${c.evidenceLevel}) — ${c.summary}`, 10, false, 14);
  }
  y += 6;

  addWrapped("Strengths", 12, true, 16);
  for (const s of report.strengths) addWrapped(`• ${s}`, 10, false, 14);
  y += 4;
  addWrapped("Weaknesses & Knowledge Gaps", 12, true, 16);
  for (const g of [...report.weaknesses, ...report.knowledgeGaps]) {
    addWrapped(`• ${g}`, 10, false, 14);
  }
  y += 4;
  addWrapped("Recommendations", 12, true, 16);
  for (const r of report.recommendations) addWrapped(`• ${r}`, 10, false, 14);
  y += 8;

  addWrapped("Question-Level Analysis", 12, true, 16);
  for (const [idx, qe] of report.questionEvaluations.entries()) {
    addWrapped(`Q${idx + 1} [${qe.competencyAssessed} · ${qe.score}/100]: ${qe.question}`, 10, true, 14);
    addWrapped(`Response: ${qe.candidateResponse}`, 9, false, 13);
    addWrapped(`Evaluation: ${qe.evaluation}`, 9, false, 13);
    if (qe.missingConcepts.length > 0) {
      addWrapped(`Missing concepts: ${qe.missingConcepts.join(", ")}`, 9, false, 13);
    }
    addWrapped(`Ideal answer: ${qe.idealAnswer}`, 9, false, 13);
    y += 6;
  }

  doc.save(`mocklith-report-${report.sessionId.slice(0, 8)}.pdf`);
}
