"use client";

import { liveQuery } from "dexie";
import { ArrowUpRight, Bell, FileText, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { toggleRole } from "@/components/jobs/role-picker";
import { DailyShortlist } from "@/components/jobs/daily-shortlist";
import { JobAlerts } from "@/components/jobs/job-alerts";
import { JobCard } from "@/components/jobs/job-card";
import { JobFilters } from "@/components/jobs/job-filters";
import { SavedJobs } from "@/components/jobs/saved-jobs";
import { useJobSearch, type JobSort } from "@/components/jobs/use-job-search";
import { QuillMascot } from "@/components/QuillMascot";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { SavedDocuments } from "@/components/saved-documents";
import { Button, buttonVariants } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Input, Select, Textarea } from "@/components/ui/input";
import { readApiResult } from "@/lib/api-client";
import { db, saveDocument } from "@/lib/db/dexie";
import { extractDocument } from "@/lib/document-upload";
import { buildJobFitProfile, resumeRoleQueries, type JobFitProfile } from "@/lib/job-fit";
import { confirmedRejections, explainShortlist, resumeEvidence } from "@/lib/job-shortlist";
import { fetchJobWatch } from "@/lib/job-watch-client";
import {
  restoreJobFilters, startingJobFilters, webJobSearchUrl,
  type JobApplication, type JobPosting, type JobSearchFilters, type JobWatchStatus,
} from "@/lib/job-search";
import { newId } from "@/lib/utils";
import styles from "./jobs.module.css";

const pageSize = 20;
const quickRoles = [
  ["", "All roles"], ["software", "Engineering"], ["ai", "AI & ML"], ["science", "Data Science"], ["data", "Data"],
  ["product", "Product"], ["design", "Design"], ["marketing", "Marketing"], ["operations", "Operations"],
] as const;
const views = [["find", "Find jobs"], ["daily", "Daily shortlist"], ["saved", "Saved"], ["alerts", "Alerts"]] as const;
type View = typeof views[number][0];

export default function JobsPage() {
  const router = useRouter();
  const [savingRole, setSavingRole] = useState(false);
  const [view, setView] = useState<View>("find");
  const [filters, setFilters] = useState<JobSearchFilters>();
  const [sort, setSort] = useState<JobSort>("best");
  const [limit, setLimit] = useState(pageSize);
  const [resume, setResume] = useState<{ name: string; profile?: JobFitProfile; evidence?: string[]; originalText?: string }>();
  const [resumeOpen, setResumeOpen] = useState(false);
  const [readingResume, setReadingResume] = useState(false);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [watch, setWatch] = useState<JobWatchStatus>();
  const [savingWatch, setSavingWatch] = useState(false);
  const [error, setError] = useState("");
  const [filterKey, setFilterKey] = useState(0);
  const started = useRef(false);
  const { results, loading, error: searchError, retry } = useJobSearch(filters, sort, limit, view === "find");
  const roles = filters?.roles ?? (filters?.appliedAI ? ["ai"] : []);

  useEffect(() => {
    const subscription = liveQuery(() => Promise.all([
      db.jobSearch.get("filters"), db.jobSearch.get("resume"), db.jobApplications.orderBy("updatedAt").reverse().toArray(),
    ])).subscribe({
      next: ([settings, file, tracked]) => {
        setResume(file?.id === "resume" ? { name: file.file.name, profile: file.matchProfile, originalText: file.originalText, evidence: file.evidence } : undefined);
        setApplications(tracked);
        if (started.current) return;
        started.current = true;
        const params = new URLSearchParams(window.location.search);
        if (params.get("view") === "saved") setView("saved");
        const focus = params.get("focus");
        const india = { ...startingJobFilters, locations: ["India", "Remote"], workFromCountry: "India" };
        setFilters(focus === "ai-india" ? { ...india, roles: ["ai"] }
          : focus === "india" ? india
          : settings?.id === "filters" ? restoreJobFilters(settings.filters)
          : startingJobFilters);
      },
      error: () => {
        setError("Your saved jobs could not be opened in this browser.");
        setFilters((current) => current ?? startingJobFilters);
      },
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetchJobWatch({ signal: controller.signal });
        setWatch(await readApiResult<JobWatchStatus>(response, "Could not check your alert."));
      } catch {
        // Searching still works without alerts.
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), view === "alerts" ? 10_000 : 60_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, [view]);

  function change(update: Partial<JobSearchFilters>) {
    if (!filters) return;
    const next = { ...filters, ...update };
    setError("");
    setFilters(next);
    setLimit(pageSize);
    void db.jobSearch.put({ id: "filters", filters: next }).catch(() => {});
  }

  async function readResume(file: File, savedText?: string, applyToSearch = true) {
    setError("");
    setReadingResume(true);
    try {
      if (!/\.(pdf|docx|txt)$/i.test(file.name) || file.size === 0 || file.size > 5 * 1024 * 1024) {
        throw new Error("Choose a PDF, DOCX, or TXT resume up to 5 MB.");
      }
      const text = savedText ?? (/\.txt$/i.test(file.name) ? await file.text() : (await extractDocument(file)).text);
      const profile = buildJobFitProfile(text);
      if (!profile.roles.length && !profile.skills.length) {
        throw new Error("No job title or skill was found in that resume. Choose one whose text can be selected and copied.");
      }
      await db.jobSearch.put({ id: "resume", file, matchProfile: profile, originalText: text, evidence: resumeEvidence(text) });
      setResumeOpen(false);
      if (applyToSearch) change({ resumeFit: profile });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not read that resume.");
    } finally {
      setReadingResume(false);
    }
  }

  async function saveJob(job: JobPosting) {
    setError("");
    try {
      await db.transaction("rw", db.jobApplications, async () => {
        if (await db.jobApplications.get(job.id)) return;
        await db.jobApplications.add({ id: job.id, job, status: "saved", updatedAt: new Date().toISOString() });
      });
    } catch {
      setError("Could not save that job on this device.");
    }
  }

  async function prepare(job: JobPosting, destination: "practice" | "resume-review" = "practice") {
    setError("");
    try {
      const text = job.source === "manual" ? job.description ?? "" : `${job.title}
${job.board}

${job.description ?? ""}`;
      const document = await saveDocument({
        kind: "jd", sourceType: "text",
        title: job.source === "manual" ? job.title : `${job.title} · ${job.board}`,
        text: text.slice(0, 50000),
      });
      router.push(`/${destination}?jd=${encodeURIComponent(document.id)}`);
    } catch {
      setError("Could not open that job description.");
    }
  }

  useEffect(() => {
    let stopped = false;
    async function sync() {
      try {
        const response = await fetchJobWatch({}, true);
        if (!response.ok || stopped) return;
        const decisions = (await response.json() as JobWatchStatus).latest?.decisions;
        if (!decisions?.length || stopped) return;
        await db.transaction("rw", db.jobApplications, async () => {
          for (const item of confirmedRejections(await db.jobApplications.toArray(), decisions)) {
            await db.jobApplications.update(item.id, { status: "rejected", updatedAt: new Date().toISOString() });
          }
        });
      } catch { /* A failed sync leaves the local tracker unchanged. */ }
    }
    void sync();
    const timer = window.setInterval(sync, 300000);
    return () => { stopped = true; window.clearInterval(timer); };
  }, []);

  async function saveTarget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRole) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get("title") ?? "").trim();
    const description = String(data.get("description") ?? "").trim();
    const url = String(data.get("link") ?? "").trim();
    if (url && (!URL.canParse(url) || new URL(url).protocol !== "https:" || new URL(url).username || new URL(url).password)) {
      setError("Enter a secure job link starting with https://");
      return;
    }
    if (!title || !description) {
      setError("Enter a role title and paste the job description.");
      return;
    }

    setError("");
    setSavingRole(true);
    try {
      const id = `manual-${newId()}`;
      const job: JobPosting = {
        id, title, description, source: "manual", board: String(data.get("company") ?? "").trim() || "Pasted description",
        locations: [], workplaceType: "", minimumYears: null, annualSalaries: [], jobUrl: url, applyUrl: url,
      };
      await db.jobApplications.add({ id, job, status: "saved", updatedAt: new Date().toISOString() });
      form.reset();
      setView("saved");
    } catch {
      setError("Could not save that target role in this browser.");
    } finally {
      setSavingRole(false);
    }
  }

  async function saveWatch(settings: JobWatchStatus["settings"]) {
    setError("");
    setSavingWatch(true);
    try {
      const response = await fetchJobWatch({ method: "PUT", body: JSON.stringify(settings) });
      setWatch(await readApiResult<JobWatchStatus>(response, "Could not change your alert."));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not change your alert.");
    } finally {
      setSavingWatch(false);
    }
  }

  const saved = new Set(applications.map(({ id }) => id));
  const newCount = watch?.latest?.newJobIds?.filter((id) => !saved.has(id)).length ?? 0;
  const counts: Record<View, number> = { find: 0, daily: 0, saved: applications.length, alerts: newCount };
  const matching = !!filters?.resumeFit;
  const employers = results?.employers;
  const boards = (results?.sources.length ?? 1) - 1;

  const jobList = (jobs: JobPosting[], newIds?: Set<string>, shortlistFilters?: JobSearchFilters) => (
    <ul className={styles.feedList}>
      {jobs.map((job) => (
        <JobCard key={job.id} job={job} isNew={newIds?.has(job.id)} isSaved={saved.has(job.id)} resumeSkills={resume?.profile?.skills}
          originalText={shortlistFilters ? resume?.originalText : undefined}
          shortlist={shortlistFilters ? explainShortlist(job, shortlistFilters, resume?.evidence ?? []) : undefined}
          onSave={() => void saveJob(job)} onPractice={() => void prepare(job)} />
      ))}
    </ul>
  );

  return (
    <WorkspacePage guidance={view === "find" ? "Found something promising? Save the job and we can practice for it together." : undefined}>
      <div className={styles.board}>
        {view === "find" ? (
          <header className={styles.masthead}>
            <div>
              <h1 className="display-title">Find your next role</h1>
              <p className={styles.intro}>Browse openings from company career pages, startups, and remote job boards.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/jobs/auto-apply" className={buttonVariants()}>Auto Apply <ArrowUpRight className="size-4" aria-hidden /></Link>
              <Button variant="secondary" onClick={() => setView("saved")}>Paste a job description</Button>
              <Button className={styles.heroAction} variant="outline" onClick={() => setView("daily")}>
                Build my shortlist <ArrowUpRight className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </header>
        ) : <h1 className="sr-only">Jobs</h1>}
        <nav aria-label="Jobs" className={styles.tabs}>
          {views.map(([id, label]) => (
            <button key={id} type="button" aria-current={view === id ? "page" : undefined} onClick={() => setView(id)}>
              {label}{counts[id] > 0 && <b>{counts[id]}</b>}
            </button>
          ))}
        </nav>
        {error && <Alert variant="error">{error}</Alert>}

        {view === "find" && filters && (
          <>
            <div className={styles.discovery}>
              <div className={styles.categories} aria-label="Browse by role" role="group">
                {quickRoles.map(([id, label]) => {
                  const active = id ? roles.includes(id) : !roles.length;
                  return (
                    <button key={id} type="button" aria-pressed={active}
                      onClick={() => {
                        const next = toggleRole(roles, id);
                        change({ roles: next.length ? next : undefined, appliedAI: undefined });
                      }}>{label}</button>
                  );
                })}
              </div>
              <JobFilters key={filterKey} filters={filters} onChange={change} resumeMatch={
                <Button type="button" variant="outline" aria-pressed={matching} disabled={readingResume}
                  className={matching ? "border-brand/30 bg-[var(--brand-tint)] text-brand" : undefined}
                  onClick={() => {
                    if (matching) change({ resumeFit: undefined });
                    else if (resume?.profile) change({ resumeFit: resume.profile });
                    else setResumeOpen((open) => !open);
                  }}>
                  <FileText className="size-4" aria-hidden="true" /> {matching ? "Matches my resume" : "Match my resume"}
                </Button>
              } />
            </div>
            {(resumeOpen || matching) && (
              <details open={resumeOpen || undefined} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
                <summary className="cursor-pointer font-medium [overflow-wrap:anywhere]">{resume ? `Using ${resume.name}` : "Choose your resume"}</summary>
                <div className="mt-3 space-y-3">
                  <p className="text-slate-600">Mocklith reads job titles and skills. PDF and DOCX files are processed by your Mocklith server and saved on this device.</p>
                  <label className="block font-medium">
                    <span className="mb-1 block">{readingResume ? "Reading your resume…" : resume ? "Use another resume" : "Upload a resume"}</span>
                    <Input type="file" className="h-auto py-2" accept=".pdf,.docx,.txt" disabled={readingResume} onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void readResume(file);
                    }} />
                  </label>
                  <SavedDocuments kind="resume" disabled={readingResume} onLoad={async ({ file, text }) => { if (file) await readResume(file, text); }} />
                </div>
              </details>
            )}

            <section aria-labelledby="job-results" aria-busy={loading} className={styles.feed}>
              <div className={styles.feedHeading}>
                <h2 id="job-results" aria-live="polite">
                  {results ? `${results.total.toLocaleString()} ${results.total === 1 ? "matching job" : "matching jobs"}` : "Finding jobs…"}
                  {loading && <Loader2 className="ml-2 inline size-3.5 animate-spin" aria-label="Searching" />}
                </h2>
                {matching && (
                  <Select aria-label="Order" className="h-11 w-auto bg-white sm:h-10" value={sort} onChange={(event) => setSort(event.target.value === "newest" ? "newest" : "best")}>
                    <option value="best">Best match first</option>
                    <option value="newest">Newest first</option>
                  </Select>
                )}
              </div>
              {employers && (
                <div className={styles.sideNote}>
                  {employers.loading ? (
                    <>
                      <p>{employers.read.toLocaleString()} of {employers.total.toLocaleString()} career pages checked</p>
                      <progress className={styles.indexProgress} aria-label="Career pages read" max={employers.total} value={employers.read} />
                    </>
                  ) : employers.read ? (
                    <p>From {employers.read.toLocaleString()} company career pages{boards > 0 && ` and ${boards} job ${boards === 1 ? "board" : "boards"}`}, refreshed daily.</p>
                  ) : <p className="text-amber-900">Company career pages did not answer. Mocklith keeps trying, so check your connection or come back in a few minutes.</p>}
                </div>
              )}
              {searchError && (
                <Alert variant="error" className="flex flex-wrap items-center justify-between gap-3">
                  {searchError} <Button variant="outline" onClick={retry}>Try again</Button>
                </Alert>
              )}
              {results && jobList(results.jobs)}
              {results && !results.total && !loading && !employers?.loading && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
                  <p className="font-semibold">Nothing matches all of that</p>
                  <p className="mt-1 text-sm text-slate-600">Try fewer words, another place, or clear the filters.</p>
                  <Button className="mt-4 min-h-11" variant="outline" onClick={() => {
                    change({ ...startingJobFilters, roles: undefined, workplace: undefined, postedWithinDays: undefined, employerOnly: undefined, appliedAI: undefined, resumeFit: undefined });
                    setFilterKey((key) => key + 1);
                  }}>Clear everything</Button>
                </div>
              )}
              {results && results.total > results.jobs.length && (
                <Button variant="outline" className="min-h-12 w-full" disabled={loading || limit >= 200} onClick={() => setLimit((count) => Math.min(200, count + pageSize))}>
                  {limit >= 200 ? "Add a filter to see the rest" : "Show more jobs"}
                </Button>
              )}
              <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 pt-2 text-sm">
                <a target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-medium text-brand underline sm:min-h-8"
                  href={webJobSearchUrl(filters.keywords || (filters.resumeFit && resumeRoleQueries(filters.resumeFit)[0]) || "", filters.locations[0], filters.workFromCountry)}>
                  Search more job sites
                </a>
                <button type="button" onClick={() => setView("alerts")} className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 font-medium text-brand underline">
                  <Bell className="size-4" aria-hidden="true" /> Alert me about new ones
                </button>
              </div>
            </section>
          </>
        )}
        {view === "daily" && (
          <DailyShortlist initialFilters={filters} profile={resume?.profile} renderJobs={jobList} resumePicker={
            <div className="space-y-2 text-sm">
              <label className="block font-medium">
                <span className="mb-1 block">{readingResume ? "Reading your résumé…" : resume ? `Using ${resume.name}. Replace résumé` : "Upload your résumé"}</span>
                <Input type="file" className="h-auto py-2" accept=".pdf,.docx,.txt" disabled={readingResume} onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void readResume(file, undefined, false);
                }} />
              </label>
              <SavedDocuments kind="resume" disabled={readingResume} onLoad={async ({ file, text }) => { if (file) await readResume(file, text, false); }} />
              <p className="text-slate-600">PDF and DOCX files are processed by your Mocklith server. Extracted accomplishments are saved in this browser.</p>
            </div>
          } />
        )}
        {view === "saved" && (
          <div className="space-y-5">
            <section className="editorial-panel p-4 sm:p-5" aria-labelledby="paste-job">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="paste-job" className="text-lg font-bold">Add a target role</h2>
                <QuillMascot className="[--quill-width:3rem]" mood="encouraging" message="Paste the description to practice for the actual role." />
              </div>
              <form className="mt-4 space-y-3" onSubmit={(event) => void saveTarget(event)}>
                <label className="block text-sm font-semibold">Role title <Input className="mt-1" name="title" required maxLength={100} /></label>
                <label className="block text-sm font-semibold">Company (optional)<Input className="mt-1" name="company" maxLength={120} /></label>
                <label className="block text-sm font-semibold">Job link (optional)<Input className="mt-1" type="url" name="link" maxLength={2048} /></label>
                <label className="block text-sm font-semibold">Job description <Textarea className="mt-1" name="description" required rows={4} maxLength={50000} /></label>
                <Button type="submit" disabled={savingRole}>{savingRole ? "Saving…" : "Save target role"}</Button>
              </form>
            </section>
            <SavedJobs applications={applications} onBrowse={() => setView("find")} onPractice={(job) => void prepare(job)} onReview={(job) => void prepare(job, "resume-review")} />
          </div>
        )}
        {view === "alerts" && filters && (
          <JobAlerts watch={watch} filters={filters} busy={savingWatch} onSave={(settings) => void saveWatch(settings)} renderJobs={jobList} />
        )}
      </div>
    </WorkspacePage>
  );
}
