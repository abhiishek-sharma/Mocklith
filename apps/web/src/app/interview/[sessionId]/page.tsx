"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Code2,
  Loader2,
  PauseCircle,
  Play,
  Send,
  StopCircle,
} from "lucide-react";
import { CodingWorkspace } from "@/components/interview/coding-workspace";
import { InterviewerFigurine } from "@/components/interview/interviewer-figurine";
import { AppShell } from "@/components/layout/app-shell";
import { Alert, Progress } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/input";
import { API_BASE_URL } from "@/lib/api-client";
import { getSession } from "@/lib/db/dexie";
import { toRuntimeProviderPayload } from "@/lib/mappers";
import { mapSessionToApiPayload, mergeApiStateIntoSession } from "@/lib/session-mapper";
import { emitOperationalTelemetry } from "@/lib/telemetry";
import { useAppStore } from "@/stores/app-store";
import type { CodingLanguage, InterviewSessionState } from "@/types/mocklith";

export default function InterviewRoomPage() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const sessionId = params.sessionId;
  const { providerConfigs, preferences, upsertSession } = useAppStore();

  const [session, setSession] = useState<InterviewSessionState | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [streamingPreview, setStreamingPreview] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [activeConfigId, setActiveConfigId] = useState<string>("");
  const [showCodingPanel, setShowCodingPanel] = useState(false);
  const [pendingCodeSubmission, setPendingCodeSubmission] = useState<{
    language: CodingLanguage;
    code: string;
    stdout?: string;
    stderr?: string;
    passedTests?: number;
    totalTests?: number;
  } | null>(null);

  const enabledConfigs = providerConfigs.filter((c) => c.enabled);

  useEffect(() => {
    let active = true;
    async function load() {
      const found = await getSession(sessionId);
      if (!active) return;
      if (found) {
        setSession(found);
        setActiveConfigId(found.activeProviderConfigId || "");
        if (found.activeCodingTask) {
          setShowCodingPanel(true);
        }
      }
      setLoadingSession(false);
    }
    void load();
    return () => {
      active = false;
    };
  }, [sessionId]);

  const persistSession = useCallback(
    async (next: InterviewSessionState) => {
      setSession(next);
      await upsertSession(next);
    },
    [upsertSession],
  );

  async function handleStartInterview() {
    if (!session || enabledConfigs.length === 0) {
      setError("Please configure an active AI provider before starting.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      const resp = await fetch(`${API_BASE_URL}/api/v1/interview/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          state: mapSessionToApiPayload(session),
          provider_configs: enabledConfigs.map(toRuntimeProviderPayload),
          preferred_config_id: activeConfigId || undefined,
          allow_fallback: preferences.allowProviderFallback,
        }),
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body.detail || `Failed to start interview (${resp.status})`);
      }
      const data = await resp.json();
      const updated = mergeApiStateIntoSession(session, data.state, data.meta);
      await persistSession(updated);
      void emitOperationalTelemetry(preferences.telemetryConsent, {
        eventType: "interview_started",
        providerId: data.meta?.provider_id,
        model: data.meta?.model,
        feature: updated.interviewPlan?.interviewType ?? "mixed",
      });
      if (updated.activeCodingTask) {
        setShowCodingPanel(true);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not start interview";
      setError(msg);
      await persistSession({ ...session, status: "error_recoverable", lastError: msg });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSendAnswer(endEarly = false, skipQuestion = false) {
    if (!session || submitting) return;
    if (!endEarly && !skipQuestion && !answerText.trim() && !pendingCodeSubmission) {
      setError("Please enter your response before submitting.");
      return;
    }
    if (!skipQuestion && enabledConfigs.length === 0) {
      setError("No enabled AI provider found. Add or enable one in AI Providers.");
      return;
    }

    setError(null);
    setSubmitting(true);
    setStreamingPreview("");

    const payloadState = mapSessionToApiPayload(session);
    const effectiveAnswer =
      answerText.trim() ||
      (endEarly
        ? "Please conclude the interview and evaluate the responses provided so far."
        : "Submitted coding solution.");

    try {
      const resp = await fetch(`${API_BASE_URL}/api/v1/interview/turn/stream`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          state: payloadState,
          candidate_answer: skipQuestion ? "" : effectiveAnswer,
          skip_question: skipQuestion,
          code_submission: !skipQuestion && pendingCodeSubmission
            ? {
                language: pendingCodeSubmission.language,
                code: pendingCodeSubmission.code,
                stdout: pendingCodeSubmission.stdout ?? "",
                stderr: pendingCodeSubmission.stderr ?? "",
                passed_tests: pendingCodeSubmission.passedTests ?? 0,
                total_tests: pendingCodeSubmission.totalTests ?? 0,
              }
            : null,
          end_early: endEarly,
          provider_configs: enabledConfigs.map(toRuntimeProviderPayload),
          preferred_config_id: activeConfigId || undefined,
          allow_fallback: preferences.allowProviderFallback,
        }),
      });

      if (!resp.ok || !resp.body) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body.detail || `Turn request failed (${resp.status})`);
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let currentEvent = "message";
      let updatedFromStream: InterviewSessionState | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const rawLine of lines) {
          const line = rawLine.trimEnd();
          if (line.startsWith("event:")) {
            currentEvent = line.slice(6).trim();
          } else if (line.startsWith("data:")) {
            const dataStr = line.slice(5).trim();
            if (!dataStr) continue;
            if (currentEvent === "token") {
              const parsed = JSON.parse(dataStr) as { text: string };
              setStreamingPreview((prev) => prev + parsed.text);
            } else if (currentEvent === "state") {
              const parsed = JSON.parse(dataStr);
              updatedFromStream = mergeApiStateIntoSession(session, parsed.state, parsed.meta);
            } else if (currentEvent === "error") {
              const parsed = JSON.parse(dataStr) as { detail: string };
              throw new Error(parsed.detail || "Provider stream failed");
            }
          }
        }
      }

      if (!updatedFromStream) throw new Error("The interview response ended before the next question arrived.");
      setStreamingPreview("");
      await persistSession(updatedFromStream);
      if (updatedFromStream.status === "completed") {
        const startedMs = updatedFromStream.startedAt
          ? new Date(updatedFromStream.startedAt).getTime()
          : Date.now();
        const durationSeconds = Math.max(1, Math.round((Date.now() - startedMs) / 1000));
        const lastModel = updatedFromStream.modelHistory.at(-1);
        void emitOperationalTelemetry(preferences.telemetryConsent, {
          eventType: "interview_completed",
          providerId: lastModel?.providerId,
          model: lastModel?.model,
          feature: updatedFromStream.interviewPlan?.interviewType ?? "mixed",
          durationSeconds,
        });
      }
      setAnswerText("");
      setPendingCodeSubmission(null);
      setShowCodingPanel(Boolean(updatedFromStream.activeCodingTask));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to process interview turn";
      setError(msg);
      setStreamingPreview("");
      await persistSession({ ...session, status: "error_recoverable", lastError: msg });
      void emitOperationalTelemetry(preferences.telemetryConsent, {
        eventType: "interview_interrupted",
        status: "error",
        errorCategory: msg.includes("quota") ? "quota" : "provider_error",
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePauseSession() {
    if (!session) return;
    await persistSession({ ...session, status: "paused" });
    router.push("/dashboard");
  }

  if (loadingSession) {
    return (
      <AppShell title="Interview Room">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading interview session from IndexedDB...
        </div>
      </AppShell>
    );
  }

  if (!session) {
    return (
      <AppShell title="Session Not Found">
        <Alert variant="error">
          This interview session was not found in local IndexedDB storage.{" "}
          <Link href="/dashboard" className="underline">
            Return to Dashboard
          </Link>
        </Alert>
      </AppShell>
    );
  }

  const plan = session.interviewPlan;
  const currentStage = plan?.stages[session.currentStageIndex];
  const readyToBegin = session.status === "ready" || session.status === "draft";
  const assessedCount = session.competencyCoverage.filter((c) => c.assessedCount > 0).length;
  const coveragePct = session.competencyCoverage.length
    ? Math.round((assessedCount / session.competencyCoverage.length) * 100)
    : 0;

  return (
    <AppShell
      title={session.title}
      subtitle={
        currentStage
          ? `Stage ${session.currentStageIndex + 1} of ${plan?.stages.length ?? 1}: ${currentStage.title}`
          : "Adaptive Interview Room"
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Select
            aria-label="Active AI provider"
            className="w-56"
            disabled={submitting}
            value={activeConfigId}
            onChange={(e) => {
              const id = e.target.value;
              setActiveConfigId(id);
              void persistSession({ ...session, activeProviderConfigId: id });
            }}
          >
            <option value="">Auto Select Model</option>
            {enabledConfigs.map((cfg) => (
              <option key={cfg.id} value={cfg.id}>
                {cfg.name} · {cfg.selectedModel}
              </option>
            ))}
          </Select>

          {session.status === "in_progress" && (
            <>
              <Button variant="outline" size="sm" disabled={submitting} onClick={() => void handlePauseSession()}>
                <PauseCircle className="h-4 w-4" />
                Save & Pause
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => void handleSendAnswer(true)}
              >
                <StopCircle className="h-4 w-4" />
                End & Evaluate
              </Button>
            </>
          )}
        </div>
      }
    >
      <div className="grid grid-cols-[minmax(0,1fr)_3.5rem] items-start gap-2 sm:grid-cols-[minmax(0,1fr)_10rem] sm:gap-4 xl:grid-cols-[minmax(0,1fr)_17rem] xl:gap-6">
        {/* Main Conversation & Coding Column */}
        <div className="min-w-0 space-y-4">
          {error && (
            <Alert variant="error" className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="text-xs">
                <p className="font-semibold">Provider interruption — session preserved locally</p>
                <p className="mt-0.5">{error}</p>
                <p className="mt-1 opacity-85">
                  Your unsent answer and interview history are intact. Retry or switch your active
                  provider above.
                </p>
              </div>
            </Alert>
          )}

          {readyToBegin && (
            <Card>
              <CardContent className="pt-5">
                <Button
                  variant="primary"
                  className="h-auto min-h-9 max-w-full whitespace-normal"
                  disabled={submitting}
                  onClick={() => void handleStartInterview()}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 shrink-0 motion-safe:animate-spin" />
                      Preparing question…
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 shrink-0" />
                      Begin Interview
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          )}

          {/* Transcript */}
          <Card hidden={readyToBegin && session.turns.length === 0}>
            <CardHeader className="items-start gap-3 space-y-0 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Interview Transcript</CardTitle>
                <CardDescription>
                  Difficulty: <strong className="capitalize">{session.currentDifficulty}</strong>
                  {session.currentCompetency && ` · Focus: ${session.currentCompetency}`}
                </CardDescription>
              </div>
              {session.activeCodingTask && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setShowCodingPanel((prev) => !prev)}
                >
                  <Code2 className="h-4 w-4" />
                  {showCodingPanel ? "Hide Coding Workspace" : "Open Coding Workspace"}
                </Button>
              )}
            </CardHeader>
            <CardContent className="divide-y divide-slate-200 py-0">
              {session.turns.map((turn) => (
                <div
                  key={turn.id}
                  className="py-4 text-sm text-slate-900"
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={turn.role === "interviewer" ? "font-semibold text-brand" : "font-semibold text-slate-700"}>
                      {turn.role === "interviewer" ? "Quill" : "You"}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {turn.competency && <Badge variant="outline">{turn.competency}</Badge>}
                      {turn.questionType === "follow_up" && (
                        <Badge variant="warning">Follow-up</Badge>
                      )}
                      {turn.modelUsed && (
                        <span className="text-[11px] text-slate-500">{turn.modelUsed}</span>
                      )}
                    </div>
                  </div>
                  <p className="max-w-[75ch] whitespace-pre-wrap leading-6">{turn.content}</p>
                  {turn.codeSubmission && (
                    <div className="mt-2 rounded-lg border border-slate-200 bg-white p-2 text-xs">
                      <span className="font-medium">
                        Code attached ({turn.codeSubmission.language})
                      </span>{" "}
                      · Passed {turn.codeSubmission.passedTests ?? 0}/
                      {turn.codeSubmission.totalTests ?? 0} tests
                    </div>
                  )}
                </div>
              ))}

              {streamingPreview && (
                <div className="py-4 text-sm text-slate-900">
                  <div className="mb-1.5 text-xs font-semibold text-brand">
                    Quill
                  </div>
                  <p className="max-w-[75ch] whitespace-pre-wrap leading-6">{streamingPreview}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Integrated Monaco Coding Workspace */}
          {showCodingPanel && session.activeCodingTask && (
            <CodingWorkspace
              key={session.activeCodingTask.id}
              task={session.activeCodingTask}
              defaultLanguage={preferences.defaultCodingLanguage}
              onAttachSolution={(submission) => setPendingCodeSubmission(submission)}
            />
          )}

          {/* Answer Box or Completion CTA */}
          {session.status === "completed" ? (
            <Alert variant="success" className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-2.5">
                <Award className="h-5 w-5 text-emerald-700" />
                <div>
                  <p className="font-semibold">Interview Completed</p>
                </div>
              </div>
              <Link
                href="/coach"
                className="inline-flex h-9 items-center rounded-lg border border-emerald-700 px-4 text-xs font-medium text-emerald-900"
              >
                Practise with the coach
              </Link>
              <Link
                href={`/report/${session.id}`}
                className="inline-flex h-9 items-center rounded-lg bg-emerald-700 px-4 text-xs font-medium text-white hover:bg-emerald-800"
              >
                Generate & View Evaluation Report
              </Link>
            </Alert>
          ) : !readyToBegin ? (
            <Card>
              <CardContent className="space-y-3 pt-5">
                <label className="block text-xs font-medium text-slate-700" htmlFor="candidateAns">
                  Your Response
                </label>
                <Textarea
                  id="candidateAns"
                  rows={5}
                  value={answerText}
                  onChange={(e) => setAnswerText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !submitting) {
                      e.preventDefault();
                      void handleSendAnswer(false);
                    }
                  }}
                  placeholder="Type your answer"
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Button variant="ghost" disabled={submitting} onClick={() => void handleSendAnswer(false, true)}>
                    Skip question
                  </Button>
                  <Button
                    variant="primary"
                    disabled={submitting}
                    onClick={() => void handleSendAnswer(false)}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Analyzing & Responding...
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        Submit Answer
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>

        {/* Competency Coverage Sidebar */}
        <aside className="sticky top-16 space-y-3 self-start lg:top-6">
          <InterviewerFigurine status={session.status} working={submitting} streaming={Boolean(streamingPreview)} />
          <Card className="hidden xl:block">
            <CardHeader>
              <CardTitle>Competency Coverage</CardTitle>
              <CardDescription>
                {assessedCount}/{session.competencyCoverage.length} competencies assessed ({coveragePct}
                %)
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Progress value={coveragePct} />
              <div className="max-h-[38vh] space-y-2 overflow-y-auto pt-2">
                {session.competencyCoverage.map((item) => (
                  <div
                    key={item.competency}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <CheckCircle2
                        className={`h-3.5 w-3.5 shrink-0 ${
                          item.assessedCount > 0 ? "text-emerald-600" : "text-slate-300"
                        }`}
                      />
                      <span className="truncate font-medium text-slate-800">{item.competency}</span>
                    </div>
                    <Badge
                      variant={
                        item.evidenceStrength === "strong"
                          ? "success"
                          : item.evidenceStrength === "partial"
                            ? "primary"
                            : item.evidenceStrength === "weak"
                              ? "warning"
                              : "outline"
                      }
                    >
                      {item.evidenceStrength}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>
    </AppShell>
  );
}
