"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, Code2, Loader2, Upload } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { SavedDocuments } from "@/components/saved-documents";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Input, Select, Textarea } from "@/components/ui/input";
import { apiFetch, postJson, readApiResult } from "@/lib/api-client";
import { buildCurriculum, matchImportedTopics, type CurriculumCheck } from "@/lib/coach-curriculum";
import type { SavedDocument } from "@/lib/db/dexie";
import { extractDocument } from "@/lib/document-upload";
import { toRuntimeProviderPayload } from "@/lib/mappers";
import { GROQ_QWEN_MODEL } from "@/lib/providers/catalog";
import { newId } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import type {
  CoachClaim, CoachDrill, CoachFeedback, CoachLane, CoachPractice, CoachRating, CoachResumeArea,
  CoachWorkspace, CodingLanguage,
} from "@/types/mocklith";

const emptyWorkspace: CoachWorkspace = { claims: [], attempts: [] };
const localTopics = readLocalTopics();

function readLocalTopics(): CoachClaim[] {
  try {
    const raw = process.env.NEXT_PUBLIC_MOCKLITH_CURRICULUM_TOPICS;
    const topics = raw ? JSON.parse(raw) : [];
    return Array.isArray(topics) ? topics : [];
  } catch {
    return [];
  }
}
const answerKey = "mocklith-coach-answer";
const qwenOptionPrefix = "groq-qwen:";
const localOption = "device-local-coach";
const pendingLocalOption = "device-coach-hosted-bridge";
const lanes = {
  resume: { label: "Explain a claim" },
  concepts: { label: "Learn a concept" },
  read_code: { label: "Read code" },
} as const;
const areaLabels: Record<CoachResumeArea, string> = {
  experience: "Work experience", projects: "Projects", skills: "Technical skills",
  education: "Education", achievements: "Achievements",
};
const languageNames: Record<CodingLanguage, string> = {
  python: "Python", javascript: "JavaScript", typescript: "TypeScript",
  java: "Java", cpp: "C++", go: "Go",
};
const ratings: Record<CoachRating, string> = {
  needs_work: "Needs practice", developing: "Developing", ready: "Met this drill’s goal",
};

function isStudyPractice(item: CoachPractice | undefined): item is CoachPractice & { lane: CoachLane } {
  return !!item?.drill.lesson && item.lane !== "write_code";
}

function laneLabel(lane: CoachPractice["lane"]): string {
  return lane === "write_code" ? "Earlier coding drill" : lanes[lane].label;
}

export default function CoachPage() {
  const { hydrated, preferences, providerConfigs, sessions, reports, updatePreferences } = useAppStore();
  const storedWorkspace = preferences.coach ?? emptyWorkspace;
  const workspace = {
    ...storedWorkspace,
    claims: [
      ...storedWorkspace.claims.map((claim) => localTopics.find((topic) => topic.id === claim.id) ?? claim),
      ...localTopics.filter((topic) =>
        !storedWorkspace.claims.some((claim) => claim.id === topic.id || claim.label === topic.label)),
    ],
  };
  const latest = workspace.attempts[0];
  const hasImportedResume = workspace.claims.some((claim) =>
    claim.evidence && !localTopics.some((topic) => topic.id === claim.id),
  );
  const practice = isStudyPractice(workspace.practice) ? workspace.practice : undefined;
  const [resume, setResume] = useState("");
  const [resumeSource, setResumeSource] = useState<Pick<SavedDocument, "sourceType" | "file">>({ sourceType: "text" });
  const [claimLabel, setClaimLabel] = useState("");
  const [chosenCheckId, setChosenCheckId] = useState("");
  const [answer, setAnswer] = useState("");
  const [checkVisible, setCheckVisible] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [localStatus, setLocalStatus] = useState<{ model: string; installed: boolean } | null>(null);
  useEffect(() => {
    const prepared = sessionStorage.getItem("mocklith-coach-resume");
    if (prepared) {
      setResume(prepared);
      sessionStorage.removeItem("mocklith-coach-resume");
    }
  }, []);
  // Keep a half-written answer through a refresh. It belongs to one lesson only.
  const lessonPrompt = practice?.drill.prompt;
  useEffect(() => {
    if (!lessonPrompt) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(answerKey) ?? "null");
      if (saved?.prompt !== lessonPrompt || !saved.answer) return;
      setAnswer(saved.answer);
      setCheckVisible(true);
    } catch {
      sessionStorage.removeItem(answerKey);
    }
  }, [lessonPrompt]);
  function typeAnswer(text: string) {
    setAnswer(text);
    sessionStorage.setItem(answerKey, JSON.stringify({ prompt: lessonPrompt, answer: text }));
  }
  function clearAnswer() {
    setAnswer("");
    setCheckVisible(false);
    sessionStorage.removeItem(answerKey);
  }
  useEffect(() => {
    const controller = new AbortController();
    let poll: number | undefined;
    async function checkLocal() {
      try {
        const response = await apiFetch("/api/v1/coach/local-model", {
          signal: controller.signal, cache: "no-store",
        });
        const status = await readApiResult<{ model: string; installed: boolean }>(response, "Could not check the local coach");
        if (controller.signal.aborted) return;
        setLocalStatus(status);
        if (status.model && !status.installed) poll = window.setTimeout(checkLocal, 20000);
      } catch {
        if (!controller.signal.aborted) setLocalStatus({ model: "", installed: false });
      }
    }
    void checkLocal();
    return () => {
      controller.abort();
      window.clearTimeout(poll);
    };
  }, []);
  const configs = providerConfigs.filter((config) => config.enabled);
  const groqConfigs = configs.filter((config) => config.providerId === "groq");
  const bridgeConfig = localStatus?.model && !localStatus.installed
    ? groqConfigs.find((config) => config.isDefault) ?? groqConfigs[0] : undefined;
  const localModel = localStatus?.installed ? localStatus.model : "";
  const automaticId = localModel ? localOption : bridgeConfig ? pendingLocalOption : "";
  const preferredId = preferences.coachProviderConfigId ?? automaticId;
  const useLocalModel = preferredId === localOption;
  const useBridge = preferredId === pendingLocalOption && !!bridgeConfig;
  const qwenConfigId = preferredId.startsWith(qwenOptionPrefix)
    ? preferredId.slice(qwenOptionPrefix.length) : undefined;
  const coachConfigs = useBridge && bridgeConfig ? [
    { ...bridgeConfig, selectedModel: GROQ_QWEN_MODEL, isDefault: true, lastTestStatus: undefined },
    {
      ...bridgeConfig, id: bridgeConfig.id + "-coach-backup", selectedModel: "openai/gpt-oss-20b",
      isDefault: false, lastTestStatus: undefined,
    },
  ] : qwenConfigId
    ? groqConfigs.filter((config) => config.id === qwenConfigId).map((config) => ({
      ...config, selectedModel: GROQ_QWEN_MODEL,
    }))
    : preferredId ? configs.filter((config) => config.id === preferredId) : configs;
  const canUseCoach = localStatus !== null && (useLocalModel ? !!localModel : coachConfigs.length > 0);
  const languageCode = preferences.coachLanguage ?? preferences.defaultCodingLanguage;
  const language = languageNames[languageCode] ?? "Python";
  const curriculum = buildCurriculum(workspace);
  const groups = [...Object.entries(areaLabels), ["other", "Other topics"]].map(([area, label]) => ({
    area,
    label,
    topics: curriculum.topics.filter(({ claim }) => (claim.area ?? "other") === area),
  })).filter((group) => group.topics.length);
  const nextCheck = curriculum.checks.find((check) => check.id === chosenCheckId) ?? curriculum.next;
  const selectedClaimId = practice?.claimId ?? nextCheck?.claim.id;

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError("");
    try {
      await action();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The coach could not finish this request.");
    } finally {
      setBusy("");
    }
  }

  async function askCoach<T>(path: string, payload: object): Promise<T> {
    if (!canUseCoach) throw new Error("Choose an available coaching model, or add one in AI Providers.");
    return postJson<T>(`/api/v1/coach/${path}`, {
      ...payload,
      use_local_model: useLocalModel,
      provider_configs: useLocalModel ? [] : coachConfigs.map(toRuntimeProviderPayload),
      allow_fallback: useBridge || (!preferredId && preferences.allowProviderFallback),
    }, "The coach could not finish");
  }

  async function mapResume() {
    const result = await askCoach<{ claims: Omit<CoachClaim, "id">[] }>("resume", { resume: resume.trim() });
    const savedTopics = workspace.claims.filter((claim) => !claim.evidence || localTopics.some((topic) => topic.id === claim.id));
    const claims = [
      ...matchImportedTopics(result.claims, workspace.claims.filter((claim) => !savedTopics.includes(claim))),
      ...savedTopics,
    ];
    const currentPractice = !practice?.claimId || claims.some((claim) => claim.id === practice.claimId)
      ? practice : undefined;
    await updatePreferences({ coach: { ...workspace, claims, practice: currentPractice } });
    setChosenCheckId("");
    setResume("");
    setResumeSource({ sourceType: "text" });
    if (!currentPractice) {
      clearAnswer();
    }
  }

  async function startDrill(lane: CoachLane, checkpoint?: CurriculumCheck) {
    const claim = checkpoint?.claim;
    const criterion = checkpoint?.criterion;
    const focus = claim
      ? [criterion, claim.evidence, claim.label].filter(Boolean).join("\n").slice(0, 1100)
      : "";
    const recent_evidence = [
      ...workspace.attempts.filter((item) => !claim || item.claimId === claim.id).slice(0, 3)
        .map((item) => `${laneLabel(item.lane)}: ${item.feedback.next_step}`),
      ...reports.slice(0, 2).flatMap((report) => [report.writtenCommunicationEvaluation, report.knowledgeGaps[0]]),
      ...sessions.slice(0, 2).flatMap((session) => session.turns.slice(-8)
        .flatMap((turn) => turn.evaluationSnapshot
          ? [`${turn.competency ?? "Interview answer"}: ${turn.evaluationSnapshot.evidenceSummary}`]
          : []).slice(-2)),
    ].filter((item): item is string => Boolean(item?.trim())).slice(0, 8).map((item) => item.trim().slice(0, 500));
    const drill = await askCoach<CoachDrill>("drill", {
      lane, focus, language: languageCode, recent_evidence, resume_checkpoint: !!claim,
    });
    await updatePreferences({ coach: {
      ...workspace, practice: { lane, language: languageCode, claimId: claim?.id, criterion, focus, drill },
    } });
    clearAnswer();
  }

  async function checkDrill() {
    if (!practice) return;
    const feedback = await askCoach<CoachFeedback>("check", {
      lane: practice.lane, focus: practice.focus, drill: practice.drill, answer: answer.trim(),
      resume_checkpoint: !!practice.claimId,
    });
    await updatePreferences({
      coach: {
        ...workspace,
        practice: undefined,
        attempts: [{
          id: newId(), lane: practice.lane, claimId: practice.claimId, criterion: practice.criterion,
          title: practice.drill.title, feedback, completedAt: new Date().toISOString(),
        }, ...workspace.attempts],
      },
    });
    clearAnswer();
    setChosenCheckId("");
  }

  return (
    <AppShell title="Interview Coach" subtitle="Learn the basics, explain your resume clearly, and see what to work on next.">
      <div className="mx-auto grid max-w-6xl items-start gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        {error && <Alert variant="error" className="xl:col-span-2">{error}</Alert>}
        {hydrated && localStatus !== null && !canUseCoach && (
          <Alert variant="warning" className="xl:col-span-2">
            Choose a coaching model below or <Link href="/settings/providers" className="font-medium underline">add one in AI Providers</Link>.
          </Alert>
        )}
        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>{practice ? practice.drill.title : nextCheck ? "Your next lesson" : curriculum.topics.length ? "Curriculum complete" : "Start your curriculum"}</CardTitle>
              <CardDescription>
                {practice ? practice.drill.why : nextCheck ? "Learn one checkpoint, explain it in your own words, and get feedback."
                  : curriculum.topics.length ? "You met the goal on every checkpoint. Revisit any topic or try a mock interview."
                    : "Add your resume to build a learning plan around your experience. You can also start with a foundation lesson."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {practice ? (
                <>
                  <Badge variant="outline">
                    {practice.claimId ? curriculum.topics.find(({ claim }) => claim.id === practice.claimId)?.claim.label
                      ?? lanes[practice.lane].label : `${lanes[practice.lane].label} · ${languageNames[practice.language ?? languageCode]}`}
                  </Badge>
                  <section className="space-y-2" aria-label="Lesson">
                    <h3 className="text-sm font-semibold">Learn</h3>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed">{practice.drill.lesson}</p>
                    {practice.drill.code && (
                      <pre className="overflow-x-auto rounded-md border bg-slate-50 p-3 text-sm"><code>{practice.drill.code}</code></pre>
                    )}
                  </section>
                  {checkVisible && (
                    <section className="space-y-3 border-t pt-4" aria-label="Understanding check">
                      <h3 className="text-sm font-semibold">Check your understanding</h3>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">{practice.drill.prompt}</p>
                      <p className="text-xs text-slate-600">{practice.drill.success_check}</p>
                      <label className="block space-y-1 text-sm font-medium">
                        <span>Explain in your own words</span>
                        <Textarea value={answer} maxLength={6500} rows={5} disabled={!!busy} onChange={(event) => typeAnswer(event.target.value)} />
                      </label>
                    </section>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {checkVisible
                      ? <Button disabled={!!busy || !answer.trim() || !canUseCoach} onClick={() => void run("Grading answer", checkDrill)}>Grade my answer</Button>
                      : <Button disabled={!!busy} onClick={() => setCheckVisible(true)}>Check my understanding</Button>}
                    <Button variant="ghost" disabled={!!busy} onClick={() => void run("Closing practice", async () => {
                      await updatePreferences({ coach: { ...workspace, practice: undefined } });
                      clearAnswer();
                    })}>Back to curriculum</Button>
                  </div>
                </>
              ) : nextCheck ? (
                <div className="space-y-3">
                  <div className="space-y-1 rounded-md border p-4">
                    <p className="text-xs text-slate-600">{lanes[nextCheck.lane].label}</p>
                    <h3 className="text-base font-semibold">{nextCheck.claim.label}</h3>
                    {nextCheck.criterion && <p className="text-sm">{nextCheck.criterion}</p>}
                    {nextCheck.claim.evidence && <p className="border-l pl-3 text-sm text-slate-600">{nextCheck.claim.evidence}</p>}
                  </div>
                  <Button disabled={!!busy || !hydrated || !canUseCoach}
                    onClick={() => void run("Preparing lesson", () => startDrill(nextCheck.lane, nextCheck))}>
                    Continue curriculum <ArrowRight className="size-4" />
                  </Button>
                  {chosenCheckId && <Button variant="ghost" disabled={!!busy} onClick={() => setChosenCheckId("")}>
                    Use recommended lesson
                  </Button>}
                </div>
              ) : curriculum.topics.length ? (
                <Link href="/interview/new" className={buttonVariants()}>Try a mock interview <ArrowRight className="size-4" /></Link>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Button disabled={!!busy || !hydrated || !canUseCoach}
                    onClick={() => void run("Preparing lesson", () => startDrill("concepts"))}>
                    <BookOpen className="size-4" /> Start with {language} basics
                  </Button>
                  <Button variant="outline" disabled={!!busy || !hydrated || !canUseCoach}
                    onClick={() => void run("Preparing lesson", () => startDrill("read_code"))}>
                    <Code2 className="size-4" /> Read a short example
                  </Button>
                </div>
              )}
              {busy && <p role="status" className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="size-4 animate-spin" />{busy}…</p>}
            </CardContent>
          </Card>

          {latest && (
            <Card>
              <CardHeader><CardTitle>Latest grade</CardTitle><CardDescription>{latest.title} · {ratings[latest.feedback.rating]}</CardDescription></CardHeader>
              <CardContent className="space-y-3 text-sm">
                {latest.feedback.grade !== undefined && latest.feedback.scores && (
                  <dl className="grid grid-cols-2 gap-3 rounded-md border bg-slate-50 p-3 sm:grid-cols-4">
                    <div><dt className="text-xs text-slate-600">Overall</dt><dd className="font-semibold">{latest.feedback.grade}/100</dd></div>
                    {Object.entries(latest.feedback.scores).map(([criterion, score]) => (
                      <div key={criterion}><dt className="text-xs capitalize text-slate-600">{criterion}</dt><dd className="font-medium">{score}/4</dd></div>
                    ))}
                  </dl>
                )}
                <p><strong>What worked</strong><br />{latest.feedback.worked}</p>
                <p><strong>What to change</strong><br />{latest.feedback.improve}</p>
                {!!latest.feedback.gaps?.length && (
                  <div><strong>Gaps to revisit</strong><ul className="list-disc space-y-1 pl-5">{latest.feedback.gaps.map((gap, index) => <li key={index}>{gap}</li>)}</ul></div>
                )}
                <p className="whitespace-pre-wrap rounded-md bg-slate-50 p-3">{latest.feedback.example}</p>
                <p><strong>Next step</strong><br />{latest.feedback.next_step}</p>
              </CardContent>
            </Card>
          )}
        </div>
        <div className="min-w-0 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Learning curriculum</CardTitle>
              <CardDescription>{curriculum.topics.length
                ? `${curriculum.readyTopics} of ${curriculum.topics.length} topics met the goal.`
                : "Build checkpoints for your experience, projects, skills, education and achievements."}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {curriculum.topics.length > 0 && (
                <div className="space-y-3">
                  <div>
                    <progress aria-label="Checkpoints that met the goal" className="h-2 w-full accent-brand"
                      value={curriculum.readyChecks} max={curriculum.checks.length} />
                    <p className="text-xs text-slate-600">{curriculum.gradedChecks} of {curriculum.checks.length} checkpoints assessed</p>
                  </div>
                  {workspace.claims.some((claim) => claim.source_only) && (
                    <p className="text-xs text-slate-600">Some topics use a general checkpoint. Open them to see the original resume text.</p>
                  )}
                  <div className="divide-y border-y">
                    {groups.map((group) => (
                      <details key={group.area} className="py-2" open={group.topics.some(({ claim }) => claim.id === selectedClaimId) || undefined}>
                        <summary className="cursor-pointer text-sm font-medium">
                          {group.label} <span className="ml-1 text-xs font-normal text-slate-600">({group.topics.length})</span>
                        </summary>
                        <div className="mt-2 space-y-1 pl-2">
                          {group.topics.map(({ claim, checks, ready }) => (
                            <details key={claim.id} className="rounded-md px-2 py-1" open={claim.id === selectedClaimId || undefined}>
                              <summary className="cursor-pointer text-sm">
                                {claim.label} <span className="ml-1 text-xs text-slate-600">{ready}/{checks.length} met</span>
                              </summary>
                              {claim.evidence && <p className="mt-1 text-xs text-slate-600">{claim.evidence}</p>}
                              <ul className="mt-2 space-y-1">
                                {checks.map((check) => (
                                  <li key={check.id}>
                                    <button type="button" aria-pressed={check.id === nextCheck?.id} disabled={!!busy || !!practice}
                                      onClick={() => setChosenCheckId(check.id)}
                                      className="w-full rounded px-2 py-1.5 text-left text-sm hover:bg-slate-50 aria-pressed:bg-slate-100 aria-pressed:font-medium">
                                      {check.criterion ?? "Explain this topic in your own words"}
                                      <span className="block text-xs font-normal text-slate-600">
                                        {check.grade ? ratings[check.grade.feedback.rating] : "Unchecked"}
                                      </span>
                                    </button>
                                  </li>
                                ))}
                              </ul>
                              {!claim.evidence && storedWorkspace.claims.includes(claim) && (
                                <Button variant="ghost" size="sm" disabled={!!busy || !!practice} onClick={() => void run("Removing topic", async () => {
                                  await updatePreferences({ coach: { ...workspace, claims: workspace.claims.filter((item) => item.id !== claim.id) } });
                                  setChosenCheckId("");
                                })}>Remove topic</Button>
                              )}
                            </details>
                          ))}
                        </div>
                      </details>
                    ))}
                  </div>
                </div>
              )}
              <details open={!hasImportedResume || Boolean(resume)}>
                <summary className="cursor-pointer text-sm font-medium text-brand">{hasImportedResume ? "Import a replacement resume" : "Upload or paste resume"}</summary>
                <div className="mt-3 space-y-2">
                  <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-sm">
                    <Upload className="size-4" /> PDF, DOCX, or TXT
                    <input className="sr-only" type="file" accept=".pdf,.docx,.txt" disabled={!!busy} onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void run("Reading resume", async () => {
                        const document = await extractDocument(file);
                        if (document.text.length > 30000) throw new Error("This resume is long. Paste up to 30,000 characters of relevant sections.");
                        setResume(document.text);
                        setResumeSource({ file, sourceType: document.source_type });
                      });
                    }} />
                  </label>
                  <Textarea aria-label="Resume text" value={resume} rows={5} maxLength={30000} disabled={!!busy} onChange={(event) => {
                    setResume(event.target.value);
                    setResumeSource({ sourceType: "text" });
                  }} />
                  <SavedDocuments kind="resume" draft={{ text: resume, ...resumeSource }} disabled={!!busy}
                    onLoad={(document) => {
                      if (document.text.length > 30000) throw new Error("The coach accepts up to 30,000 characters of resume text.");
                      setResume(document.text);
                      setResumeSource({ file: document.file, sourceType: document.sourceType });
                      setError("");
                    }} />
                  <p className="text-xs text-slate-600">Building the curriculum sends resume excerpts to your selected AI provider.</p>
                  <Button disabled={!!busy || !canUseCoach || resume.trim().length < 20} onClick={() => void run("Building curriculum", mapResume)}>Build curriculum</Button>
                </div>
              </details>
              <form className="flex gap-2" onSubmit={(event) => {
                event.preventDefault();
                if (!claimLabel.trim()) return;
                const claim = { id: newId(), label: claimLabel.trim(), evidence: "" };
                void run("Adding topic", async () => {
                  await updatePreferences({ coach: { ...workspace, claims: [...workspace.claims, claim] } });
                  setChosenCheckId(JSON.stringify([claim.id, undefined]));
                  setClaimLabel("");
                });
              }}>
                <Input aria-label="Add a curriculum topic" placeholder="Add a topic the coach missed" maxLength={160} value={claimLabel} disabled={!!busy || !hydrated} onChange={(event) => setClaimLabel(event.target.value)} />
                <Button type="submit" variant="outline" disabled={!!busy || !hydrated || !claimLabel.trim()}>Add</Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Coaching settings</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <label className="block space-y-1 text-sm font-medium">
                <span>Language to study</span>
                <Select value={languageCode} disabled={!!busy || !hydrated} onChange={(event) => {
                  const choice = event.target.value as CodingLanguage;
                  void run("Saving language", () => updatePreferences({ coachLanguage: choice }));
                }}>
                  {Object.entries(languageNames).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                </Select>
              </label>
              <label className="block space-y-1 text-sm font-medium">
                <span>Coaching model</span>
                <Select value={preferredId} disabled={!!busy || !hydrated || localStatus === null} onChange={(event) => {
                  const id = event.target.value;
                  void run("Saving model choice", () => updatePreferences({
                    coachProviderConfigId: id === pendingLocalOption ? undefined : id,
                  }));
                }}>
                  <option value="">Use app provider settings</option>
                  {bridgeConfig && <option value={pendingLocalOption}>Automatic · Groq while local Qwen downloads</option>}
                  {localModel && <option value={localOption}>{localModel} · Local Ollama</option>}
                  {preferredId && !canUseCoach && <option value={preferredId}>Saved model unavailable</option>}
                  {configs.map((config) => <option key={config.id} value={config.id}>{config.name} · {config.selectedModel}</option>)}
                  {groqConfigs.map((config) => (
                    <option key={qwenOptionPrefix + config.id} value={qwenOptionPrefix + config.id}>
                      Qwen 3.8 27B · Groq · {config.name}
                    </option>
                  ))}
                </Select>
              </label>
              {useLocalModel && localModel && <p className="text-xs text-slate-600">Coaching runs on this device without a cloud quota.</p>}
              {localStatus?.model && !localStatus.installed && (
                <p className="text-xs text-slate-600">{useBridge
                  ? "Groq Qwen and a backup model are available while local Qwen installs."
                  : "Local Qwen will be available after Ollama finishes installing it."}</p>
              )}
              <Link href="/settings/providers" className="text-xs font-medium text-brand underline">Add a free or local model</Link>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Progress</CardTitle><CardDescription>Review your grades and repeat the topics that need work.</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              {workspace.attempts.length ? (
                <ul className="divide-y text-sm">
                  {workspace.attempts.slice(0, 8).map((attempt) => (
                    <li key={attempt.id} className="py-2">
                      <p className="font-medium">{attempt.title}</p>
                      <p className="text-xs text-slate-600">{new Date(attempt.completedAt).toLocaleDateString()} · {laneLabel(attempt.lane)} · {attempt.feedback.grade === undefined ? ratings[attempt.feedback.rating] : `${attempt.feedback.grade}/100`}</p>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-slate-600">Complete your first drill to establish a baseline.</p>}
              <Link href="/interview/new" className={buttonVariants({ variant: "outline", size: "sm" })}>Try a mock interview</Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
