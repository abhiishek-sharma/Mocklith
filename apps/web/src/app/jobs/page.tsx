"use client";

import { liveQuery } from "dexie";
import { Bell, Bookmark, BriefcaseBusiness, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AppShell } from "@/components/layout/app-shell";
import { SavedDocuments } from "@/components/saved-documents";
import { Button, buttonVariants } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Input, Select, Textarea } from "@/components/ui/input";
import { db, saveDocument } from "@/lib/db/dexie";
import { readApiResult } from "@/lib/api-client";
import { extractDocument } from "@/lib/document-upload";
import { countryName } from "@/lib/job-eligibility";
import { buildJobFitProfile, resumeRoleQueries, type JobFitProfile } from "@/lib/job-fit";
import { indiaJobPortals, indiaPortalSearchUrl, portalRefreshMinutes } from "@/lib/job-source-catalog";
import {
  addJobLocation,
  compareJobListings,
  defaultJobSearchFilters,
  groupJobsByLocation,
  jobApplicationStatuses,
  jobFreshnessOptions,
  jobRoleQueries,
  jobWatchHours,
  jobWorkModes,
  matchesJobFilters,
  rankJob,
  quickWatchHours,
  restoreJobFilters,
  webJobSearchUrl,
  watchFrequencyLabel,
  withIndiaAIFocus,
  type JobApplication,
  type JobApplicationStatus,
  type JobPosting,
  type JobSearchFilters,
  type JobSearchResult,
  type JobWatchStatus,
} from "@/lib/job-search";

const statusLabels: Record<JobApplicationStatus, string> = {
  saved: "Saved", submitted: "Submitted", reply: "Reply received", interview: "Interview", rejected: "Rejected",
};
const initialFilters = { ...defaultJobSearchFilters, employerOnly: false, linkedIn: true };
const pageSize = 20;
const feedRefreshMs = 20_000;
const workspaceViews = [
  { id: "browse", label: "Browse jobs", icon: Search },
  { id: "saved", label: "Saved jobs", icon: Bookmark },
  { id: "applications", label: "Applications", icon: BriefcaseBusiness },
  { id: "watch", label: "Job watch", icon: Bell },
] as const;

type WorkspaceView = typeof workspaceViews[number]["id"];

function annualSalaryLabel({ currency, minimum, maximum }: JobPosting["annualSalaries"][number]): string {
  const format = (value: number) => `${currency} ${value.toLocaleString()}`;
  if (minimum !== null && maximum !== null && minimum !== maximum) {
    return `${format(minimum)}–${maximum.toLocaleString()} / year`;
  }
  if (minimum !== null) return `${format(minimum)}${maximum === null ? "+" : ""} / year`;
  return maximum !== null ? `Up to ${format(maximum)} / year` : "";
}

export default function JobsPage() {
  const [filters, setFilters] = useState<JobSearchFilters>(initialFilters);
  const [view, setView] = useState<WorkspaceView>("browse");
  const currentView = useRef(view);
  const [searchRequest, setSearchRequest] = useState<JobSearchFilters>();
  const [useResume, setUseResume] = useState(true);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(pageSize);
  const initialized = useRef(false);
  const [locationEntry, setLocationEntry] = useState("");
  const [ready, setReady] = useState(false);
  const [resume, setResume] = useState<File>();
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [results, setResults] = useState<{ jobs: JobPosting[]; locations: string[]; sources: string[]; keywords: string; workFromCountry?: string; tailored?: boolean; watchResults?: "all" | "new" }>();
  const [resumeProfile, setResumeProfile] = useState<JobFitProfile>();
  const [readingResume, setReadingResume] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedError, setFeedError] = useState("");
  const [lastFeedCheck, setLastFeedCheck] = useState<number>();
  const [feedDelayed, setFeedDelayed] = useState(false);
  const [linkedInConfigured, setLinkedInConfigured] = useState<boolean>();
  const [portalIndexConfigured, setPortalIndexConfigured] = useState<boolean>();
  const [error, setError] = useState("");
  const [savedJobsMessage, setSavedJobsMessage] = useState("");
  const [feedbackSaved, setFeedbackSaved] = useState<string>();
  const [savedDescriptionId, setSavedDescriptionId] = useState<string>();
  const [watch, setWatch] = useState<JobWatchStatus>();
  const [watchHours, setWatchHours] = useState<number>();
  const [savingWatch, setSavingWatch] = useState(false);

  useEffect(() => {
    const subscription = liveQuery(async () => {
      const [settings, file, tracked] = await Promise.all([
        db.jobSearch.get("filters"),
        db.jobSearch.get("resume"),
        db.jobApplications.orderBy("updatedAt").reverse().toArray(),
      ]);
      return { settings, file, tracked };
    }).subscribe({
      next: ({ settings, file, tracked }) => {
        if (!initialized.current) {
          initialized.current = true;
          const savedFilters = settings?.id === "filters" ? restoreJobFilters(settings.filters) : initialFilters;
          const focus = new URLSearchParams(window.location.search).get("focus");
          const stored = focus === "ai-india" ? withIndiaAIFocus(savedFilters)
            : focus === "india" ? { ...defaultJobSearchFilters, locations: ["India"], employerOnly: false, linkedIn: true }
            : { ...savedFilters, employerOnly: false, linkedIn: true };
          const matchProfile = file?.id === "resume" ? file.matchProfile : undefined;
          const applyResume = focus !== "india" && (settings?.id !== "filters" || !!stored.resumeFit);
          setFilters(stored);
          setUseResume(applyResume);
          setSearchRequest({ ...stored, resumeFit: applyResume ? matchProfile : undefined });
        }
        setResume(file?.id === "resume" ? file.file : undefined);
        setResumeProfile(file?.id === "resume" ? file.matchProfile : undefined);
        setApplications(tracked);
        setReady(true);
      },
      error: () => setError("Could not open your local applications workspace."),
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    currentView.current = view;
  }, [view]);

  useEffect(() => {
    if (!searchRequest) return;
    const controller = new AbortController();
    const { signal } = controller;
    const selected = searchRequest;
    setLoading(true);
    setFeedError("");
    setFeedDelayed(false);
    setLastFeedCheck(undefined);

    const query = new URLSearchParams({ keywords: selected.keywords });
    if (selected.workFromCountry) query.set("workFromCountry", selected.workFromCountry);
    if (selected.workplace) query.set("workplace", selected.workplace);
    if (selected.postedWithinDays) query.set("postedWithinDays", String(selected.postedWithinDays));
    if (selected.employerOnly) query.set("employerOnly", "true");
    if (selected.appliedAI) query.set("appliedAI", "true");
    if (selected.linkedIn) query.set("linkedIn", "true");
    const roleQueries = jobRoleQueries(selected);
    for (const term of roleQueries) query.append("resumeQuery", term);
    for (const location of selected.locations) query.append("location", location);
    const liveParams = new URLSearchParams(query);
    liveParams.set("live", "true");
    let inFlight = false;
    let lastStartedAt = 0;
    let liveTag: string | null = null;

    async function loadJobs(live: boolean) {
      inFlight = true;
      lastStartedAt = Date.now();
      try {
        const response = await fetch(`/api/jobs?${live ? liveParams : query}`, {
          signal, cache: "no-store",
          headers: live && liveTag ? { "If-None-Match": liveTag } : undefined,
        });
        if (signal.aborted) return;
        if (response.status === 304) {
          setLastFeedCheck(Date.now());
          return;
        }
        const { jobs, sources, unavailable, linkedInConfigured, portalIndexConfigured } = await readApiResult<JobSearchResult>(response, "Could not load job postings.");
        if (signal.aborted) return;
        setLinkedInConfigured(linkedInConfigured);
        setPortalIndexConfigured(portalIndexConfigured);
        liveTag = response.headers.get("ETag");
        const matched = jobs.filter((job) => matchesJobFilters(job, selected)).map((job) => rankJob(job, selected.resumeFit, selected.appliedAI));
        setResults({
          jobs: matched,
          locations: selected.locations,
          sources,
          keywords: selected.keywords || roleQueries[0] || "",
          workFromCountry: selected.workFromCountry,
          tailored: !!selected.resumeFit,
        });
        setFeedError("");
        setFeedDelayed(unavailable.length > 0);
        setLastFeedCheck(Date.now());
      } catch (cause) {
        if (!signal.aborted) {
          if (!live) setFeedError(cause instanceof Error ? cause.message : "Could not load job postings.");
          setFeedDelayed(true);
          liveTag = null;
        }
      } finally {
        inFlight = false;
        if (!signal.aborted && !live) setLoading(false);
      }
    }
    function refresh() {
      if (!inFlight && currentView.current === "browse" && document.visibilityState === "visible" &&
        Date.now() - lastStartedAt >= feedRefreshMs) void loadJobs(true);
    }
    void loadJobs(false);
    const interval = window.setInterval(refresh, feedRefreshMs);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [searchRequest]);

  useEffect(() => {
    const controller = new AbortController();
    async function refresh() {
      try {
        const response = await fetch("/api/jobs/watch", { signal: controller.signal, cache: "no-store" });
        setWatch(await readApiResult<JobWatchStatus>(response, "Could not check the job watch."));
      } catch {
        // The manual job search remains usable if watch storage is unavailable.
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 20_000);
    return () => {
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);

  function setFilter(key: "keywords" | "experience" | "salary" | "currency", value: string) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function addLocation() {
    setFilters((current) => ({ ...current, locations: addJobLocation(current.locations, locationEntry) }));
    setLocationEntry("");
  }

  async function replaceResume(file: File, savedText?: string) {
    setError("");
    if (!/\.(pdf|docx|txt)$/i.test(file.name) || file.size === 0 || file.size > 5 * 1024 * 1024) {
      throw new Error("Choose a PDF, DOCX, or TXT resume up to 5 MB.");
    }
    setReadingResume(true);
    try {
      const matchProfile = await readResumeProfile(file, savedText);
      await db.jobSearch.put({ id: "resume", file, matchProfile });
      const selected = selectedFilters();
      if (selected) {
        const tailored = { ...selected, resumeFit: matchProfile };
        await db.jobSearch.put({ id: "filters", filters: tailored });
        setUseResume(true);
        setFilters(tailored);
        setLocationEntry("");
        setVisibleLimit(pageSize);
        setSearchRequest(tailored);
      }
    } finally {
      setReadingResume(false);
    }
  }

  async function readResumeProfile(file: File, savedText?: string) {
    const text = savedText ?? (await extractDocument(file)).text;
    const profile = buildJobFitProfile(text);
    if (!profile.roles.length && !profile.skills.length) {
      throw new Error("No supported role or skill was found. Upload a text-based resume that lists your job titles and skills.");
    }
    return profile;
  }

  async function matchingProfile() {
    if (!resume) throw new Error("Upload your resume to find matching jobs.");
    if (resumeProfile) return resumeProfile;
    const matchProfile = await readResumeProfile(resume);
    await db.jobSearch.put({ id: "resume", file: resume, matchProfile });
    return matchProfile;
  }

  function selectedFilters(draft = filters, pendingLocation = locationEntry) {
    const selected = {
      ...draft,
      keywords: draft.keywords.trim(),
      locations: addJobLocation(draft.locations, pendingLocation),
      currency: draft.currency.trim().toUpperCase(),
      workFromCountry: countryName(draft.workFromCountry?.trim() || "India"),
    };
    if (!selected.workFromCountry) {
      setError("Enter a valid country to work from.");
      return;
    }
    if (selected.locations.length > 12) {
      setError("Choose up to 12 locations per search.");
      return;
    }
    if (selected.salary !== "" && !/^[A-Z]{3}$/.test(selected.currency)) {
      setError("Enter a three-letter currency code when filtering by salary.");
      return;
    }
    return selected;
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const filtersForSearch = selectedFilters();
    if (!filtersForSearch) return;
    await runSearch(filtersForSearch);
  }

  async function runSearch(filtersForSearch: JobSearchFilters, matchResume = useResume) {
    setError("");
    try {
      const selected = { ...filtersForSearch, resumeFit: matchResume && resume ? await matchingProfile() : undefined };
      await db.jobSearch.put({ id: "filters", filters: selected });
      setFilters(selected);
      setUseResume(matchResume);
      setLocationEntry("");
      setVisibleLimit(pageSize);
      setSearchRequest(selected);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load job postings.");
    }
  }

  async function updateWatch(enable: boolean) {
    const filtersForWatch = enable ? selectedFilters() : undefined;
    if (enable && !filtersForWatch) return;
    setError("");
    setSavingWatch(true);
    try {
      const selected = filtersForWatch && {
        ...filtersForWatch,
        resumeFit: useResume && resume ? await matchingProfile() : undefined,
      };
      const response = await fetch("/api/jobs/watch", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(selected ? { filters: selected, hours: watchHours ?? watch?.settings?.hours ?? quickWatchHours } : null),
      });
      const status = await readApiResult<JobWatchStatus>(response, "Could not update the job watch.");
      setWatch(status);
      if (selected) {
        await db.jobSearch.put({ id: "filters", filters: selected });
        setFilters(selected);
        setLocationEntry("");
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the job watch.");
    } finally {
      setSavingWatch(false);
    }
  }

  async function saveApplication(job: JobPosting) {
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

  async function removeSavedJob(application: JobApplication) {
    setError("");
    setSavedJobsMessage("");
    try {
      const removed = await db.transaction("rw", db.jobApplications, async () => {
        const current = await db.jobApplications.get(application.id);
        if (current?.status !== "saved") return false;
        await db.jobApplications.delete(application.id);
        return true;
      });
      if (removed) setSavedJobsMessage(`Removed ${application.job.title} from saved jobs.`);
    } catch {
      setError("Could not remove that saved job on this device.");
    }
  }

  async function saveJobDescription(job: JobPosting) {
    if (!job.description) return;
    setError("");
    try {
      await saveDocument({
        kind: "jd",
        sourceType: "text",
        title: `${job.title} · ${job.board}`,
        text: `${job.title}\n${job.board}\n\n${job.description}`,
      });
      setSavedDescriptionId(job.id);
    } catch {
      setError("Could not save that job description on this device.");
    }
  }

  function showWatchLeads(newOnly: boolean) {
    if (!watch?.latest || !watch.settings) return;
    const { latest, settings } = watch;
    const newIds = new Set(latest.newJobIds);
    setSearchRequest(undefined);
    setLoading(false);
    setVisibleLimit(pageSize);
    setView("browse");
    setResults({
      ...latest,
      jobs: newOnly ? latest.jobs.filter(({ id }) => newIds.has(id)) : latest.jobs,
      locations: settings.filters.locations,
      keywords: settings.filters.keywords || jobRoleQueries(settings.filters)[0] || "",
      workFromCountry: settings.filters.workFromCountry,
      tailored: !!settings.filters.resumeFit,
      watchResults: newOnly ? "new" : "all",
    });
  }

  async function setStatus(application: JobApplication, status: JobApplicationStatus) {
    setError("");
    try {
      await db.jobApplications.update(application.id, { status, updatedAt: new Date().toISOString() });
    } catch {
      setError("Could not update that application.");
    }
  }

  async function saveFeedback(event: FormEvent<HTMLFormElement>, application: JobApplication) {
    event.preventDefault();
    const recruiterFeedback = String(new FormData(event.currentTarget).get("feedback") ?? "").trim();
    setError("");
    try {
      await db.jobApplications.update(application.id, { recruiterFeedback, updatedAt: new Date().toISOString() });
      setFeedbackSaved(application.id);
    } catch {
      setError("Could not save that recruiter feedback.");
    }
  }

  function downloadResume() {
    if (!resume) return;
    const url = URL.createObjectURL(resume);
    const link = document.createElement("a");
    link.href = url;
    link.download = resume.name;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const saved = new Set(applications.map(({ id }) => id));
  const watchLeadCount = watch?.latest?.jobs.filter(({ id }) => !saved.has(id)).length ?? 0;
  const newWatchLeadCount = watch?.latest?.newJobIds?.filter((id) => !saved.has(id)).length ?? 0;
  const activeWatchIds = new Set(watch?.latest?.newJobIds);
  const displayedJobs = results?.watchResults ? (watch?.latest?.jobs ?? []).filter(({ id }) =>
    results.watchResults === "all" || activeWatchIds.has(id),
  ) : results?.jobs ?? [];
  const matches = displayedJobs.filter((job) => !saved.has(job.id));
  const groups = results?.locations.length
    ? groupJobsByLocation(matches, results.locations, results.workFromCountry)
    : [{ label: "", jobs: matches.sort(compareJobListings) }];
  let remaining = visibleLimit;
  const visibleGroups = groups.flatMap(({ label, jobs }) => {
    const visible = jobs.slice(0, remaining);
    remaining -= visible.length;
    return visible.length ? [{ label, jobs: visible }] : [];
  });
  const emptyLocations = results?.locations.filter((location) => !groups.some(({ label }) => label === location)) ?? [];
  const watchedResume = watch?.settings?.filters.resumeFit;
  const watchUsesCurrentResume = !watchedResume || JSON.stringify(watchedResume) === JSON.stringify(resumeProfile);
  const sent = applications.filter(({ status }) => status !== "saved");
  const savedApplications = applications.filter(({ status }) => status === "saved");
  const visibleApplications = view === "saved" ? savedApplications : sent;
  const responses = sent.filter(({ status }) => status !== "submitted");
  const interviews = responses.filter(({ status }) => status === "interview");

  return (
    <AppShell title="Job Dashboard" subtitle="Browse openings, save jobs, and track your applications.">
      <div className="space-y-5">
        <nav aria-label="Job dashboard views" className="flex flex-wrap gap-1 border-b border-slate-200">
          {workspaceViews.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => setView(id)}
              className={`-mb-px inline-flex items-center gap-2 border-b-2 px-2.5 py-3 text-sm font-medium sm:px-4 ${view === id ? "border-brand text-brand" : "border-transparent text-slate-600 hover:text-brand"}`}
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
              {id === "saved" && savedApplications.length > 0 && <span className="text-xs tabular-nums">({savedApplications.length})</span>}
              {id === "applications" && sent.length > 0 && <span className="text-xs tabular-nums">({sent.length})</span>}
              {id === "watch" && newWatchLeadCount > 0 && <span className="text-xs tabular-nums">({newWatchLeadCount})</span>}
            </button>
          ))}
        </nav>
        {error && <Alert variant="error">{error}</Alert>}
        {view === "browse" && (
          <div className="space-y-4">
            {feedError && <Alert variant="error">{feedError}</Alert>}
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative min-w-0 grow basis-48">
                <span className="sr-only">Role keywords</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" aria-hidden="true" />
                <Input form="job-filters" className="bg-white pl-9" value={filters.keywords} maxLength={100} onChange={(event) => setFilter("keywords", event.target.value)} placeholder="Search job titles" />
              </label>
              <Button type="submit" form="job-filters" disabled={!ready || loading || readingResume || savingWatch}>
                {loading ? "Searching…" : "Search jobs"}
              </Button>
              <Button className="xl:hidden" type="button" variant="outline" aria-expanded={filtersOpen} aria-controls="job-filters" onClick={() => setFiltersOpen((open) => !open)}>
                <SlidersHorizontal className="size-4" aria-hidden="true" /> Filters
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" disabled={!ready || loading || readingResume || savingWatch} onClick={() => {
                void runSearch({ ...defaultJobSearchFilters, locations: ["India"], employerOnly: false, linkedIn: true }, false);
              }}>
                All jobs in India
              </Button>
              <Button type="button" size="sm" variant="outline" disabled={!ready || loading || readingResume || savingWatch} onClick={() => {
                const selected = selectedFilters(withIndiaAIFocus(filters), "");
                if (selected) void runSearch(selected);
              }}>
                AI &amp; FDE jobs in India
              </Button>
              {filters.appliedAI && <span className="text-xs text-slate-600">Applied AI filter active</span>}
            </div>
            <nav aria-label="Search India job portals" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <span className="text-slate-600">Search on</span>
              {indiaJobPortals.map((portal) => (
                <a key={portal} href={indiaPortalSearchUrl(portal, filters.keywords || (filters.appliedAI ? "AI Engineer" : ""))}
                  target="_blank" rel="noreferrer" className="font-medium text-brand underline">{portal}</a>
              ))}
            </nav>
            {portalIndexConfigured === false && (
              <p className="text-xs text-slate-600">Automatic imports for Naukri, Indeed, and Instahyre need a JSearch key.
                {linkedInConfigured === false && " LinkedIn needs a SerpApi or JSearch key."}
              </p>
            )}
            <div className="grid items-start gap-5 xl:grid-cols-[15rem_minmax(0,1fr)]">
              <aside className="min-w-0 space-y-4">
                <form id="job-filters" onSubmit={search} onInvalid={() => setFiltersOpen(true)} className={`space-y-4 rounded-lg border border-slate-200 bg-white p-4 ${filtersOpen ? "" : "hidden xl:block"}`}>
                  <h2 className="text-base font-semibold">Filters</h2>
                  <fieldset disabled={!ready || loading} className="grid gap-3">
                    <div className="space-y-2">
                      <label htmlFor="job-location" className="block text-sm font-medium">Locations</label>
                      <div className="flex gap-2">
                        <Input id="job-location" value={locationEntry} maxLength={100} onChange={(event) => setLocationEntry(event.target.value)} placeholder="City or country" onKeyDown={(event) => {
                          if (event.key === "Enter" && locationEntry.trim()) {
                            event.preventDefault();
                            addLocation();
                          }
                        }} />
                        <Button type="button" variant="outline" onClick={addLocation} disabled={!locationEntry.trim()}>Add</Button>
                      </div>
                      {!!filters.locations.length && (
                        <ul aria-label="Selected locations" className="flex flex-wrap gap-2">
                          {filters.locations.map((location) => (
                            <li key={location}>
                              <button type="button" aria-label={`Remove ${location}`} onClick={() => setFilters((current) => ({
                                ...current, locations: current.locations.filter((value) => value !== location),
                              }))} className="cursor-pointer rounded-sm border border-slate-200 px-2.5 py-1.5 text-sm text-brand hover:bg-slate-50">
                                {location} <span aria-hidden="true">×</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className="text-xs text-slate-600">Add places in priority order. Enter UK remote or Canada remote to find roles in that market that allow you to work from your country.</p>
                    </div>
                    <label className="space-y-1 text-sm font-medium">
                      <span>Country you work from</span>
                      <Input value={filters.workFromCountry ?? "India"} maxLength={100} onChange={(event) => {
                        setFilters((current) => ({ ...current, workFromCountry: event.target.value }));
                      }} placeholder="India" />
                    </label>
                    <label className="space-y-1 text-sm font-medium">
                      <span>Work mode</span>
                      <Select value={filters.workplace ?? ""} onChange={(event) => {
                        const workplace = jobWorkModes.find((mode) => mode === event.target.value);
                        setFilters((current) => ({ ...current, workplace }));
                      }}>
                        <option value="">Any work mode</option>
                        {jobWorkModes.map((mode) => <option key={mode}>{mode}</option>)}
                      </Select>
                    </label>
                    <label className="space-y-1 text-sm font-medium">
                      <span>Posted within</span>
                      <Select value={filters.postedWithinDays ?? ""} onChange={(event) => {
                        const postedWithinDays = jobFreshnessOptions.find((days) => String(days) === event.target.value);
                        setFilters((current) => ({ ...current, postedWithinDays }));
                      }}>
                        <option value="">Any time</option>
                        {jobFreshnessOptions.map((days) => <option key={days} value={days}>{days === 1 ? "Last 24 hours" : `Last ${days} days`}</option>)}
                      </Select>
                    </label>
                    <label className="space-y-1 text-sm font-medium">
                      <span>Your years of experience</span>
                      <Input type="number" min="0" max="99" step="1" value={filters.experience} onChange={(event) => setFilter("experience", event.target.value)} />
                    </label>
                    <label className="space-y-1 text-sm font-medium">
                      <span>Target annual salary (optional)</span>
                      <Input type="number" min="0" max="1000000000000" step="any" value={filters.salary} onChange={(event) => setFilter("salary", event.target.value)} />
                    </label>
                    <label className="space-y-1 text-sm font-medium">
                      <span>Salary currency</span>
                      <Input maxLength={3} required={filters.salary !== ""} value={filters.currency} onChange={(event) => setFilter("currency", event.target.value)} placeholder="INR, USD, GBP…" />
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={filters.includeUnknownExperience} onChange={(event) => setFilters((current) => ({ ...current, includeUnknownExperience: event.target.checked }))} />
                      Include roles without a clear experience minimum
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={filters.appliedAI ?? false} onChange={(event) => setFilters((current) => ({ ...current, appliedAI: event.target.checked }))} />
                      Applied AI and forward-deployed roles only
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={filters.employerOnly ?? false} onChange={(event) => setFilters((current) => ({ ...current, employerOnly: event.target.checked }))} />
                      Employer career sites only
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={filters.linkedIn ?? false} disabled={filters.employerOnly} onChange={(event) => setFilters((current) => ({ ...current, linkedIn: event.target.checked }))} />
                      Include LinkedIn jobs
                    </label>
                    {filters.linkedIn && !filters.employerOnly && linkedInConfigured === false && portalIndexConfigured === false && (
                      <p className="text-xs text-slate-600">Automatic LinkedIn results require a SerpApi key in the Mocklith server settings.</p>
                    )}
                  </fieldset>
                  <p className="text-xs leading-relaxed text-slate-600">Salary uses listed annual ranges in the selected currency. Experience is estimated from the employer’s wording. Date filters require a published date.</p>
                  <Button type="submit" disabled={!ready || loading || readingResume || savingWatch}>{loading ? "Searching…" : "Apply filters"}</Button>
                </form>
                <details id="job-resume" className="space-y-3 rounded-lg border border-slate-200 bg-white p-4">
                  <summary className="cursor-pointer text-sm font-semibold">Résumé matching</summary>
                  <p className="text-sm text-slate-600">Upload your resume to match roles and skills. Your résumé file stays on this device.</p>
                  <label className="block space-y-1 text-sm font-medium">
                    <span>{readingResume ? "Reading resume…" : resume ? "Replace resume" : "Upload resume"}</span>
                    <Input type="file" accept=".pdf,.docx,.txt" disabled={!ready || readingResume || loading || savingWatch} onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void replaceResume(file).catch((cause) => {
                        setError(cause instanceof Error ? cause.message : "Could not save the resume on this device.");
                      });
                    }} />
                  </label>
                  {resume && (
                    <Button type="button" variant="outline" onClick={downloadResume}>Download saved resume</Button>
                  )}
                  {resume && <p className="text-xs text-slate-600 [overflow-wrap:anywhere]">{resume.name}</p>}
                  {resume && (
                    <label className="flex items-center gap-2 text-sm">
                      <input type="checkbox" checked={useResume} onChange={(event) => setUseResume(event.target.checked)} />
                      Match only my résumé when searching
                    </label>
                  )}
                  <SavedDocuments kind="resume" disabled={!ready || readingResume || loading || savingWatch}
                    onLoad={async (document) => {
                      if (document.file) await replaceResume(document.file, document.text);
                    }} />
                </details>
              </aside>
              <div className="min-w-0 space-y-4">
                {(!ready || loading) && <p role="status" className="py-2 text-sm text-slate-600">Loading openings from connected job feeds…</p>}
                {!loading && searchRequest && !results?.watchResults && (
                  <p className="flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
                    <span aria-hidden="true" className={`size-2 rounded-full ${feedDelayed ? "bg-amber-500" : "bg-emerald-600"}`} />
                    {feedDelayed ? "Some feeds are temporarily unavailable. Retrying automatically." : "Auto-refresh every 20 seconds"}
                    {lastFeedCheck !== undefined && <span>· Checked at {new Date(lastFeedCheck).toLocaleTimeString()}</span>}
                  </p>
                )}
                {results && (
                  <section aria-labelledby="job-matches" className={`space-y-3 ${loading ? "opacity-60" : ""}`} aria-busy={loading}>
                    <h2 id="job-matches" className="text-lg font-semibold" aria-live="polite">
                      {results.watchResults ? "Watch results" : results.tailored ? "Résumé matches" : "Open jobs"} ({matches.length.toLocaleString()})
                    </h2>
                    {!!results.sources.length && (
                      <details className="text-sm text-slate-600">
                        <summary className="cursor-pointer font-medium text-brand">{results.sources.length} sources checked</summary>
                        <ul className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
                          {results.sources.map((source) => {
                            const minutes = portalRefreshMinutes[source as keyof typeof portalRefreshMinutes];
                            const interval = minutes >= 60 ? `${minutes / 60} hr` : minutes ? `${minutes} min` : "20 sec";
                            return <li key={source}>{source} · every {interval}</li>;
                          })}
                        </ul>
                      </details>
                    )}
                    {!matches.length && !emptyLocations.length && <p className="text-sm text-slate-600">No unsaved jobs from these feeds match your filters.</p>}
                    {emptyLocations.map((location) => (
                      <p key={location} className="text-sm text-slate-600">
                        No unsaved matches grouped under {location}.{" "}
                        <a href={webJobSearchUrl(results.keywords, location, results.workFromCountry)} target="_blank" rel="noreferrer" className="font-medium text-brand underline">
                          Search {location} on Google Jobs
                        </a>
                      </p>
                    ))}
                    {visibleGroups.map(({ label, jobs }) => (
                      <section key={label} className="rounded-lg border border-slate-200 bg-white">
                        {label && <h3 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold">{label}</h3>}
                        <ul className="divide-y divide-slate-200">
                          {jobs.map((job) => {
                            const resumeSkills = new Set(resumeProfile?.skills ?? job.matchedSkills ?? []);
                            const keywordsToReview = resumeProfile ? job.skills?.filter((skill) => !resumeSkills.has(skill)) ?? [] : [];
                            const metadata = [
                              ...job.annualSalaries.map(annualSalaryLabel),
                              job.minimumYears !== null && `${job.minimumYears}+ years`,
                              job.publishedAt && `Posted ${new Date(job.publishedAt).toLocaleDateString()}`,
                            ].filter(Boolean).join(" · ");
                            return (
                              <li key={job.id} className="flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
                                <div className="min-w-0 max-w-full [overflow-wrap:anywhere]">
                                  <a href={job.jobUrl} target="_blank" rel="noreferrer" className="font-semibold text-brand hover:underline">{job.title}</a>
                                  <p className="text-sm text-slate-600">
                                  {[job.board, job.locations.join(" / ") || "Location not listed", job.workplaceType,
                                    job.source === "Employer career sites" ? job.platform ?? job.source : job.source,
                                    job.source !== "Employer career sites" && job.platform !== job.source ? job.platform : undefined,
                                  ].filter(Boolean).join(" · ")}
                                  </p>
                                  {!!job.matchedSkills?.length && <p className="text-sm text-slate-600">Resume overlap: {job.matchedSkills.join(", ")}</p>}
                                {metadata && <p className="mt-1 text-xs text-slate-600">{metadata}</p>}
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <a href={job.applyUrl} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline", size: "sm" })}>Open application</a>
                                  <Button size="sm" variant="outline" onClick={() => void saveApplication(job)}>Save job</Button>
                                </div>
                                {(job.description || keywordsToReview.length > 0) && (
                                  <details className="min-w-0 basis-full text-sm [overflow-wrap:anywhere]">
                                    <summary className="cursor-pointer font-medium text-brand">{resumeProfile ? "Job details and résumé fit" : "Job details"}</summary>
                                    <div className="mt-3 space-y-3">
                                      {keywordsToReview.length > 0 && <p className="text-slate-600">Posting keywords absent from your résumé: {keywordsToReview.join(", ")}.</p>}
                                      {job.description && (
                                        <>
                                          <p className="max-h-64 overflow-auto whitespace-pre-line text-slate-600">{job.description}</p>
                                          <div className="flex flex-wrap items-center gap-3">
                                            <Button size="sm" variant="outline" onClick={() => void saveJobDescription(job)}>Save job description for practice</Button>
                                            {savedDescriptionId === job.id && (
                                              <span role="status">Saved. <Link href="/interview/new" className="font-medium text-brand underline">Go to interview setup</Link></span>
                                            )}
                                          </div>
                                        </>
                                      )}
                                    </div>
                                  </details>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </section>
                    ))}
                    {visibleLimit < matches.length && (
                      <Button variant="outline" onClick={() => setVisibleLimit((limit) => limit + pageSize)}>Show more jobs</Button>
                    )}
                  </section>
                )}
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-slate-600">
                  <span>Search beyond the connected feeds</span>
                  {(filters.locations.length ? filters.locations : [""]).map((location) => (
                    <a key={location} href={webJobSearchUrl(filters.keywords || (resumeProfile && resumeRoleQueries(resumeProfile)[0]) || "", location, filters.workFromCountry)} target="_blank" rel="noreferrer" className="font-medium text-brand underline">
                      {location ? `Google Jobs · ${location}` : "Open Google Jobs"}
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
        {view === "watch" && (
          <section aria-labelledby="job-watch-heading" className="space-y-3 rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
            <h2 id="job-watch-heading" className="text-base font-semibold">Background job watch</h2>
            <p className="text-sm text-slate-600">Save your current filters to keep finding jobs while the Mocklith server is running, even with the browser closed.</p>
            <div className="flex flex-wrap items-end gap-2">
              <label className="space-y-1 text-sm font-medium">
                <span>Check frequency</span>
                <Select className="capitalize" value={watchHours ?? watch?.settings?.hours ?? quickWatchHours} onChange={(event) => setWatchHours(Number(event.target.value))}>
                  {jobWatchHours.map((hours) => <option key={hours} value={hours}>{watchFrequencyLabel(hours)}</option>)}
                </Select>
              </label>
              <Button variant="outline" disabled={!ready || !watch || savingWatch || loading || readingResume} onClick={() => void updateWatch(true)}>
                {watch?.settings ? "Update watch" : "Start watch"}
              </Button>
              {watch?.settings && <Button variant="ghost" disabled={savingWatch} onClick={() => void updateWatch(false)}>Stop watch</Button>}
            </div>
            {watch?.settings && (
              <div className="space-y-2">
                <p className="text-sm text-slate-600">
                  Active · {watchFrequencyLabel(watch.settings.hours)}
                  {" · "}{watch.settings.filters.locations.join(", ") || "All locations"}
                  {watch.settings.filters.keywords ? ` · ${watch.settings.filters.keywords}` : ""}
                </p>
                {watch.error ? <p className="text-sm text-slate-600">{watch.error}</p> : !watch.latest && <p className="text-sm text-slate-600">Waiting for the first search.</p>}
                {watch.nextCheckAt && <p className="text-xs text-slate-600">Next check around {new Date(watch.nextCheckAt).toLocaleString()}.</p>}
                {!watchUsesCurrentResume && <p className="text-sm text-slate-600">Update the watch to use your current resume.</p>}
                {watch.latest && watchUsesCurrentResume && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" onClick={() => showWatchLeads(false)}>View watch results ({watchLeadCount})</Button>
                    {newWatchLeadCount > 0 && (
                      <Button variant="outline" onClick={() => showWatchLeads(true)}>New in last check ({newWatchLeadCount})</Button>
                    )}
                  </div>
                )}
              </div>
            )}
          </section>
        )}
        {(view === "saved" || view === "applications") && (
          <section aria-labelledby="applications-heading" className="space-y-3">
            <h2 id="applications-heading" className="text-lg font-semibold">{view === "saved" ? "Saved jobs" : "Application tracker"}</h2>
            {view === "saved" && savedJobsMessage && <p role="status" className="text-sm text-slate-600">{savedJobsMessage}</p>}
            {view === "applications" && <p className="text-sm text-slate-600">{sent.length} submitted · {responses.length} with a response · {interviews.length} interviews</p>}
            {view === "applications" && sent.length > 0 && responses.length === 0 && (
              <p className="text-sm text-slate-600">No replies are marked in the tracker yet. Before your next batch, compare the stated requirements with the evidence in your resume. <Link href="/resume" className="font-medium text-brand underline">Review your resume</Link></p>
            )}
            {!visibleApplications.length && (
              <div className="rounded-lg border border-slate-200 bg-white p-5">
                <p className="text-sm text-slate-600">{view === "saved" ? "Save jobs from the listings to review them here." : "Mark a saved job as submitted to track it here."}</p>
                <Button className="mt-3" variant="outline" onClick={() => setView(view === "saved" ? "browse" : "saved")}>{view === "saved" ? "Browse openings" : "View saved jobs"}</Button>
              </div>
            )}
            <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white empty:hidden">
              {visibleApplications.map((application) => (
                <li key={application.id} className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold">{application.job.title}</p>
                      <p className="text-sm text-slate-600">{application.job.board} · {application.job.locations[0] || "Location not listed"}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {application.job.expiresAt && application.job.expiresAt <= Date.now()
                        ? <span className="text-sm text-slate-600">Listing expired</span>
                        : <a href={application.job.applyUrl} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "outline" })}>
                            Open application
                          </a>}
                      <Select aria-label={`Status for ${application.job.title}`} className="w-auto" value={application.status} onChange={(event) => void setStatus(application, event.target.value as JobApplicationStatus)}>
                        {jobApplicationStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                      </Select>
                      {application.status === "saved" && (
                        <Button variant="outline" aria-label={`Remove saved job: ${application.job.title}`} onClick={() => void removeSavedJob(application)}>
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>
                  {application.status !== "saved" && (
                    <details className="text-sm">
                      <summary className="cursor-pointer font-medium text-brand">Recruiter feedback</summary>
                      <form className="mt-2 space-y-2" onSubmit={(event) => void saveFeedback(event, application)}>
                        <label className="block space-y-1">
                          <span>What did the recruiter say?</span>
                          <Textarea name="feedback" defaultValue={application.recruiterFeedback} maxLength={3000} rows={3} onChange={() => setFeedbackSaved(undefined)} />
                        </label>
                        <Button type="submit" size="sm" variant="outline">Save feedback</Button>
                        {feedbackSaved === application.id && <span role="status" className="ml-2 text-sm text-slate-600">Feedback saved</span>}
                      </form>
                    </details>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </AppShell>
  );
}
