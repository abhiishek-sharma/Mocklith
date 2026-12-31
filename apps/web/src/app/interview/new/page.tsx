"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileUp,
  Loader2,
  Play,
  Sparkles,
} from "lucide-react";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { GraniteOption, handOffGranite, useGranite } from "@/components/interview/granite-option";
import { SavedDocuments } from "@/components/saved-documents";
import { Alert } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select, Textarea } from "@/components/ui/input";
import { discoveryQuestion, localProfile, resumeFocus } from "@/lib/interview-background";
import { ApiConnectionError, postJson } from "@/lib/api-client";
import { analyzeLocalJD } from "@/lib/interview-jd";
import { providerNotice, providerWait } from "@/lib/provider-wait";
import { extractDocument } from "@/lib/document-upload";
import { db, saveCandidateProfile, saveDocument, type SavedDocument } from "@/lib/db/dexie";
import {
  mapJDAnalysisFromApi,
  mapJDAnalysisToApi,
  mapPlanFromApi,
  mapProfileFromApi,
  mapProfileToApi,
  toRuntimeProviderPayload,
} from "@/lib/mappers";
import { newId } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import type {
  CandidateProfile,
  DifficultyLevel,
  InterviewIntensity,
  InterviewPlan,
  InterviewSessionState,
  InterviewType,
  JDAnalysis,
} from "@/types/mocklith";

type WizardStep = 1 | 2 | 3 | 4;
const setupKey = "mocklith-interview-setup";

// The mappers read API payloads field by field and fill in defaults.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ApiResult = any;

export default function NewInterviewPage() {
  const router = useRouter();
  const { providerConfigs, preferences, upsertSession, apiHealth } = useAppStore();

  const [source, setSource] = useState<"jd" | "resume">("jd");
  const isResume = source === "resume";
  const [step, setStep] = useState<WizardStep>(1);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [step]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: JD Input
  const [jdNotice, setJdNotice] = useState("");
  const skipProvider = useRef<AbortController | null>(null);
  const [waitingOnProvider, setWaitingOnProvider] = useState(false);
  const [jdText, setJdText] = useState("");
  const [jdSourceType, setJdSourceType] = useState<"text" | "pdf" | "docx" | "txt">("text");
  const [jdFile, setJdFile] = useState<File>();

  // Step 2: Candidate Experience
  const [resumeText, setResumeText] = useState("");
  const [resumeSource, setResumeSource] = useState<Pick<SavedDocument, "sourceType" | "file">>({ sourceType: "text" });
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [manualSkills, setManualSkills] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [discoveryQa, setDiscoveryQa] = useState<Array<{ question: string; answer: string }>>([]);
  const [pendingDiscoveryQ, setPendingDiscoveryQ] = useState<string | null>(null);
  const [pendingDiscoveryA, setPendingDiscoveryA] = useState("");
  const [discoveryDone, setDiscoveryDone] = useState(false);
  const [skipExperience, setSkipExperience] = useState(false);

  // Step 3: Analysis Results
  const [jdAnalysis, setJdAnalysis] = useState<JDAnalysis | null>(null);
  const [candidateProfile, setCandidateProfile] = useState<CandidateProfile | null>(null);

  // Step 4: Setup & Plan
  // Saved defaults load after the first render, so only a choice made here is kept in state.
  const [chosenType, setChosenType] = useState<InterviewType | null>(null);
  const [chosenIntensity, setChosenIntensity] = useState<InterviewIntensity | null>(null);
  const intensity = chosenIntensity ?? preferences.defaultIntensity;
  const [companyEnvironment, setCompanyEnvironment] = useState("Product Engineering Team");
  const [selectedConfigId, setSelectedConfigId] = useState<string>("");
  const [interviewPlan, setInterviewPlan] = useState<InterviewPlan | null>(null);
  const [plannedSetup, setPlannedSetup] = useState("");

  const [duration, setDuration] = useState(60);
  const interviewType = chosenType ?? preferences.defaultInterviewType;
  const granite = useGranite();
  const configured = providerConfigs.filter((c) => c.enabled);
  const enabledConfigs = granite.checked ? [] : configured;
  const hosted = enabledConfigs.length === 0;
  const setup = JSON.stringify([interviewType, intensity, companyEnvironment.trim(),
    hosted ? duration : selectedConfigId]);
  const planIsOutdated = interviewPlan !== null && plannedSetup !== setup;
  const primaryCount = interviewPlan?.stages.reduce((total, stage) => total + (stage.primaryQuestions?.length ?? 0), 0) ?? 0;

  // Keep the setup in this tab, so leaving the page or a refresh does not lose what was typed or analyzed.
  const [restored, setRestored] = useState(false);
  const setupDraft = JSON.stringify({
    source, step, jdText, jdSourceType, resumeText, linkedinUrl, manualSkills, manualNotes, discoveryQa, pendingDiscoveryQ,
    pendingDiscoveryA, discoveryDone, skipExperience, jdAnalysis, candidateProfile, chosenType, chosenIntensity,
    companyEnvironment, selectedConfigId, interviewPlan, plannedSetup, duration,
  });
  useEffect(() => {
    try {
      const kept = JSON.parse(sessionStorage.getItem(setupKey) ?? "null");
      if (kept && !new URL(window.location.href).searchParams.has("jd")) {
        setSource(kept.source);
        setStep(kept.step);
        setJdText(kept.jdText);
        setJdSourceType(kept.jdSourceType);
        setResumeText(kept.resumeText);
        setLinkedinUrl(kept.linkedinUrl);
        setManualSkills(kept.manualSkills);
        setManualNotes(kept.manualNotes);
        setDiscoveryQa(kept.discoveryQa);
        setPendingDiscoveryQ(kept.pendingDiscoveryQ);
        setPendingDiscoveryA(kept.pendingDiscoveryA);
        setDiscoveryDone(kept.discoveryDone);
        setSkipExperience(kept.skipExperience);
        setJdAnalysis(kept.jdAnalysis);
        setCandidateProfile(kept.candidateProfile);
        setChosenType(kept.chosenType);
        setChosenIntensity(kept.chosenIntensity);
        if ([15, 30, 60, 90].includes(kept.duration)) setDuration(kept.duration);
        setCompanyEnvironment(kept.companyEnvironment);
        setSelectedConfigId(kept.selectedConfigId);
        setInterviewPlan(kept.interviewPlan);
        setPlannedSetup(kept.plannedSetup);
      }
    } catch {
      sessionStorage.removeItem(setupKey);
    }
    const url = new URL(window.location.href);
    const requested = url.searchParams.get("jd");
    let active = true;

    if (!requested && url.searchParams.get("role") === "product") {
      setStep(1);
      setSource("jd");
      setJdText("Product Manager — identify customer problems, prioritize a roadmap, define success metrics, and work with engineering and design to launch and improve products.");
      setJdSourceType("text");
      setJdFile(undefined);
      setJdAnalysis(null);
      setInterviewPlan(null);
      setPlannedSetup("");
      queueMicrotask(() => {
        url.searchParams.delete("role");
        window.history.replaceState(window.history.state, "", url);
      });
    }
    if (!requested) {
      setRestored(true);
      return;
    }

    const resumeId = url.searchParams.get("resume");
    void Promise.all([db.documents.get(requested), resumeId ? db.documents.get(resumeId) : undefined]).then(([document, resume]) => {
      if (!active) return;
      if (document?.kind !== "jd") {
        setError("That saved job description is unavailable in this browser.");
        return;
      }
      setSource("jd");
      setStep(1);
      if (resumeId && resume?.kind !== "resume") {
        setError("That resume is no longer saved. Add it in the background step.");
      }
      if (resume?.kind === "resume") loadResume(resume);
      setJdText(document.text);
      setJdSourceType(document.sourceType);
      setJdFile(document.file);
      setJdAnalysis(null);
      setInterviewPlan(null);
      setPlannedSetup("");
    }).catch(() => {
      if (active) setError("Could not open that job description in this browser.");
    }).finally(() => {
      if (!active) return;
      url.searchParams.delete("jd");
      url.searchParams.delete("resume");
      window.history.replaceState(null, "", url);
      setRestored(true);
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!restored) return;
    try {
      sessionStorage.setItem(setupKey, setupDraft);
    } catch {
      // A full or blocked storage only means that the setup is not kept.
    }
  }, [restored, setupDraft]);

  function handleStartOver() {
    if (!window.confirm("Clear this setup and start over?")) return;
    sessionStorage.removeItem(setupKey);
    window.location.reload();
  }

  async function handleFileExtract(
    file: File,
    target: "jd" | "resume",
  ) {
    setError(null);
    setLoading(true);
    try {
      const data = await extractDocument(file);
      if (target === "jd") {
        setJdText(data.text);
        setJdSourceType(data.source_type);
        setJdFile(file);
      } else {
        setResumeText(data.text);
        setResumeSource({ file, sourceType: data.source_type });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Document extraction failed");
    } finally {
      setLoading(false);
    }
  }

  /** Built-in steps, with no model behind them. They answer at once and are safe to replay. */
  async function setupRequest(path: string, payload: object) {
    const signal = AbortSignal.timeout(providerWait([]));
    const send = () => postJson<ApiResult>(`/api/v1/${path}`, payload, "Interview setup failed", undefined, signal);
    try {
      return await send();
    } catch (error) {
      if (!(error instanceof ApiConnectionError)) throw error;
      await new Promise(resolve => setTimeout(resolve, 350));
      return send();
    }
  }

  /** Ask the person's own provider. Returns nothing, and says why, when it does not deliver. */
  async function providerRequest(path: string, input: object, instead: string) {
    if (!enabledConfigs.length) return;
    const skip = new AbortController();
    skipProvider.current = skip;
    const limit = setTimeout(() => skip.abort(new DOMException("Timed out", "TimeoutError")), providerWait(enabledConfigs));
    setWaitingOnProvider(true);
    try {
      return await postJson<ApiResult>(`/api/v1/${path}`, {
        ...input, provider_configs: enabledConfigs.map(toRuntimeProviderPayload),
        preferred_config_id: selectedConfigId || undefined,
        allow_fallback: preferences.allowProviderFallback,
      }, "Interview setup failed", undefined, skip.signal);
    } catch (error) {
      setJdNotice(providerNotice(error, instead));
    } finally {
      clearTimeout(limit);
      setWaitingOnProvider(false);
    }
  }

  function providerAnalysis(endpoint: string, input: object) {
    return providerRequest(`analysis/${endpoint}`, input, "Using details extracted on this device.");
  }

  function reviewProfile(profile: CandidateProfile) {
    setCandidateProfile(profile);
    setInterviewPlan(null);
    setSkipExperience(profile.skipped);
    setStep(3);
    if (preferences.saveHistory && !profile.skipped) {
      void saveCandidateProfile(profile).catch(() => setError("Your profile could not be saved to history."));
    }
  }

  async function handleAnalyzeSource() {
    const text = isResume ? resumeText : jdText;
    if (text.trim().length < 20 || text.trim().length > 50000) {
      setError(`Enter 20 to 50,000 characters of ${isResume ? "resume" : "job description"} text.`);
      return;
    }
    setError(null);
    setLoading(true);
    try {
      setJdNotice("");
      setInterviewPlan(null);
      setChosenType(null);
      if (isResume) {
        const data = await providerAnalysis("resume", { raw_text: text.trim() });
        const profile = data?.profile ? mapProfileFromApi(data.profile) : localProfile({ resume: text });
        setJdAnalysis(data?.analysis ? mapJDAnalysisFromApi(data.analysis) : resumeFocus(profile, text));
        reviewProfile(profile);
        return;
      }
      const data = await providerAnalysis("jd", { jd_text: text.trim() });
      const mapped = data?.analysis ? mapJDAnalysisFromApi(data.analysis) : analyzeLocalJD(text);
      setJdAnalysis(mapped);
      setStep(2);
      if (preferences.saveHistory) {
        void saveDocument({
          kind: "jd", text, sourceType: jdSourceType, file: jdFile,
          title: mapped.jobTitle === "Target role" ? undefined : mapped.jobTitle,
        }).catch(() => setError("The job description was analyzed, but its local copy could not be saved."));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Analysis failed");
    } finally {
      setLoading(false);
    }
  }

  function loadResume(document: SavedDocument) {
    setResumeText(document.text);
    setResumeSource({ file: document.file, sourceType: document.sourceType });
    setError(null);
  }

  async function handleAskDiscoveryQuestion() {
    if (!jdAnalysis) return;
    if (pendingDiscoveryA.trim()) handleSaveDiscoveryAnswer();
    setError(null);
    setLoading(true);
    try {
      const previous = answeredQuestions();
      const data = await providerAnalysis("profile/discovery-question", {
        jd_analysis: mapJDAnalysisToApi(jdAnalysis),
        current_profile_notes: [resumeText, manualNotes].filter(Boolean).join("\n"),
        previous_qa: previous,
      });
      const question = data?.output ? (data.output.done ? null : data.output.question)
        : discoveryQuestion(jdAnalysis, previous);
      setDiscoveryDone(!question);
      setPendingDiscoveryQ(question || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Discovery question error");
    } finally {
      setLoading(false);
    }
  }

  /** Saved answers, plus one that is typed but not saved yet. */
  function answeredQuestions() {
    const answer = pendingDiscoveryA.trim();
    return pendingDiscoveryQ && answer
      ? [...discoveryQa, { question: pendingDiscoveryQ, answer }]
      : discoveryQa;
  }

  function handleSaveDiscoveryAnswer() {
    if (!pendingDiscoveryQ || !pendingDiscoveryA.trim()) return;
    setDiscoveryQa(answeredQuestions());
    setPendingDiscoveryQ(null);
    setPendingDiscoveryA("");
  }

  async function handleProcessProfile(skip = false) {
    setError(null);
    setLoading(true);
    try {
      if (skip) {
        reviewProfile(localProfile({ resume: "" }));
        return;
      }
      const skillsList = manualSkills.split(",").map(s => s.trim()).filter(Boolean);
      const answers = answeredQuestions();
      const data = await providerAnalysis("profile", {
        raw_text: resumeText, linkedin_url: linkedinUrl, manual_skills: skillsList,
        manual_experience_notes: manualNotes, discovery_qa: answers, skipped: false,
      });
      reviewProfile(data?.profile ? mapProfileFromApi(data.profile) : localProfile({
        resume: resumeText, manualSkills: skillsList, linkedin: linkedinUrl, notes: manualNotes, answers,
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Profile processing failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleGeneratePlan() {
    if (!jdAnalysis || !candidateProfile) return;
    setError(null);
    setLoading(true);
    try {
      setJdNotice("");
      const request = {
        jd_analysis: mapJDAnalysisToApi(jdAnalysis),
        candidate_profile: mapProfileToApi(candidateProfile),
        interview_type: interviewType,
        intensity,
        company_environment: companyEnvironment,
      };
      const data = await providerRequest("interview/plan", request, "This is the built-in plan. Your interview still uses your provider.")
        ?? await setupRequest("interview/plan", {
          ...request, instant_opening: true, provider_configs: [],
          ...(hosted ? { duration_minutes: duration } : {}),
        });
      setInterviewPlan(mapPlanFromApi(data.plan));
      setPlannedSetup(setup);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate interview plan");
    } finally {
      setLoading(false);
    }
  }

  async function handleStartInterview() {
    if (!jdAnalysis || !candidateProfile || !interviewPlan || loading) return;
    setLoading(true);
    const sessionId = newId();
    const competencies = Array.from(
      new Set(interviewPlan.stages.flatMap((s) => s.competencies)),
    );
    const initialDifficulty: DifficultyLevel =
      interviewPlan.stages[0]?.expectedDifficulty ?? "intermediate";

    const session: InterviewSessionState = {
      id: sessionId,
      title: `${jdAnalysis.jobTitle} (${interviewPlan.interviewType})`,
      status: "ready",
      jdRawText: isResume ? "" : jdText,
      jdSourceType: isResume ? "text" : jdSourceType,
      jdAnalysis,
      candidateProfile,
      interviewPlan,
      currentStageIndex: 0,
      currentDifficulty: initialDifficulty,
      turns: [],
      followUpStreak: 0,
      competencyCoverage: competencies.map((comp) => ({
        competency: comp,
        targetDepth: primaryCount ? 1 : 2,
        assessedCount: 0,
        evidenceStrength: "none",
        notes: [],
      })),
      // Empty keeps the automatic model selection that the candidate left on.
      activeProviderConfigId: granite.checked ? undefined : selectedConfigId || undefined,
      modelHistory: [],
      updatedAt: new Date().toISOString(),
    };

    try {
      await upsertSession(session);
      setRestored(false);
      sessionStorage.removeItem(setupKey);
      if (granite.checked) handOffGranite(sessionId);
      router.push(`/interview/${sessionId}`);
    } catch {
      setError("The interview could not be saved in this browser. Check that site storage is allowed.");
      setLoading(false);
    }
  }

  return (
    <WorkspacePage
      title="New Interview Setup"
      subtitle="Practice from a job description or your resume."
      guidance={loading ? "I’m preparing the next part of your interview." : "Start with the role or your resume, and I’ll build questions around it."}
      actions={<>
        <span className="editorial-pill gap-2"><span>Backend API</span><span>{apiHealth?.status === "ok" ? "Online" : apiHealth ? "Offline" : "Checking…"}</span></span>
        {(step > 1 || Boolean(jdText || resumeText)) && (
        <Button variant="ghost" size="sm" disabled={loading} onClick={handleStartOver}>Start over</Button>
      )}</>}
    >
      <div className="space-y-6">
        <GraniteOption option={granite} busy={loading} custom={configured.length > 0} />
        {!enabledConfigs.length && (
          <p className="text-sm font-semibold text-brand">Mocklith extracts details on this device and sends the interview setup to the server when you generate a plan.</p>
        )}
        {enabledConfigs.length > 0 && (
          <Link href="/settings/providers" className="inline-flex rounded-full border border-edge bg-sage px-3 py-1.5 text-sm font-semibold text-brand">
            AI provider { (enabledConfigs.find((config) => config.isDefault) ?? enabledConfigs[0]).name }
          </Link>
        )}
        {/* Stepper */}
        <div className="space-y-2 sm:hidden" aria-hidden="true">
          <p className="text-sm font-medium text-slate-700">Step {isResume && step > 1 ? step - 1 : step} of {isResume ? 3 : 4}</p>
          <div className="flex gap-1.5">
            {Array.from({ length: isResume ? 3 : 4 }, (_, index) => (
              <span key={index} className={`h-1.5 flex-1 rounded-full ${index < (isResume && step > 1 ? step - 1 : step) ? "bg-brand" : "bg-slate-200"}`} />
            ))}
          </div>
        </div>
        <ol
          aria-label="Interview setup progress"
          className={`sr-only gap-1.5 sm:not-sr-only sm:grid rounded-2xl border border-slate-200 bg-white sm:p-1.5 ${isResume ? "sm:grid-cols-3" : "sm:grid-cols-4"}`}
        >
          {[
            [1, isResume ? "Resume" : "Job Description"],
            [2, "Your Background"],
            [3, "Analysis Review"],
            [4, "Interview Plan"],
          ].filter(([num]) => !isResume || num !== 2).map(([num, label], index) => {
            const active = step === num;
            const completed = step > (num as number);
            return (
              <li
                key={label}
                aria-current={active ? "step" : undefined}
                className={`flex items-center gap-2 rounded-xl px-2 py-2 text-xs font-semibold sm:px-3 ${
                  active
                    ? "bg-neutral-100 text-brand"
                    : completed
                      ? "text-slate-700"
                      : "text-slate-500"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`grid size-6 shrink-0 place-items-center rounded-full tabular-nums ${
                    active ? "bg-brand text-white" : completed ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {completed ? <CheckCircle2 className="size-3.5" /> : index + 1}
                </span>
                <span>{label}</span>
              </li>
            );
          })}
        </ol>

        {error && <Alert variant="error">{error}</Alert>}
        {waitingOnProvider && (
          <div role="status" className="flex flex-wrap items-center gap-3 text-sm text-body">
            <span>Waiting for your provider. Larger and local models can take a few minutes.</span>
            <Button variant="outline" size="sm" onClick={() => skipProvider.current?.abort()}>Continue without it</Button>
          </div>
        )}
        {jdNotice && step > 1 && <p role="status" className="text-sm text-body">{jdNotice}</p>}

        {/* Step 1: JD Input */}
        {step === 1 && (
          <Card>
            <CardHeader>
              <CardTitle>Choose your interview source</CardTitle>
              <CardDescription>
                Paste text or upload a PDF, DOCX, or TXT file (max 5 MB).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="interviewSource">
                  Interview source
                </label>
                <Select
                  id="interviewSource"
                  value={source}
                  disabled={loading}
                  onChange={(e) => {
                    setSource(e.target.value as "jd" | "resume");
                    setError(null);
                    setChosenType(null);
                  }}
                >
                  <option value="jd">Job description</option>
                  <option value="resume">Resume</option>
                </Select>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <FileUp className="h-4 w-4" />
                  {isResume ? "Upload Resume" : "Upload JD (PDF / DOCX / TXT)"}
                  <input
                    type="file"
                    accept=".pdf,.docx,.txt"
                    className="hidden"
                    key={source}
                    disabled={loading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void handleFileExtract(file, source);
                    }}
                  />
                </label>
                {!isResume && jdSourceType !== "text" && (
                  <Badge variant="primary">Extracted from {jdSourceType.toUpperCase()}</Badge>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="jdInput">
                  {isResume ? "Resume Text" : "Job Description Text"}
                </label>
                <Textarea
                  id="jdInput"
                  rows={10}
                  className="max-sm:h-48"
                  value={isResume ? resumeText : jdText}
                  disabled={loading}
                  onChange={(e) => {
                    if (isResume) {
                      setResumeText(e.target.value);
                      setResumeSource({ sourceType: "text" });
                    } else {
                      setJdText(e.target.value);
                      setJdSourceType("text");
                      setJdFile(undefined);
                    }
                  }}
                  placeholder={isResume ? "Paste your resume…" : "Paste the full job description…"}
                />
              </div>

              {isResume ? (
                <SavedDocuments key="resume" kind="resume" draft={{ text: resumeText, ...resumeSource }}
                  onLoad={loadResume} disabled={loading} />
              ) : (
                <SavedDocuments key="jd" kind="jd" draft={{ text: jdText, sourceType: jdSourceType, file: jdFile }}
                  disabled={loading} onLoad={(document) => {
                    setJdText(document.text);
                    setJdSourceType(document.sourceType);
                    setJdFile(document.file);
                    setError(null);
                  }} />
              )}

              <div className="flex justify-end">
                <Button disabled={loading} onClick={() => void handleAnalyzeSource()}>
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {isResume ? "Analyzing Resume…" : "Analyzing Job Description..."}
                    </>
                  ) : (
                    <>
                      {isResume ? "Analyze Resume & Continue" : "Analyze JD & Continue"}
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step 2: Candidate Experience */}
        {step === 2 && (
          <Card>
            <CardHeader>
              <CardTitle>Candidate Background (Optional)</CardTitle>
              <CardDescription>
                Add a resume, skills/projects, LinkedIn reference, or skip to practice from the JD
                alone. Mocklith never fabricates experience.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {jdAnalysis && (
                <div>
                  <label htmlFor="targetRole" className="mb-1 block text-sm font-semibold">Target job title</label>
                  <Input id="targetRole" maxLength={100} placeholder="Enter the role you want to practice"
                    disabled={loading} value={jdAnalysis.jobTitle === "Target role" ? "" : jdAnalysis.jobTitle}
                    onChange={(event) => {
                      const jobTitle = event.target.value;
                      setJdAnalysis({ ...jdAnalysis, jobTitle, roleType: jobTitle });
                      setInterviewPlan(null);
                    }}
                    onBlur={() => {
                      const jobTitle = jdAnalysis.jobTitle.trim() || "Target role";
                      if (jobTitle !== jdAnalysis.jobTitle) setJdAnalysis({ ...jdAnalysis, jobTitle, roleType: jobTitle });
                    }} />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <FileUp className="h-4 w-4" />
                  {loading ? "Please wait…" : "Upload Resume (PDF / DOCX / TXT)"}
                  <input
                    type="file"
                    accept=".pdf,.docx,.txt"
                    className="hidden"
                    disabled={loading}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (file) void handleFileExtract(file, "resume");
                    }}
                  />
                </label>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loading}
                  onClick={() => void handleProcessProfile(true)}
                >
                  Skip Experience Submission
                </Button>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="resumeTxt">
                  Resume / Background Text
                </label>
                <Textarea
                  id="resumeTxt"
                  rows={5}
                  value={resumeText}
                  onChange={(e) => {
                    setResumeText(e.target.value);
                    setResumeSource({ sourceType: "text" });
                  }}
                  placeholder="Paste resume text or upload a file above..."
                />
              </div>
              <SavedDocuments kind="resume" draft={{ text: resumeText, ...resumeSource }} onLoad={loadResume} disabled={loading} />

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="linkedinRef">
                    LinkedIn URL (reference only — manual fallback provided)
                  </label>
                  <Input
                    id="linkedinRef"
                    value={linkedinUrl}
                    onChange={(e) => setLinkedinUrl(e.target.value)}
                    placeholder="https://www.linkedin.com/in/your-handle"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="manualSkills">
                    Key Skills (comma-separated)
                  </label>
                  <Input
                    id="manualSkills"
                    value={manualSkills}
                    onChange={(e) => setManualSkills(e.target.value)}
                    placeholder="Python, PostgreSQL, Distributed Systems, React"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="manualNotes">
                  Manual Experience & Key Projects
                </label>
                <Textarea
                  id="manualNotes"
                  rows={3}
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="Describe recent roles, measurable outcomes, or projects..."
                />
              </div>

              {/* Conversational Experience Discovery */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      Conversational Experience Discovery
                    </p>
                    <p className="text-xs text-slate-500">
                      Optional AI-guided Q&A to surface relevant projects before the interview.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={loading}
                    onClick={() => void handleAskDiscoveryQuestion()}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Ask Discovery Question
                  </Button>
                </div>

                {discoveryQa.map((qa, i) => (
                  <div key={i} className="rounded-lg bg-white p-3 text-xs border border-slate-200">
                    <p className="font-medium text-slate-900">Q: {qa.question}</p>
                    <p className="mt-1 text-slate-600">A: {qa.answer}</p>
                  </div>
                ))}

                {discoveryDone && (
                  <p role="status" className="text-xs text-slate-600">
                    That is enough background. Select Review Analysis to continue.
                  </p>
                )}

                {pendingDiscoveryQ && (
                  <div className="space-y-2 rounded-lg border border-neutral-300 bg-white p-3">
                    <p className="text-xs font-medium text-brand">{pendingDiscoveryQ}</p>
                    <div className="flex gap-2">
                      <Input
                        aria-label="Your answer"
                        value={pendingDiscoveryA}
                        onChange={(e) => setPendingDiscoveryA(e.target.value)}
                        placeholder="Type your answer..."
                      />
                      <Button type="button" size="sm" onClick={handleSaveDiscoveryAnswer}>
                        Save
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap justify-between gap-3">
                <Button variant="outline" onClick={() => setStep(1)}>
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </Button>
                <Button disabled={loading} onClick={() => void handleProcessProfile(false)}>
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Processing Profile...
                    </>
                  ) : (
                    <>
                      Review Analysis
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Step 3: Inspection / Review Screen */}
        {step === 3 && jdAnalysis && candidateProfile && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>
                  {isResume ? "Resume Interview Focus" : `JD Analysis: ${jdAnalysis.jobTitle} (${jdAnalysis.seniority})`}
                </CardTitle>
                {!isResume && <CardDescription>{jdAnalysis.rawSummary}</CardDescription>}
              </CardHeader>
              <CardContent className="grid gap-6 md:grid-cols-2">
                {!isResume && <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Required Skills (Explicit vs Inferred)
                  </h3>
                  {!jdAnalysis.requiredSkills.length && <p className="mt-2 text-sm text-body">No mandatory skills identified.</p>}
                  <ul className="mt-2 space-y-2">
                    {jdAnalysis.requiredSkills.map((item, idx) => (
                      <li key={idx} className="flex items-center justify-between gap-2 text-sm">
                        <span>{item.text}</span>
                        <Badge variant={item.source === "explicit" ? "primary" : "warning"}>
                          {item.source}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                  {!!jdAnalysis.preferredSkills.length && <p className="mt-3 text-sm text-body">
                    <strong>Preferred</strong> · {jdAnalysis.preferredSkills.map(item => item.text).join(", ")}
                  </p>}
                </div>}

                <div className="space-y-4">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      {isResume ? "Interview Topics" : "Technical Competencies"}
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {jdAnalysis.technicalCompetencies.map((c) => (
                        <Badge key={c}>{c}</Badge>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Tools & Technologies
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {jdAnalysis.toolsAndTechnologies.map((t) => (
                        <Badge key={t} variant="outline">
                          {t}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Candidate Profile Summary</CardTitle>
                <CardDescription>
                  {skipExperience
                    ? "Background skipped — interview will focus purely on JD competencies."
                    : candidateProfile.summary}
                </CardDescription>
              </CardHeader>
              {!candidateProfile.skipped && (
                <CardContent className="grid gap-4 md:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      Confirmed Skills
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {candidateProfile.skills.map((s) => (
                        <Badge key={s} variant="success">
                          {s}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                      AI-Inferred Skills (Conservative)
                    </h3>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {candidateProfile.inferredSkills.length === 0 ? (
                        <span className="text-xs text-slate-500">None</span>
                      ) : (
                        candidateProfile.inferredSkills.map((s) => (
                          <Badge key={s} variant="warning">
                            {s}
                          </Badge>
                        ))
                      )}
                    </div>
                  </div>
                </CardContent>
              )}
            </Card>

            <div className="flex flex-wrap justify-between gap-3">
              <Button variant="outline" onClick={() => setStep(isResume ? 1 : 2)}>
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
              <Button
                onClick={() => {
                  setStep(4);
                  if (!interviewPlan || planIsOutdated) void handleGeneratePlan();
                }}
              >
                Configure Interview & Generate Plan
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* Step 4: Setup & Plan Review */}
        {step === 4 && jdAnalysis && (
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Interview Configuration</CardTitle>
                <CardDescription>
                  {hosted ? "Choose a target duration. Follow-ups adapt to your answers and the time left." : "Your selected provider sets the length and stages."}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="iType">
                    Interview Type
                  </label>
                  <Select
                    id="iType"
                    value={interviewType}
                    onChange={(e) => setChosenType(e.target.value as InterviewType)}
                  >
                    <option value="mixed">Mixed</option>
                    <option value="technical">Technical</option>
                    <option value="coding">Coding</option>
                    <option value="system_design">System Design</option>
                    <option value="behavioral">Behavioral</option>
                    <option value="managerial">Managerial</option>
                    <option value="hr">HR</option>
                    <option value="scenario">Scenario-based</option>
                    <option value="domain">Domain-specific</option>
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="iInt">
                    Intensity
                  </label>
                  <Select
                    id="iInt"
                    value={intensity}
                    onChange={(e) => setChosenIntensity(e.target.value as InterviewIntensity)}
                  >
                    <option value="standard">Standard</option>
                    <option value="challenging">Challenging</option>
                    <option value="intensive">Intensive</option>
                  </Select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="cEnv">
                    Company Environment
                  </label>
                  <Input
                    id="cEnv"
                    value={companyEnvironment}
                    onChange={(e) => setCompanyEnvironment(e.target.value)}
                    placeholder="e.g. Fast-paced Startup, Regulated FinTech"
                  />
                </div>

                {hosted && <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="duration">
                    Interview duration
                  </label>
                  <Select id="duration" value={String(duration)} onChange={(e) => setDuration(Number(e.target.value))}>
                    <option value="15">Quick · 15 min</option>
                    <option value="30">Standard · 30 min</option>
                    <option value="60">Realistic · 60 min</option>
                    <option value="90">Intensive · 90 min</option>
                  </Select>
                </div>}

                {enabledConfigs.length > 0 && <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="pCfg">
                    AI Model Preference
                  </label>
                  <Select
                    id="pCfg"
                    value={selectedConfigId}
                    onChange={(e) => setSelectedConfigId(e.target.value)}
                  >
                    <option value="">Automatic Selection (Recommended)</option>
                    {enabledConfigs.map((cfg) => (
                      <option key={cfg.id} value={cfg.id}>
                        {cfg.name} · {cfg.selectedModel}
                      </option>
                    ))}
                  </Select>
                </div>}
              </CardContent>
              <CardContent className="pt-0">
                <Button
                  variant="outline"
                  disabled={loading}
                  onClick={() => void handleGeneratePlan()}
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating Plan...
                    </>
                  ) : (
                    interviewPlan ? "Regenerate Interview Plan" : "Generate Interview Plan"
                  )}
                </Button>
                {planIsOutdated && !loading && (
                  <p role="status" className="mt-2 text-xs text-amber-800">
                    You changed the setup after this plan was made. Regenerate the plan to use it.
                  </p>
                )}
              </CardContent>
            </Card>

            {interviewPlan && (
              <Card>
                <CardHeader>
                  <CardTitle>
                    Interview Plan: {interviewPlan.roleTitle} (~{interviewPlan.estimatedTotalMinutes} min)
                  </CardTitle>
                  <CardDescription>
                    {primaryCount > 0
                      ? `${primaryCount} primary questions across ${interviewPlan.stages.length} stages, plus adaptive follow-ups.`
                      : `${interviewPlan.stages.length} adaptive stages.`}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {interviewPlan.stages.map((stage, idx) => (
                    <div
                      key={stage.id}
                      className="rounded-xl border border-slate-200 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900">
                            Stage {idx + 1}: {stage.title}
                          </span>
                          <Badge variant="primary">{stage.category}</Badge>
                          <Badge variant="outline">{stage.expectedDifficulty}</Badge>
                          {stage.requiresCoding && <Badge variant="warning">Includes Coding</Badge>}
                        </div>
                        <span className="text-xs text-slate-500">
                          {!!stage.primaryQuestions?.length && `${stage.primaryQuestions.length} ${stage.primaryQuestions.length === 1 ? "question" : "questions"} · `}
                          ~{stage.estimatedMinutes} min
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-slate-600">
                        Competencies: {stage.competencies.join(", ")}
                      </p>
                      {stage.assessmentObjectives.length > 0 && (
                        <p className="mt-1 text-xs text-slate-500">
                          Objectives: {stage.assessmentObjectives.join(" · ")}
                        </p>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            <div className="flex flex-wrap justify-between gap-3">
              <Button variant="outline" onClick={() => setStep(3)}>
                <ArrowLeft className="h-4 w-4" />
                Back
              </Button>
              <Button
                variant="primary"
                disabled={!interviewPlan || planIsOutdated || loading}
                onClick={() => void handleStartInterview()}
              >
                <Play className="h-4 w-4" />
                Start Interview
              </Button>
            </div>
          </div>
        )}
      </div>
    </WorkspacePage>
  );
}
