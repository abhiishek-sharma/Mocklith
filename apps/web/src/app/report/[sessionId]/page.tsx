"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileJson,
  FileText,
  Loader2,
  Sparkles,
} from "lucide-react";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { Alert, Progress } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getReportBySessionId, getSession } from "@/lib/db/dexie";
import {
  buildDeterministicReportJson,
  buildTranscriptMarkdown,
  downloadReportPdf,
} from "@/lib/exports";
import { emitOperationalTelemetry } from "@/lib/telemetry";
import { downloadFile } from "@/lib/utils";
import { Select } from "@/components/ui/input";
import { useAppStore } from "@/stores/app-store";
import { generateInterviewReport } from "@/lib/interview-report";
import { AssessmentWait } from "@/components/ui/assessment-wait";
import { AnswerRecap } from "@/components/interview/answer-recap";
import { QuillMascot } from "@/components/QuillMascot";
import type { InterviewReport, InterviewSessionState } from "@/types/mocklith";

export default function InterviewReportPage() {
  const params = useParams<{ sessionId: string }>();
  const sessionId = params.sessionId;
  const { providerConfigs, preferences, upsertReport, removeSession } = useAppStore();

  const [session, setSession] = useState<InterviewSessionState | null>(null);
  const [report, setReport] = useState<InterviewReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unsaved, setUnsaved] = useState(false);

  const [chosenConfigId, setChosenConfigId] = useState<string | null>(null);

  const enabledConfigs = providerConfigs.filter((c) => c.enabled);
  // The interview's own model, unless it was removed since.
  const configId = chosenConfigId
    ?? enabledConfigs.find((config) => config.id === session?.activeProviderConfigId)?.id ?? "";

  useEffect(() => {
    let active = true;
    async function load() {
      const [sess, rep] = await Promise.all([
        getSession(sessionId),
        getReportBySessionId(sessionId),
      ]);
      if (!active) return;
      setSession(sess ?? null);
      setReport(rep ?? null);
      setLoading(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, [sessionId]);

  async function handleGenerateReport() {
    if (!session) return;
    setError(null);
    setGenerating(true);
    try {
      const { report: mapped, latencyMs } = await generateInterviewReport(session, enabledConfigs, configId, preferences.allowProviderFallback);

      setReport(mapped);
      if (preferences.saveHistory) {
        await upsertReport(mapped);
      } else {
        // With history off, a finished interview is not kept once its report exists.
        await removeSession(session.id);
        setUnsaved(true);
      }
      void emitOperationalTelemetry(preferences.telemetryConsent, {
        eventType: "report_generated",
        providerId: mapped.generatedBy.providerId,
        model: mapped.generatedBy.model,
        feature: "evaluation_report",
        latencyMs: latencyMs,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate report");
    } finally {
      setGenerating(false);
    }
  }

  function runExport(action: () => void) {
    setError(null);
    try {
      action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "The report could not be exported.");
    }
  }

  function handleExportJson() {
    if (!report) return;
    downloadFile(
      `mocklith-report-${report.sessionId.slice(0, 8)}.json`,
      buildDeterministicReportJson(report),
      "application/json",
    );
  }

  function handleExportTranscript() {
    if (!session) return;
    downloadFile(
      `mocklith-transcript-${session.id.slice(0, 8)}.md`,
      buildTranscriptMarkdown(session),
      "text/markdown",
    );
  }

  if (loading) {
    return (
      <WorkspacePage title="Interview Report">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading evaluation report...
        </div>
      </WorkspacePage>
    );
  }

  if (!session) {
    return (
      <WorkspacePage title="Report Not Found">
        <Alert variant="error">
          This interview is not saved in this browser. It may have been deleted, or done on another device.{" "}
          <Link href="/dashboard" className="underline">
            Return to Dashboard
          </Link>
        </Alert>
      </WorkspacePage>
    );
  }

  const badgeVariant =
    report?.hiringRecommendation === "Strong Hire" || report?.hiringRecommendation === "Hire"
      ? "success"
      : report?.hiringRecommendation === "Borderline"
        ? "warning"
        : "destructive";

  return (
    <WorkspacePage
      title={`Report: ${session.title}`}
      subtitle="Your scores, feedback on each answer, and what to practice next."
      actions={
        report && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => runExport(() => downloadReportPdf(report))}>
              <Download className="h-4 w-4" />
              Export PDF
            </Button>
            <Button variant="outline" size="sm" onClick={() => runExport(handleExportJson)}>
              <FileJson className="h-4 w-4" />
              Export JSON
            </Button>
            <Button variant="outline" size="sm" onClick={() => runExport(handleExportTranscript)}>
              <FileText className="h-4 w-4" />
              Transcript
            </Button>
          </div>
        )
      }
    >
      <div className="space-y-6">
        <QuillMascot mood={generating ? "thinking" : report ? "encouraging" : "idle"}
          message={generating ? "I’m reviewing your answers and the evidence behind each score." : "Start with one piece of feedback, then try the question again."} />
        {error && <Alert variant="error">{error}</Alert>}
        {unsaved && (
          <Alert variant="warning">
            Interview history is off, so this report is only on this page. Export it before you leave.
          </Alert>
        )}

        {!report ? (
          <Card>
            <CardHeader>
              <CardTitle>Generate Post-Interview Evaluation</CardTitle>
              <CardDescription>
                Analyze all {session.turns.filter((t) => t.role === "candidate").length} responses
                against the skills this interview was planned around.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {enabledConfigs.length > 1 && (
                <label className="block max-w-sm space-y-1 text-xs font-medium text-slate-700">
                  <span>AI model for the report</span>
                  <Select value={configId} disabled={generating} onChange={(event) => setChosenConfigId(event.target.value)}>
                    <option value="">Choose automatically</option>
                    {enabledConfigs.map((config) => (
                      <option key={config.id} value={config.id}>{config.name} · {config.selectedModel}</option>
                    ))}
                  </Select>
                </label>
              )}
              <Button
                variant="primary"
                disabled={generating}
                onClick={() => void handleGenerateReport()}
              >
                {generating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Generating Detailed Evaluation...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate Evaluation Report
                  </>
                )}
              </Button>
              {generating && <AssessmentWait />}
              <AnswerRecap turns={session.turns} />
            </CardContent>
          </Card>
        ) : (
          <>
            <Alert variant="info" className="flex items-center gap-2 text-xs">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{report.simulatedAssessmentNotice}</span>
            </Alert>

            {/* Top Score Cards */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
              <Card className="border-brand bg-brand text-white">
                <CardHeader className="pb-2">
                  <CardDescription className="text-slate-300">Overall Score</CardDescription>
                  <CardTitle className="text-2xl text-white tabular-nums sm:text-3xl">{report.overallScore}/100</CardTitle>
                </CardHeader>
                <CardContent>
                  <Progress value={report.overallScore} className="bg-white/15" barClassName="bg-white" />
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Technical Score</CardDescription>
                  <CardTitle className="text-2xl tabular-nums sm:text-3xl">{report.technicalScore}/100</CardTitle>
                </CardHeader>
                <CardContent>
                  <Progress value={report.technicalScore} />
                </CardContent>
              </Card>

              <Card className="col-span-2 sm:col-span-1">
                <CardHeader className="pb-2">
                  <CardDescription>Simulated Recommendation</CardDescription>
                  <div className="pt-1">
                    <Badge variant={badgeVariant} className="text-sm px-3 py-1">
                      {report.hiringRecommendation}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="text-xs text-slate-500">
                  {report.jobReadinessAssessment}
                </CardContent>
              </Card>
            </div>

            {/* Competency Breakdown */}
            <Card>
              <CardHeader>
                <CardTitle>Competency Breakdown</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {report.competencyScores.map((c) => (
                  <div key={c.competency} className="space-y-1.5 border-b border-slate-100 pb-3 last:border-0">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                      <span className="font-semibold text-slate-900">{c.competency}</span>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{c.evidenceLevel}</Badge>
                        <span className="font-semibold">{c.score}/100</span>
                      </div>
                    </div>
                    <Progress value={c.score} />
                    <p className="text-xs text-slate-600">{c.summary}</p>
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Written Communication & Problem Solving */}
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Problem-Solving Evaluation</CardTitle>
                </CardHeader>
                <CardContent className="text-sm leading-6 text-slate-700">
                  {report.problemSolvingEvaluation}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Written Communication Evaluation</CardTitle>
                  <CardDescription>Evaluated strictly on written responses.</CardDescription>
                </CardHeader>
                <CardContent className="text-sm leading-6 text-slate-700">
                  {report.writtenCommunicationEvaluation}
                </CardContent>
              </Card>
            </div>

            {/* Strengths / Weaknesses / Gaps / Recommendations */}
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Strengths</CardTitle>
                </CardHeader>
                <CardContent>
                  {report.strengths.length === 0 && (
                    <p className="text-sm text-slate-600">None noted in this session.</p>
                  )}
                  <ul className="space-y-1.5 text-sm text-slate-700">
                    {report.strengths.map((s, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-1 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                        <span>{s}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Weaknesses, Knowledge Gaps & Recommendations</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm text-slate-700">
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500">Weaknesses & Gaps</p>
                    <ul className="mt-1 list-disc pl-5 space-y-1">
                      {[...report.weaknesses, ...report.knowledgeGaps].map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500">Next Steps</p>
                    <ul className="mt-1 list-disc pl-5 space-y-1">
                      {report.recommendations.map((rec, i) => (
                        <li key={i}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Question-level Analysis */}
            <Card>
              <CardHeader>
                <CardTitle>Question-Level Breakdown ({report.questionEvaluations.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {report.questionEvaluations.map((qe, idx) => (
                  <div key={qe.questionId || idx} className="rounded-xl border border-slate-200 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-slate-900">
                        Q{idx + 1}: {qe.question}
                      </span>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{qe.competencyAssessed}</Badge>
                        <Badge variant={qe.scored === false ? "outline" : qe.score >= 70 ? "success" : "warning"}>
                          {qe.scored === false ? "Not scored" : `${qe.score}/100`}
                        </Badge>
                      </div>
                    </div>
                    <p className="whitespace-pre-wrap break-words rounded bg-slate-50 p-2.5 text-xs text-slate-700">
                      <strong>Your Response:</strong> {qe.candidateResponse}
                    </p>
                    <p className="text-xs text-slate-700">
                      <strong>Evaluation:</strong> {qe.evaluation}
                    </p>
                    {qe.correctElements.length > 0 && (
                      <p className="text-xs text-emerald-700">
                        <strong>Correct Elements:</strong> {qe.correctElements.join("; ")}
                      </p>
                    )}
                    {qe.missingConcepts.length > 0 && (
                      <p className="text-xs text-amber-800">
                        <strong>Missing Concepts:</strong> {qe.missingConcepts.join("; ")}
                      </p>
                    )}
                    {qe.incorrectClaims.length > 0 && (
                      <p className="text-xs text-red-700">
                        <strong>Incorrect Claims:</strong> {qe.incorrectClaims.join("; ")}
                      </p>
                    )}
                    <p className="text-xs text-slate-700">
                      <strong>Ideal Answer:</strong> {qe.idealAnswer}
                    </p>
                    <p className="text-xs text-brand">
                      <strong>Improvement Guidance:</strong> {qe.improvementGuidance}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </WorkspacePage>
  );
}
