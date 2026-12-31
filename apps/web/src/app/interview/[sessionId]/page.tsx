"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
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
import {
  type CodeSubmission,
  CodingWorkspace,
  starterCode,
} from "@/components/interview/coding-workspace";
import { QuillMascot } from "@/components/QuillMascot";
import { GraniteOption, useGranite } from "@/components/interview/granite-option";
import { PilotFeedback } from "@/components/interview/pilot-feedback";
import { FeedbackDrawer } from "@/components/interview/feedback-drawer";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { Alert, Progress } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/input";
import { apiFetch, postJson, readApiError, toJson } from "@/lib/api-client";
import { getSession, saveSessionDraft } from "@/lib/db/dexie";
import { generateInterviewReport } from "@/lib/interview-report";
import { toRuntimeProviderPayload } from "@/lib/mappers";
import { mapSessionToApiPayload, mergeApiStateIntoSession } from "@/lib/session-mapper";
import { emitOperationalTelemetry } from "@/lib/telemetry";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import type { InterviewDraft, InterviewReport, InterviewSessionState } from "@/types/mocklith";

const MAX_ANSWER_LENGTH = 25000;
const EMPTY_DRAFT: InterviewDraft = { answer: "" };
const HINTS = [
  ["Approach", "Start with the approach you would choose and the reason you’d choose it."],
  ["Trade-offs", "Name one trade-off or edge case, then explain how you would handle it."],
  ["Example", "Use a concrete example. Walk through the input, your decision, and the result."],
] as const;

function describeTests(submission: { passedTests?: number; totalTests?: number }): string {
  return submission.totalTests
    ? `Passed ${submission.passedTests ?? 0}/${submission.totalTests} tests`
    : "Tests not run";
}

/** Code the candidate wrote for this task that is neither attached nor already sent. */
function hasUnsentCode(session: InterviewSessionState, draft: InterviewDraft): boolean {
  const task = session.activeCodingTask;
  const code = draft.language && draft.code?.[draft.language];
  if (!task || !draft.language || !code?.trim() || code === starterCode(task, draft.language)) {
    return false;
  }
  return !session.turns.some((turn) => turn.codeSubmission?.code === code);
}

const leavingDraftKey = (sessionId: string) => `mocklith-draft-${sessionId}`;

/** Work typed in the last moment before a refresh, when the browser may cut off an IndexedDB write. */
function takeLeavingDraft(sessionId: string): InterviewDraft | null {
  const kept = sessionStorage.getItem(leavingDraftKey(sessionId));
  sessionStorage.removeItem(leavingDraftKey(sessionId));
  return kept ? (JSON.parse(kept) as InterviewDraft) : null;
}

export default function InterviewRoomPage() {
  const params = useParams<{ sessionId: string }>();
  const router = useRouter();
  const sessionId = params.sessionId;
  const { providerConfigs, preferences, upsertSession, reports, upsertReport, removeSession } = useAppStore();

  const [session, setSession] = useState<InterviewSessionState | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [streamingPreview, setStreamingPreview] = useState("");
  const [answerText, setAnswerText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmedWithoutCode, setConfirmedWithoutCode] = useState(false);
  const [activeConfigId, setActiveConfigId] = useState<string>("");
  const [showCodingPanel, setShowCodingPanel] = useState(false);
  const [pendingCodeSubmission, setPendingCodeSubmission] = useState<CodeSubmission | null>(null);
  const granite = useGranite(sessionId);
  const [typing, setTyping] = useState(false);
  const [runningCode, setRunningCode] = useState(false);
  const [hint, setHint] = useState<{ prompt: string; index: number }>();
  const [drawerReport, setDrawerReport] = useState<InterviewReport>();
  const typingTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(typingTimer.current), []);

  function markTyping() {
    setTyping(true);
    window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => setTyping(false), 900);
  }
  const draftRef = useRef<InterviewDraft>(EMPTY_DRAFT);
  const lastTurnRef = useRef<HTMLDivElement>(null);
  const draftTimer = useRef<number | undefined>(undefined);
  // The draft as last written to IndexedDB. Anything else is copied aside when the page closes.
  const savedDraftRef = useRef<InterviewDraft>(EMPTY_DRAFT);
  // The provider can be switched while a turn is being processed.
  const activeConfigIdRef = useRef("");

  const configured = providerConfigs.filter((c) => c.enabled);
  const enabledConfigs = granite.checked ? [] : configured;

  const saveDraft = useCallback(async () => {
    window.clearTimeout(draftTimer.current);
    const draft = draftRef.current;
    if (draft === savedDraftRef.current) return;
    await saveSessionDraft(sessionId, draft);
    savedDraftRef.current = draft;
  }, [sessionId]);

  useEffect(() => {
    let active = true;
    async function load() {
      const found = await getSession(sessionId);
      if (!active) return;
      if (found) {
        setSession(found);
        setActiveConfigId(found.activeProviderConfigId || "");
        activeConfigIdRef.current = found.activeProviderConfigId || "";
        savedDraftRef.current = found.draft ?? EMPTY_DRAFT;
        const leavingDraft = takeLeavingDraft(sessionId);
        draftRef.current = leavingDraft ?? savedDraftRef.current;
        if (leavingDraft) void saveDraft();
        setAnswerText(draftRef.current.answer);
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
  }, [saveDraft, sessionId]);

  const persistSession = useCallback(
    async (next: InterviewSessionState) => {
      window.clearTimeout(draftTimer.current);
      const saved = {
        ...next,
        draft: draftRef.current,
        activeProviderConfigId: activeConfigIdRef.current || undefined,
      };
      setSession(saved);
      await upsertSession(saved);
      savedDraftRef.current = saved.draft;
    },
    [upsertSession],
  );

  function updateDraft(patch: Partial<InterviewDraft>) {
    draftRef.current = { ...draftRef.current, ...patch };
    window.clearTimeout(draftTimer.current);
    draftTimer.current = window.setTimeout(() => void saveDraft(), 400);
  }

  useEffect(() => {
    function keepDraft() {
      if (draftRef.current === savedDraftRef.current) return;
      sessionStorage.setItem(leavingDraftKey(sessionId), JSON.stringify(draftRef.current));
    }
    // Coming back with the Back button restores the page as it was, so the copy is not needed.
    function dropCopy(event: PageTransitionEvent) {
      if (event.persisted) sessionStorage.removeItem(leavingDraftKey(sessionId));
    }
    window.addEventListener("pagehide", keepDraft);
    window.addEventListener("pageshow", dropCopy);
    return () => {
      window.removeEventListener("pagehide", keepDraft);
      window.removeEventListener("pageshow", dropCopy);
      void saveDraft();
    };
  }, [saveDraft, sessionId]);

  async function handleStartInterview() {
    if (!session) return;
    setNotice(null);
    setError(null);
    setSubmitting(true);
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const data = await postJson<any>(
        "/api/v1/interview/start",
        {
          state: mapSessionToApiPayload(session),
          provider_configs: enabledConfigs.map(toRuntimeProviderPayload),
          preferred_config_id: activeConfigId || undefined,
          allow_fallback: preferences.allowProviderFallback,
        },
        "Could not start the interview",
        undefined, AbortSignal.timeout(enabledConfigs.length ? 15000 : 5000),
      );
      const updated = mergeApiStateIntoSession(session, data.state, data.meta);
      await persistSession(updated);
      void emitOperationalTelemetry(preferences.telemetryConsent, {
        eventType: "interview_started",
        providerId: data.meta?.provider_id,
        model: data.meta?.model,
        latencyMs: data.meta?.latency_ms,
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
    const answer = answerText.trim();
    if (!endEarly && !skipQuestion && !answer && !pendingCodeSubmission) {
      setNotice("Please enter your response before submitting.");
      return;
    }
    if (!skipQuestion && answer.length > MAX_ANSWER_LENGTH) {
      setNotice(
        `Your response is ${answer.length.toLocaleString()} characters long. Shorten it to ${MAX_ANSWER_LENGTH.toLocaleString()} or fewer.`,
      );
      return;
    }
    if (endEarly && !answer && !pendingCodeSubmission && !session.turns.some((t) => t.role === "candidate")) {
      setNotice("Answer at least one question first, so there is something to evaluate.");
      return;
    }
    if (!skipQuestion && !pendingCodeSubmission && !confirmedWithoutCode && hasUnsentCode(session, draftRef.current)) {
      setConfirmedWithoutCode(true);
      setNotice("Your code is not attached yet. Attach it, or submit again to send only your written response.");
      return;
    }

    setNotice(null);
    setError(null);
    setSubmitting(true);
    setStreamingPreview("");

    const payloadState = mapSessionToApiPayload(session);
    const effectiveAnswer = answer || (pendingCodeSubmission ? "Submitted coding solution." : "");
    let errorCategory = "network";

    try {
      const stored = await getSession(session.id);
      if (stored && stored.turns.length > session.turns.length) {
        setSession(stored);
        setPendingCodeSubmission(null);
        setNotice("This interview moved on in another tab. Check the latest question before you answer.");
        return;
      }

      const resp = await apiFetch("/api/v1/interview/turn/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: toJson({
          state: payloadState,
          candidate_answer: skipQuestion ? "" : effectiveAnswer,
          cloud_followups: granite.status === "ready" && granite.checked && !enabledConfigs.length
            && !skipQuestion && !endEarly && !pendingCodeSubmission,
          skip_question: skipQuestion,
          code_submission: !skipQuestion && pendingCodeSubmission
            ? {
                language: pendingCodeSubmission.language,
                code: pendingCodeSubmission.code,
                stdout: pendingCodeSubmission.stdout,
                stderr: pendingCodeSubmission.stderr,
                passed_tests: pendingCodeSubmission.passedTests,
                total_tests: pendingCodeSubmission.totalTests,
              }
            : null,
          end_early: endEarly,
          provider_configs: enabledConfigs.map(toRuntimeProviderPayload),
          preferred_config_id: activeConfigId || undefined,
          allow_fallback: preferences.allowProviderFallback,
        }),
      });

      if (!resp.ok || !resp.body) {
        errorCategory = "bad_request";
        throw await readApiError(resp, "Your answer could not be sent");
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let currentEvent = "message";
      let updatedFromStream: InterviewSessionState | null = null;
      let latencyMs: number | undefined;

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
              latencyMs = parsed.meta?.latency_ms;
            } else if (currentEvent === "error") {
              const parsed = JSON.parse(dataStr) as { detail: string; category?: string };
              errorCategory = parsed.category ?? "unknown";
              throw new Error(parsed.detail || "Provider stream failed");
            }
          }
        }
      }

      if (!updatedFromStream) {
        throw new Error("The connection closed before the interviewer replied.");
      }
      setStreamingPreview("");
      const sameTask = updatedFromStream.activeCodingTask?.id === session.activeCodingTask?.id;
      draftRef.current = sameTask ? { ...draftRef.current, answer: "" } : EMPTY_DRAFT;
      setAnswerText("");
      setPendingCodeSubmission(null);
      setConfirmedWithoutCode(false);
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
          latencyMs,
        });
      }
      setShowCodingPanel(Boolean(updatedFromStream.activeCodingTask));
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to process interview turn";
      setError(msg);
      setStreamingPreview("");
      await persistSession({ ...session, status: "error_recoverable", lastError: msg });
      const usedConfig = enabledConfigs.find((config) => config.id === activeConfigId);
      void emitOperationalTelemetry(preferences.telemetryConsent, {
        eventType: "interview_interrupted",
        providerId: usedConfig?.providerId,
        model: usedConfig?.selectedModel,
        status: "error",
        errorCategory,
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

  // Bring the new question into view. A long transcript would otherwise hide it.
  const latest = session?.turns.at(-1);
  const lastTurnId = latest?.role === "interviewer" ? latest.id : undefined;
  const shownTurnRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!lastTurnId || lastTurnId === shownTurnRef.current) return;
    // "nearest" counts the area behind the sticky mobile composer as visible.
    // Align new prompts below the navbar, including the first question on phones.
    const phone = window.matchMedia("(max-width: 639px)").matches;
    if (phone || shownTurnRef.current) {
      lastTurnRef.current?.scrollIntoView({ block: phone ? "start" : "nearest" });
    }
    shownTurnRef.current = lastTurnId;
  }, [lastTurnId]);

  if (loadingSession) {
    return (
      <WorkspacePage title="Interview Room">
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-sm text-slate-500">
          Loading your interview…
        </div>
      </WorkspacePage>
    );
  }

  if (!session) {
    return (
      <WorkspacePage title="Session Not Found">
        <Alert variant="error">
          This interview is not saved in this browser. It may have been deleted, or started on another device.{" "}
          <Link href="/dashboard" className="underline">
            Return to Dashboard
          </Link>
        </Alert>
      </WorkspacePage>
    );
  }

  const plan = session.interviewPlan;
  const currentStage = plan?.stages[session.currentStageIndex];
  const readyToBegin = session.turns.length === 0 && session.status !== "completed";
  // Which model asked only matters once there is more than one.
  const severalModels = new Set(session.turns.map((turn) => turn.modelUsed).filter(Boolean)).size > 1;
  const underWay = !readyToBegin && session.status !== "completed";
  const assessedCount = session.competencyCoverage.filter((c) => c.assessedCount > 0).length;
  const coveragePct = session.competencyCoverage.length
    ? Math.round((assessedCount / session.competencyCoverage.length) * 100)
    : 0;

  const completed = session.status === "completed";
  const report = drawerReport?.sessionId === session.id ? drawerReport : reports.find((item) => item.sessionId === session.id);
  const latestAnswer = [...session.turns].reverse().find(({ role }) => role === "candidate");
  const previousAnswer = latestAnswer?.evaluationSnapshot;
  const strong = (previousAnswer?.scoreHint ?? 0) >= 85;
  const prompt = session.currentQuestion ?? session.turns[session.turns.length - 1]?.id ?? "";
  const activeHint = hint?.prompt === prompt ? hint.index : null;
  const busy = submitting || runningCode || typing;
  const stageTotal = Math.max(1, plan?.stages.length ?? 1);
  const primaryCount = plan?.stages.reduce((total, stage) => total + (stage.primaryQuestions?.length ?? 0), 0) ?? 0;
  const asked = session.turns.filter(t => t.role === "interviewer" && (t.questionType === "primary" || t.questionType === "coding")).length;
  const followingUp = session.turns.at(-1)?.questionType === "follow_up";
  const fraction = primaryCount ? Math.max(0, asked - (followingUp ? 0 : 1)) / primaryCount : session.currentStageIndex / stageTotal;
  const progress = completed ? 100 : Math.min(99, Math.round(fraction * 100));
  const progressLabel = primaryCount && asked
    ? `Question ${asked} of ${primaryCount}${followingUp ? " · Follow-up" : ""}`
    : `Stage ${session.currentStageIndex + 1} of ${stageTotal}`;

  async function reviewLatestAnswer() {
    if (!session) throw new Error("Interview unavailable.");
    const result = await postJson<{
      score_hint: number;
      evidence_summary: string;
      gaps_detected: string[];
      incorrect_claims: string[];
    }>(
      "/api/v1/interview/assessment",
      { state: mapSessionToApiPayload(session) },
      "Could not review your answer",
      undefined,
      AbortSignal.timeout(165_000),
    );
    return {
      scoreHint: result.score_hint,
      evidenceSummary: result.evidence_summary,
      gapsDetected: result.gaps_detected,
      incorrectClaims: result.incorrect_claims,
    };
  }

  async function generateFeedback() {
    if (!session || report) return;
    const result = await generateInterviewReport(session, enabledConfigs, activeConfigId, preferences.allowProviderFallback);
    setDrawerReport(result.report);
    if (preferences.saveHistory) await upsertReport(result.report);
    else await removeSession(session.id);
    void emitOperationalTelemetry(preferences.telemetryConsent, {
      eventType: "report_generated", providerId: result.report.generatedBy.providerId,
      model: result.report.generatedBy.model, feature: "evaluation_report", latencyMs: result.latencyMs,
    });
  }

  return (
    <WorkspacePage
      title={session.title}
      subtitle={
        currentStage
          ? `Stage ${session.currentStageIndex + 1} of ${plan?.stages.length ?? 1}: ${currentStage.title}`
          : "Adaptive Interview Room"
      }
      actions={
        <div className="flex w-full items-center gap-2 sm:w-auto sm:flex-wrap">
          {enabledConfigs.length > 0 && <Select
            aria-label="Active AI provider"
            className="min-w-0 flex-1 sm:w-56 sm:flex-none"
            disabled={submitting}
            value={activeConfigId}
            onChange={(e) => {
              const id = e.target.value;
              setActiveConfigId(id);
              activeConfigIdRef.current = id;
              void persistSession({ ...session, activeProviderConfigId: id });
            }}
          >
            <option value="">Auto Select Model</option>
            {enabledConfigs.map((cfg) => (
              <option key={cfg.id} value={cfg.id}>
                {cfg.name} · {cfg.selectedModel}
              </option>
            ))}
          </Select>}

          {underWay && (
            <>
              <Button variant="outline" size="sm" disabled={submitting} onClick={() => void handlePauseSession()}>
                <PauseCircle className="h-4 w-4" />
                <span><span className="max-sm:hidden">Save & </span>Pause</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={submitting}
                onClick={() => {
                  if (window.confirm("End this interview now? You can't answer more questions after that.")) void handleSendAnswer(true);
                }}
              >
                <StopCircle className="h-4 w-4" />
                <span>End<span className="max-sm:hidden"> & Evaluate</span></span>
              </Button>
            </>
          )}
        </div>
      }
    >
      <div className="editorial-panel mb-5 space-y-2 px-4 py-3">
        <div className="flex flex-wrap justify-between gap-2 text-sm"><span className="font-bold">Interview progress</span><span className="text-body">{completed ? "Complete" : progressLabel}</span></div>
        <Progress label="Interview progress" value={progress} className="bg-sage" />
        {!completed && <GraniteOption option={granite} busy={submitting} custom={configured.length > 0} />}
      </div>
      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_14rem] xl:grid-cols-[minmax(0,1fr)_17rem] xl:gap-6">
        {/* Main Conversation & Coding Column */}
        <div className="min-w-0 space-y-4">
          {notice && <Alert variant="warning">{notice}</Alert>}
          {error && (
            <Alert variant="error" className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="text-xs">
                <p className="font-semibold">Provider interruption — session preserved locally</p>
                <p className="mt-0.5">{error}</p>
                <p className="mt-1 opacity-85">
                  Your unsent answer and interview history are intact. Please retry in a moment.
                </p>
              </div>
            </Alert>
          )}

          {readyToBegin && (
            <Card>
              <CardContent className="space-y-4 pt-5">
                <p className="text-sm leading-relaxed text-slate-600">
                  {plan
                    ? `${plan.stages.length} ${plan.stages.length === 1 ? "stage" : "stages"}, about ${plan.estimatedTotalMinutes} minutes. `
                    : ""}
                  Type your answers. You can skip a question, or save and come back later.
                </p>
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
          <Card hidden={readyToBegin}>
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
              {session.turns.map((turn, index) => (
                <div
                  key={turn.id}
                  ref={index === session.turns.length - 1 ? lastTurnRef : undefined}
                  className={cn("scroll-mt-22 py-4 text-sm text-ink", turn.role === "interviewer" && index === session.turns.length - 1 && "my-2 rounded-xl border border-edge bg-sage px-3")}
                >
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className={turn.role === "interviewer" ? "font-semibold text-brand" : "font-semibold text-slate-700"}>
                      {turn.role === "interviewer" ? "Quill" : "You"}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {turn.competency && <Badge variant="outline">{turn.competency}</Badge>}
                      {turn.questionType === "follow_up" && (
                        <Badge variant="primary">Follow-up</Badge>
                      )}
                      {severalModels && turn.modelUsed && (
                        <span className="text-xs text-slate-500">{turn.modelUsed}</span>
                      )}
                    </div>
                  </div>
                  <p className="max-w-[75ch] whitespace-pre-wrap leading-6">{turn.content}</p>
                  {turn.codeSubmission && (
                    <div className="mt-2 rounded-lg border border-slate-200 bg-white p-2 text-xs">
                      <span className="font-medium">
                        Code attached ({turn.codeSubmission.language})
                      </span>{" "}
                      · {describeTests(turn.codeSubmission)}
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
              draft={draftRef.current}
              attached={pendingCodeSubmission !== null}
              onDraftChange={(draft) => { markTyping(); updateDraft(draft); }}
              onRunningChange={setRunningCode}
              onAttachSolution={setPendingCodeSubmission}
            />
          )}

          {(latestAnswer || completed) && (
            <FeedbackDrawer
              key={latestAnswer?.id}
              turns={session.turns}
              assessment={previousAnswer}
              report={report}
              onGenerate={generateFeedback}
              onReview={!enabledConfigs.length && latestAnswer ? reviewLatestAnswer : undefined}
              completed={completed}
            />
          )}

          {completed && <PilotFeedback key={session.id} />}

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
                href="/learn"
                className={buttonVariants({ variant: "outline" })}
              >
                Learn and practice
              </Link>
              {(!drawerReport || preferences.saveHistory) && <Link
                href={`/report/${session.id}`}
                className={buttonVariants()}
              >
                Generate & View Evaluation Report
              </Link>}
            </Alert>
          ) : underWay ? (
            // On a phone the answer box stays in reach while the conversation scrolls behind it.
            <Card className={cn(!(showCodingPanel && session.activeCodingTask) &&
              "max-sm:[@media(min-height:640px)]:sticky max-sm:bottom-0 max-sm:z-10 max-sm:-mx-4 max-sm:-mb-6 max-sm:rounded-none max-sm:rounded-t-3xl max-sm:border-x-0 max-sm:border-b-0 max-sm:shadow-[0_-6px_24px_rgb(15_23_42/0.10)]")}>
              <CardContent className="space-y-3 pt-4 max-sm:px-4 max-sm:pb-4 sm:pt-5">
                <label className="block text-xs font-medium text-slate-700" htmlFor="candidateAns">
                  Your Response
                </label>
                <Textarea
                  id="candidateAns"
                  rows={5}
                  className="max-sm:h-24"
                  value={answerText}
                  readOnly={submitting}
                  onChange={(e) => {
                    markTyping();
                    setAnswerText(e.target.value);
                    updateDraft({ answer: e.target.value });
                  }}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !submitting) {
                      e.preventDefault();
                      void handleSendAnswer(false);
                    }
                  }}
                  placeholder="Type your answer"
                />
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Answer hints">
                  {HINTS.map(([label], index) => (
                    <Button key={label} variant="ghost" size="sm" aria-pressed={activeHint === index}
                      className="rounded-full border border-edge bg-sand aria-pressed:bg-pill"
                      onClick={() => { setTyping(false); setHint(activeHint === index ? undefined : { prompt, index }); }}>
                      {label}
                    </Button>
                  ))}
                </div>
                {activeHint !== null && <p className="rounded-xl bg-sage px-3 py-2 text-sm text-brand md:hidden">{HINTS[activeHint][1]}</p>}
                {pendingCodeSubmission && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                    <span>
                      Code attached ({pendingCodeSubmission.language}) · {describeTests(pendingCodeSubmission)}
                    </span>
                    <Button variant="ghost" size="sm" onClick={() => setPendingCodeSubmission(null)}>
                      Remove
                    </Button>
                  </div>
                )}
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
        <aside aria-label="Quill interviewer" className="order-first space-y-3 self-start md:sticky md:top-22 md:order-none">
          <Card className="p-3 sm:p-4">
            <QuillMascot
              mood={busy ? "thinking" : completed || strong ? "celebrating" : activeHint !== null ? "encouraging" : readyToBegin ? "greeting" : "idle"}
              message={submitting ? "I’m reviewing your answer." : runningCode ? "Let’s see how your code handles the tests." : typing ? "Take your time." : completed ? "You made it through. Open your feedback to see what to work on next." : activeHint !== null ? HINTS[activeHint][1] : strong ? "Strong answer. Keep that level of detail in the next one." : readyToBegin ? "Ready to start? I’ll ask the first question." : "Pick a hint if you need a way into the question."}
              className="[--quill-width:3.5rem] md:flex-col md:[--quill-width:5.75rem]"
            />
          </Card>
          <Card className="hidden xl:block">
            <CardHeader>
              <CardTitle>Competency Coverage</CardTitle>
              <CardDescription>
                {assessedCount}/{session.competencyCoverage.length} competencies covered ({coveragePct}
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
                      {item.assessedCount === 0 ? "not yet" : item.evidenceStrength === "none" && !enabledConfigs.length
                        ? item.notes.length ? "skipped" : "covered"
                        : item.evidenceStrength}
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </aside>
      </div>
    </WorkspacePage>
  );
}
