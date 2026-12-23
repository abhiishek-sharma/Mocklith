"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileUp, Github, Loader2 } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { SavedDocuments } from "@/components/saved-documents";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert } from "@/components/ui/feedback";
import { Input, Textarea } from "@/components/ui/input";
import { postJson } from "@/lib/api-client";
import type { SavedDocument } from "@/lib/db/dexie";
import { extractDocument } from "@/lib/document-upload";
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
  edits: Array<{ section: string; change: string; reason: string; repository: string; source_excerpt?: string; unsupported_figures?: string[] }>;
  draft?: {
    name: string;
    contact: string[];
    sections: Array<{
      title: string;
      entries: Array<{ title: string; subtitle: string; dates: string; bullets: string[] }>;
    }>;
  };
  unsupported_figures?: string[];
  latex: string;
}

export default function ResumePage() {
  const router = useRouter();
  const { providerConfigs, preferences, updatePreferences } = useAppStore();
  const [profileInput, setProfileInput] = useState<string | null>(null);
  const profile = profileInput ?? preferences.githubProfile ?? "";
  const [token, setToken] = useState("");
  const [resumeText, setResumeText] = useState("");
  const [resumeSource, setResumeSource] = useState<Pick<SavedDocument, "sourceType" | "file">>({ sourceType: "text" });
  const [snapshot, setSnapshot] = useState<GitHubSnapshot | null>(null);
  const [review, setReview] = useState<ResumeReview | null>(null);
  const [busy, setBusy] = useState<"import" | "upload" | "review" | "profile" | null>(null);
  const [error, setError] = useState("");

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
    if (!configs.length) throw new Error("Add an enabled model in AI Providers first.");
    const text = resumeText.trim();
    if (text.length < 20 || text.length > 50000) {
      throw new Error("Enter 20 to 50,000 characters of resume text.");
    }
    const result = await postJson<ResumeReview>("/api/v1/analysis/resume/review", {
      resume_text: text,
      evidence: snapshot?.review_evidence ?? [],
      provider_configs: configs.map(toRuntimeProviderPayload),
      allow_fallback: preferences.allowProviderFallback,
    }, "Resume review failed");
    setReview(result);
  }

  return (
    <AppShell title="Resume Review" subtitle="Find changes backed by your work and export an sb2nov resume for Overleaf.">
      <div className="space-y-6">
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
                Review sends your resume and a short summary of up to ten imported repositories to your AI provider.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-300 bg-neutral-100 px-4 py-2 text-sm font-medium text-brand hover:bg-neutral-200 focus-within:ring-2 focus-within:ring-brand">
                {busy === "upload" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileUp className="h-4 w-4" />}
                Upload PDF, DOCX, or TXT
                <input
                  type="file"
                  className="sr-only"
                  accept=".pdf,.docx,.txt"
                  disabled={busy !== null}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = "";
                    if (file) void run("upload", async () => {
                      const { text, source_type } = await extractDocument(file);
                      setResumeText(text);
                      setResumeSource({ file, sourceType: source_type });
                      setReview(null);
                    });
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
              <CardTitle>Suggested Updates</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ul className="grid gap-3 lg:grid-cols-2">
                {review.edits.map((edit, index) => (
                  <li key={index} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                    <p className="text-sm font-semibold">{edit.section}</p>
                    {edit.source_excerpt && (
                      <blockquote className="mt-2 border-l-2 pl-3 text-sm text-slate-600">
                        <span className="font-medium">Original</span>
                        <p>{edit.source_excerpt}</p>
                      </blockquote>
                    )}
                    <p className="mt-1 text-sm">{edit.change}</p>
                    <p className="mt-1 text-sm text-slate-600">{edit.reason}</p>
                    {!!edit.unsupported_figures?.length && (
                      <p className="mt-1 text-sm font-medium text-amber-800">
                        Not in your resume: {edit.unsupported_figures.join(", ")}. Use it only if it is true.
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
              {!!review.unsupported_figures?.length && (
                <Alert variant="warning">
                  The AI wrote figures that are not in your resume: {review.unsupported_figures.join(", ")}. Correct or remove
                  them before you send this draft to anyone.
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
    </AppShell>
  );
}
