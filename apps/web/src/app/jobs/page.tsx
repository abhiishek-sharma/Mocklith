"use client";

import { liveQuery } from "dexie";
import { Bell, FileText, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { JobAlerts } from "@/components/jobs/job-alerts";
import { JobCard } from "@/components/jobs/job-card";
import { JobFilters } from "@/components/jobs/job-filters";
import { SavedJobs } from "@/components/jobs/saved-jobs";
import { useJobSearch, type JobSort } from "@/components/jobs/use-job-search";
import { AppShell } from "@/components/layout/app-shell";
import { SavedDocuments } from "@/components/saved-documents";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Input, Select } from "@/components/ui/input";
import { readApiResult } from "@/lib/api-client";
import { db, saveDocument } from "@/lib/db/dexie";
import { extractDocument } from "@/lib/document-upload";
import { buildJobFitProfile, resumeRoleQueries, type JobFitProfile } from "@/lib/job-fit";
import { fetchJobWatch } from "@/lib/job-watch-client";
import {
  restoreJobFilters, startingJobFilters, webJobSearchUrl,
  type JobApplication, type JobPosting, type JobSearchFilters, type JobWatchStatus,
} from "@/lib/job-search";
import { cn } from "@/lib/utils";

const pageSize = 20;
const views = [["find", "Find jobs"], ["saved", "Saved"], ["alerts", "Alerts"]] as const;
type View = typeof views[number][0];

export default function JobsPage() {
  const router = useRouter();
  const [view, setView] = useState<View>("find");
  const [filters, setFilters] = useState<JobSearchFilters>();
  const [sort, setSort] = useState<JobSort>("best");
  const [limit, setLimit] = useState(pageSize);
  const [resume, setResume] = useState<{ name: string; profile?: JobFitProfile }>();
  const [resumeOpen, setResumeOpen] = useState(false);
  const [readingResume, setReadingResume] = useState(false);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [watch, setWatch] = useState<JobWatchStatus>();
  const [savingWatch, setSavingWatch] = useState(false);
  const [error, setError] = useState("");
  const [filterKey, setFilterKey] = useState(0);
  const started = useRef(false);
  const { results, loading, error: searchError, retry } = useJobSearch(filters, sort, limit, view === "find");

  useEffect(() => {
    const subscription = liveQuery(() => Promise.all([
      db.jobSearch.get("filters"), db.jobSearch.get("resume"), db.jobApplications.orderBy("updatedAt").reverse().toArray(),
    ])).subscribe({
      next: ([settings, file, tracked]) => {
        setResume(file?.id === "resume" ? { name: file.file.name, profile: file.matchProfile } : undefined);
        setApplications(tracked);
        if (started.current) return;
        started.current = true;
        const focus = new URLSearchParams(window.location.search).get("focus");
        setFilters(focus === "ai-india" ? { ...startingJobFilters, roles: ["ai"] }
          : focus !== "india" && settings?.id === "filters" ? restoreJobFilters(settings.filters)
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

  async function readResume(file: File, savedText?: string) {
    setError("");
    setReadingResume(true);
    try {
      if (!/\.(pdf|docx|txt)$/i.test(file.name) || file.size === 0 || file.size > 5 * 1024 * 1024) {
        throw new Error("Choose a PDF, DOCX, or TXT resume up to 5 MB.");
      }
      const profile = buildJobFitProfile(savedText ?? (await extractDocument(file)).text);
      if (!profile.roles.length && !profile.skills.length) {
        throw new Error("No job title or skill was found in that resume. Choose one whose text can be selected and copied.");
      }
      await db.jobSearch.put({ id: "resume", file, matchProfile: profile });
      setResumeOpen(false);
      change({ resumeFit: profile });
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

  async function practice(job: JobPosting) {
    setError("");
    try {
      await saveDocument({
        kind: "jd", sourceType: "text", title: `${job.title} · ${job.board}`, text: `${job.title}\n${job.board}\n\n${job.description ?? ""}`,
      });
      router.push("/interview/new");
    } catch {
      setError("Could not save that job description on this device.");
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
  const counts: Record<View, number> = { find: 0, saved: applications.length, alerts: newCount };
  const matching = !!filters?.resumeFit;
  const employers = results?.employers;
  const boards = (results?.sources.length ?? 1) - 1;

  const jobList = (jobs: JobPosting[], newIds?: Set<string>) => (
    <ul className="space-y-3">
      {jobs.map((job) => (
        <JobCard key={job.id} job={job} isNew={newIds?.has(job.id)} isSaved={saved.has(job.id)} resumeSkills={resume?.profile?.skills}
          onSave={() => void saveJob(job)} onPractice={() => void practice(job)} />
      ))}
    </ul>
  );

  return (
    <AppShell title="Jobs" subtitle="Open jobs straight from company career pages. Closed ones are taken off the list.">
      <div className="max-w-5xl space-y-4">
        <nav aria-label="Jobs" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-200/60 p-1 sm:inline-grid sm:min-w-96">
          {views.map(([id, label]) => (
            <button key={id} type="button" aria-current={view === id ? "page" : undefined} onClick={() => setView(id)}
              className={cn("min-h-11 cursor-pointer rounded-lg px-3 text-sm font-medium sm:min-h-10", view === id ? "bg-white text-slate-950 shadow-sm" : "text-slate-700 hover:text-slate-950")}>
              {label}{counts[id] > 0 && <span className="ml-1.5 rounded-full bg-brand px-1.5 py-0.5 text-xs text-white tabular-nums">{counts[id]}</span>}
            </button>
          ))}
        </nav>
        {error && <Alert variant="error">{error}</Alert>}

        {view === "find" && filters && (
          <>
            <JobFilters key={filterKey} filters={filters} onChange={change} resumeMatch={
              <Button type="button" variant="outline" aria-pressed={matching} disabled={readingResume}
                className={cn("h-11 shrink-0 rounded-full sm:h-10", matching && "border-brand bg-brand/5 text-brand")}
                onClick={() => {
                  if (matching) change({ resumeFit: undefined });
                  else if (resume?.profile) change({ resumeFit: resume.profile });
                  else setResumeOpen((open) => !open);
                }}>
                <FileText className="size-4" aria-hidden="true" /> {matching ? "Matches my resume" : "Match my resume"}
              </Button>
            } />
            {(resumeOpen || matching) && (
              <details open={resumeOpen || undefined} className="rounded-2xl border border-slate-200 bg-white p-4 text-sm">
                <summary className="cursor-pointer font-medium [overflow-wrap:anywhere]">{resume ? `Using ${resume.name}` : "Choose your resume"}</summary>
                <div className="mt-3 space-y-3">
                  <p className="text-slate-600">Mocklith reads the job titles and skills in it. The file stays on this device.</p>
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

            <section aria-labelledby="job-results" aria-busy={loading} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <h2 id="job-results" className="text-lg font-semibold" aria-live="polite">
                  {results ? `${results.total.toLocaleString()} ${results.total === 1 ? "job" : "jobs"}` : "Finding jobs…"}
                  {loading && <Loader2 className="ml-2 inline size-4 animate-spin text-slate-500" aria-label="Searching" />}
                </h2>
                {matching && (
                  <Select aria-label="Order" className="h-11 w-auto bg-white sm:h-10" value={sort} onChange={(event) => setSort(event.target.value === "newest" ? "newest" : "best")}>
                    <option value="best">Best match first</option>
                    <option value="newest">Newest first</option>
                  </Select>
                )}
              </div>
              {employers && (
                <div className="text-xs text-slate-600">
                  {employers.loading ? (
                    <>
                      <p>Reading career pages: {employers.read} of {employers.total}. More jobs appear as they come in.</p>
                      <progress className="mt-1.5 h-1.5 w-full accent-brand" aria-label="Career pages read" max={employers.total} value={employers.read} />
                    </>
                  ) : employers.read ? (
                    <p>From {employers.read} company career pages{boards > 0 && ` and ${boards} job ${boards === 1 ? "board" : "boards"}`}, checked every 30 minutes.</p>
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
        {view === "saved" && <SavedJobs applications={applications} onBrowse={() => setView("find")} />}
        {view === "alerts" && filters && (
          <JobAlerts watch={watch} filters={filters} busy={savingWatch} onSave={(settings) => void saveWatch(settings)} renderJobs={jobList} />
        )}
      </div>
    </AppShell>
  );
}
