"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileUp, Github, Loader2 } from "lucide-react";
import { QuillMascot } from "@/components/QuillMascot";
import { ScoreRing } from "@/components/ui/score";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { SavedDocuments } from "@/components/saved-documents";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Input, Textarea } from "@/components/ui/input";
import { postJson } from "@/lib/api-client";
import { db, saveDocument, type SavedDocument } from "@/lib/db/dexie";
import { extractDocument } from "@/lib/document-upload";
import { jobGaps } from "@/lib/job-gaps";
import { toRuntimeProviderPayload } from "@/lib/mappers";
import { downloadFile } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";

interface GitHubSnapshot {
  profile: { login: string };
  repositories: Array<{ history_complete: boolean }>;
  commit_count: number;
  complete: boolean;
  warnings: string[];
  review_evidence: Array<{ repository: string }>;
}

interface ResumeReview {
  edits: Array<{ section: string; change: string; reason: string; repository: string; source_excerpt?: string; unsupported_figures?: string[]; warnings?: string[] }>;
  draft?: {
    name: string;
    contact: string[];
    sections: Array<{
      title: string;
      entries: Array<{ title: string; subtitle: string; dates: string; bullets: string[] }>;
    }>;
  };
  unsupported_figures?: string[];
  /** Where the draft says something the resume does not, or leaves something out. */
  warnings?: Array<{ kind: string; text: string; message: string }>;
  latex: string;
}

export default function ResumePage() {
  const router = useRouter();
  const { providerConfigs, preferences, updatePreferences } = useAppStore();
  const [profileInput, setProfileInput] = useState<string | null>(null);
  const profile = profileInput ?? preferences.githubProfile ?? "";
  const [token, setToken] = useState("");
  const [target, setTarget] = useState("");
  const [resumeText, setResumeText] = useState("");
  const [resumeSource, setResumeSource] = useState<Pick<SavedDocument, "sourceType" | "file">>({ sourceType: "text" });
  const [snapshot, setSnapshot] = useState<GitHubSnapshot | null>(null);
  const [review, setReview] = useState<ResumeReview | null>(null);
  const [busy, setBusy] = useState<"import" | "upload" | "review" | "profile" | null>(null);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("jd");
    if (!id) return;
    let active = true;
    void db.documents.get(id).then(doc => {
      if (!active) return;
      if (doc?.kind === "jd") setTarget(doc.text);
      else setError("That job is unavailable here. Paste the job description below.");
    }).catch(() => { if (active) setError("Could not open the saved job."); });
    return () => { active = false; };
  }, []);

  async function practice() {
    const jd = await saveDocument({ kind: "jd", sourceType: "text", text: target });
    const resume = await saveDocument({ kind: "resume", ...resumeSource, text: resumeText });
    router.push(`/practice?${new URLSearchParams({ jd: jd.id, resume: resume.id })}`);
  }

  async function run(operation: NonNullable<typeof busy>, action: () => Promise<void>) {
    setError("");
    setBusy(operation);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  function uploadResume(file: File) {
    if (busy) return;
    void run("upload", async () => {
      const { text, source_type } = await extractDocument(file);
      setResumeText(text);
      setResumeSource({ file, sourceType: source_type });
      setReview(null);
    });
  }

  async function importProfile() {
    const data = await postJson<GitHubSnapshot>("/api/v1/analysis/github", {
      profile: profile.trim(),
      token: token.trim() || undefined,
    }, "GitHub import failed");
    setToken("");
    setSnapshot(data);
    setReview(null);
    await updatePreferences({ githubProfile: data.profile.login });
    setProfileInput(null);
  }

  async function generateReview() {
    const configs = providerConfigs.filter((config) => config.enabled);
    const text = resumeText.trim();
    if (text.length < 20 || text.length > 50000) {
      throw new Error("Enter 20 to 50,000 characters of resume text.");
    }
    const result = await postJson<ResumeReview>("/api/v1/analysis/resume/review", {
      resume_text: text,
      job_description: target.trim(),
      evidence: snapshot?.review_evidence ?? [],
      provider_configs: configs.map(toRuntimeProviderPayload),
      allow_fallback: preferences.allowProviderFallback,
    }, "Resume review failed");
    setReview(result);
  }

  const gaps = review && target.trim() ? jobGaps(resumeText, target) : { required: [], other: [] };

  return (
    <WorkspacePage title="Resume Review" subtitle="Check your resume against a role, then practice with the same job description.">
      <div className="space-y-6">
        <QuillMascot scene="resume" mood={busy === "review" ? "thinking" : review ? "encouraging" : "greeting"}
          message={busy === "review" ? "I’m checking which edits your resume and project evidence can support." : review ? "Start with the changes you can back up with a concrete example." : "Drop in a resume or paste the text. Add GitHub if you want me to cite your work."} />

        {error && <Alert variant="error">{error}</Alert>}
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Github className="size-4 text-brand" /> GitHub Profile (optional)</CardTitle>
              <CardDescription>
                Import repository details and commits authored by this account across branches of its owned repositories.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void run("import", importProfile);
                }}
              >
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
                  <label className="space-y-1 text-sm font-medium">
                    <span>GitHub username or profile URL</span>
                    <Input
                      value={profile}
                      onChange={(event) => {
                        setProfileInput(event.target.value);
                        setSnapshot(null);
                        setReview(null);
                      }}
                      placeholder="https://github.com/your-name"
                      required
                      disabled={busy !== null}
                    />
                  </label>
                  <label className="space-y-1 text-sm font-medium">
                    <span>GitHub access token (optional)</span>
                    <Input
                      type="password"
                      autoComplete="off"
                      value={token}
                      onChange={(event) => setToken(event.target.value)}
                      placeholder="For private repos or higher rate limits"
                      disabled={busy !== null}
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={busy !== null}>
                    {busy === "import" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Github className="h-4 w-4" />}
                    {busy === "import" ? "Importing GitHub history…" : "Import GitHub"}
                  </Button>
                  {preferences.githubProfile && (
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={busy !== null}
                      onClick={() => void run("profile", async () => {
                        await updatePreferences({ githubProfile: "" });
                        setProfileInput(null);
                        setSnapshot(null);
                        setReview(null);
                        setToken("");
                      })}
                    >
                      Remove saved profile
                    </Button>
                  )}
                </div>
              </form>
              {snapshot && (
                <div className="space-y-3 border-t border-slate-200 pt-4">
                  <p className="text-sm" role="status">
                    {snapshot.profile.login} · {snapshot.repositories.length} repositories · {snapshot.commit_count} authored commits
                  </p>
                  {!snapshot.complete && <Alert variant="warning">Partial import. {snapshot.warnings.join(" ")}</Alert>}
                  <Button
                    variant="outline"
                    onClick={() => downloadFile(`github-${snapshot.profile.login}.json`, JSON.stringify(snapshot, null, 2), "application/json")}
                  >
                    <Download className="h-4 w-4" /> Export GitHub JSON
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="order-first lg:order-none">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><FileUp className="size-4 text-brand" /> Your Resume</CardTitle>
              <CardDescription>
                Review sends your resume, target job and any imported project evidence to {providerConfigs.some(c => c.enabled) ? "your selected AI provider" : "Quill on the Mocklith server"}.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <label className={`flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed px-4 py-4 text-center text-sm font-bold text-brand focus-within:ring-2 focus-within:ring-brand ${dragging ? "border-brand bg-sage" : "border-brand/30 bg-canvas hover:bg-sand"}`}
                onDragOver={(event) => {
                  if (!event.dataTransfer.types.includes("Files")) return;
                  event.preventDefault();
                  event.dataTransfer.dropEffect = busy ? "none" : "copy";
                  setDragging(!busy);
                }}
                onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false); }}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  const file = event.dataTransfer.files[0];
                  if (file) uploadResume(file);
                }}>
                {busy === "upload" ? <Loader2 className="size-5 animate-spin" /> : <FileUp className="size-5" />}
                <span>Upload PDF, DOCX, or TXT</span>
                <span className="font-normal text-body">Drag a file here or choose one</span>
                <input type="file" className="sr-only" accept=".pdf,.docx,.txt" disabled={busy !== null}
                  aria-label="Upload PDF, DOCX, or TXT"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) uploadResume(file);
                  }}
                />
              </label>
              <div>
                <label htmlFor="review-resume-text" className="text-sm font-medium">Resume text</label>
                <Textarea
                  id="review-resume-text"
                  value={resumeText}
                  onChange={(event) => {
                    setResumeText(event.target.value);
                    setResumeSource({ sourceType: "text" });
                    setReview(null);
                  }}
                  className="mt-1 max-sm:h-40"
                  rows={9}
                  disabled={busy !== null}
                />
              </div>
              <label className="block text-sm font-semibold">Target job description (optional)
                <Textarea className="mt-1 font-normal" rows={4} maxLength={50000} disabled={!!busy}
                  placeholder="Paste a job description, or choose a saved role from Jobs."
                  value={target} onChange={event => { setTarget(event.target.value); setReview(null); }} />
              </label>
              <SavedDocuments kind="resume" draft={{ text: resumeText, ...resumeSource }}
                disabled={busy !== null} onLoad={(document) => {
                  setResumeText(document.text);
                  setResumeSource({ file: document.file, sourceType: document.sourceType });
                  setReview(null);
                  setError("");
                }} />
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={busy !== null || !resumeText.trim()}
                  onClick={() => void run("review", generateReview)}
                >
                  {busy === "review" && <Loader2 className="h-4 w-4 animate-spin" />}
                  {busy === "review" ? "Reviewing…" : "Review Resume"}
                </Button>
                <Button
                  variant="outline"
                  disabled={busy !== null || resumeText.trim().length < 20 || resumeText.trim().length > 30000}
                  onClick={() => {
                    sessionStorage.setItem("mocklith-coach-resume", resumeText.trim());
                    router.push("/learn");
                  }}
                >
                  Study these skills
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {review && (
          <Card>
            <CardHeader>
              <CardTitle>Areas to Improve</CardTitle>
              <CardDescription>Compare your original wording with each suggested change.</CardDescription>
              {target.trim().length >= 20 && (
                <div className="flex flex-wrap items-center gap-3 rounded-xl bg-sage p-4">
                  <p className="flex-1 basis-60 text-sm">Save the job and original resume in this browser to use both in your mock interview.</p>
                  <Button disabled={!!busy} onClick={() => void run("profile", practice)}>Practice this role</Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-4">
              {(gaps.required.length > 0 || gaps.other.length > 0) && (
                <div className="rounded-xl border border-edge bg-sand p-4 text-sm">
                  <p className="font-semibold">Named in the job, not found in your resume</p>
                  {gaps.required.length > 0 && <p className="mt-1">Required: {gaps.required.join(", ")}</p>}
                  {gaps.other.length > 0 && <p className="mt-1">Also mentioned: {gaps.other.join(", ")}</p>}
                  <p className="mt-1 text-body">Add one only if you have really used it.</p>
                </div>
              )}
              {review.edits.length ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  {[
                    ["With a resume excerpt", review.edits.filter((edit) => edit.source_excerpt).length],
                    ["With GitHub evidence", review.edits.filter((edit) => edit.repository).length],
                  ].map(([label, count]) => (
                    <div key={label} className="flex items-center gap-3 rounded-2xl border border-edge bg-sage p-3">
                      <ScoreRing label={String(label)} value={100 * Number(count) / review.edits.length} />
                      <div><p className="text-sm font-bold">{label}</p><p className="mt-1 text-sm text-body">{count} of {review.edits.length} suggested edits</p></div>
                    </div>
                  ))}
                </div>
              ) : <p className="text-sm text-body">No edits were suggested for this draft.</p>}
              <ul className="grid gap-3 lg:grid-cols-2">
                {review.edits.map((edit, index) => (
                  <li key={index} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <p className="text-sm font-semibold">{edit.section}</p>
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <blockquote className="rounded-xl border border-edge bg-sand p-3 text-sm text-body">
                        <span className="font-bold text-ink">Original</span>
                        <p className="mt-1">{edit.source_excerpt || "No specific excerpt cited."}</p>
                      </blockquote>
                      <div className="rounded-xl border border-edge bg-sage p-3 text-sm">
                        <span className="font-bold text-brand">Suggested wording</span>
                        <p className="mt-1">{edit.change}</p>
                      </div>
                    </div>
                    <p className="mt-1 text-sm text-slate-600">{edit.reason}</p>
                    {!!edit.warnings?.length && (
                      <p className="mt-1 text-sm font-medium text-amber-800">
                        {edit.warnings.join(" ")} Use it only if it is true.
                      </p>
                    )}
                    {edit.repository && (
                      <a
                        className="mt-2 inline-block text-sm text-brand underline"
                        href={`https://github.com/${edit.repository}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {edit.repository}
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
        {review && (
          <Card>
            <CardHeader>
              <CardTitle>Resume draft</CardTitle>
              <CardDescription>
                Upload <code>main.tex</code> to Overleaf and choose XeLaTeX.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {!!review.warnings?.length && (
                <Alert variant="warning">
                  <p>Check these against your resume before you send this draft to anyone.</p>
                  <ul className="mt-2 list-disc space-y-1 pl-5">
                    {review.warnings.map((warning, index) => <li key={index}>{warning.message}</li>)}
                  </ul>
                </Alert>
              )}
              <Button onClick={() => downloadFile("main.tex", review.latex, "application/x-tex;charset=utf-8")}>
                <Download className="h-4 w-4" /> Download sb2nov LaTeX
              </Button>
              {review.draft && (
                <article aria-label="Resume draft preview" className="mx-auto max-w-3xl space-y-5 border p-4 text-sm sm:p-8">
                  <header className="text-center">
                    <h2 className="break-words text-xl font-semibold">{review.draft.name}</h2>
                    <p className="mt-1 break-words text-slate-600">{review.draft.contact.join(" · ")}</p>
                  </header>
                  {review.draft.sections.map((section, index) => (
                    <section key={index} className="space-y-3">
                      <h3 className="border-b pb-1 font-semibold">{section.title}</h3>
                      {section.entries.map((entry, entryIndex) => (
                        <div key={entryIndex} className="break-words">
                          <div className="flex flex-wrap justify-between gap-x-4">
                            <p className="font-medium">{entry.title}</p>
                            {entry.dates && <p className="text-slate-600">{entry.dates}</p>}
                          </div>
                          {entry.subtitle && <p className="text-slate-600">{entry.subtitle}</p>}
                          {entry.bullets.length > 0 && (
                            <ul className="mt-1 list-disc space-y-1 pl-5">
                              {entry.bullets.map((bullet, bulletIndex) => <li key={bulletIndex}>{bullet}</li>)}
                            </ul>
                          )}
                        </div>
                      ))}
                    </section>
                  ))}
                </article>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </WorkspacePage>
  );
}
