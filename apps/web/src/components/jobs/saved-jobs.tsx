import { ArrowRight, ExternalLink, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Select, Textarea } from "@/components/ui/input";
import { db } from "@/lib/db/dexie";
import { employerSource, jobApplicationStatuses, type JobApplication, type JobApplicationStatus, type JobPosting } from "@/lib/job-search";
import { jobInRole, jobRoles } from "@/lib/job-fit";
import { cn } from "@/lib/utils";
import { placesLabel } from "./job-card";

const statusLabels: Record<JobApplicationStatus, string> = {
  saved: "Saved", submitted: "Applied", reply: "They replied", interview: "Interview", rejected: "Not selected",
};
type Show = "all" | JobApplicationStatus;

/** Ask which saved jobs their employer has taken down. An error only means nothing is marked as closed. */
function useClosedJobs(applications: JobApplication[]): Set<string> {
  const [closed, setClosed] = useState<string[]>([]);
  const listed = JSON.stringify(applications.filter(({ job }) => job.source === employerSource).slice(0, 500)
    .map(({ job }) => ({ id: job.id, board: job.board })));
  useEffect(() => {
    if (listed === "[]") return;
    const controller = new AbortController();
    void fetch("/api/jobs", {
      method: "PUT", body: `{"saved":${listed}}`, headers: { "Content-Type": "application/json" }, signal: controller.signal,
    }).then(async (response) => {
      if (response.ok) setClosed((await response.json() as { closed: string[] }).closed);
    }).catch(() => {});
    return () => controller.abort();
  }, [listed]);
  return useMemo(() => new Set([
    ...closed, ...applications.flatMap(({ job }) => job.expiresAt && job.expiresAt <= Date.now() ? [job.id] : []),
  ]), [closed, applications]);
}

export function SavedJobs({ applications, onBrowse, onPractice, onReview }: { onReview: (job: JobPosting) => void;  applications: JobApplication[]; onBrowse: () => void; onPractice: (job: JobPosting) => void }) {
  const [show, setShow] = useState<Show>("all");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const closed = useClosedJobs(applications);
  const closedSaved = applications.filter(({ id, status }) => status === "saved" && closed.has(id));
  const visible = applications.filter(({ status }) => show === "all" || status === show);

  async function change(action: () => Promise<unknown>, failure: string, done = "") {
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(done);
    } catch {
      setError(failure);
    }
  }

  if (!applications.length) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center">
        <p className="font-semibold">No saved jobs yet</p>
        <p className="mt-1 text-sm text-slate-600">Save a job to keep it here, then mark it when you apply.</p>
        <Button className="mt-4 min-h-11" onClick={onBrowse}>Find jobs</Button>
      </div>
    );
  }
  return (
    <section aria-labelledby="saved-jobs" className="space-y-3">
      <h2 id="saved-jobs" className="sr-only">Saved jobs</h2>
      {applications.some(a => a.status !== "saved") && <div className="editorial-panel p-4 text-sm">
        <h3 className="font-semibold">Interviews by role</h3>
        <p>Interviews / applications · Roles can overlap.</p>
        {Object.entries({ ...jobRoles, other: "Other" }).map(([role, label]) => {
          const group = applications.filter(a => a.status !== "saved" && (role === "other"
            ? !Object.keys(jobRoles).some(key => jobInRole(a.job.title, key)) : jobInRole(a.job.title, role)));
          return group.length ? <p key={role}>{label} · {group.filter(a => a.status === "interview" || a.reachedInterview).length} / {group.length}</p> : null;
        })}
      </div>}
      <div role="group" aria-label="Show" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {(["all", ...jobApplicationStatuses] as const).map((status) => {
          const count = status === "all" ? applications.length : applications.filter((item) => item.status === status).length;
          return (
            <button key={status} type="button" aria-pressed={show === status} onClick={() => setShow(status)}
              className={cn("min-h-11 shrink-0 cursor-pointer rounded-full border px-4 text-sm font-medium sm:min-h-10",
                show === status ? "border-brand bg-brand text-white" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300")}>
              {status === "all" ? "All" : statusLabels[status]} {count > 0 && <span className="tabular-nums">{count}</span>}
            </button>
          );
        })}
      </div>
      {error && <Alert variant="error">{error}</Alert>}
      <p role="status" className="text-sm text-slate-600 empty:hidden">{message}</p>
      {closedSaved.length > 0 && (
        <Alert variant="warning" className="flex flex-wrap items-center justify-between gap-3">
          {closedSaved.length === 1 ? "1 saved job has closed." : `${closedSaved.length} saved jobs have closed.`}
          <Button variant="outline" onClick={() => void change(() => db.jobApplications.bulkDelete(closedSaved.map(({ id }) => id)),
            "Could not remove the closed jobs.", "Removed the closed jobs.")}>
            Remove {closedSaved.length === 1 ? "it" : "them"}
          </Button>
        </Alert>
      )}
      {!visible.length && <p className="py-6 text-center text-sm text-slate-600">No jobs here.</p>}
      <ul className="grid gap-3 md:grid-cols-2">
        {visible.map(({ id, job, status, recruiterFeedback }) => (
          <li key={id} className="editorial-panel min-w-0 p-4 sm:p-5">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <h3 className="text-base leading-snug font-semibold text-slate-950">
                  {job.title}
                  {closed.has(id) && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 align-middle text-xs font-medium text-amber-900">Closed</span>}
                </h3>
                <p className="mt-1 text-sm text-slate-600">{job.board}{job.locations.length > 0 && ` · ${placesLabel(job.locations)}`}</p>
              </div>
              <Button variant="ghost" className="-mt-2 -mr-2 size-11 shrink-0 p-0 sm:size-10" aria-label={`Remove ${job.title}`} onClick={() => {
                if (status !== "saved" && !window.confirm(`Remove ${job.title} and its notes?`)) return;
                void change(() => db.jobApplications.delete(id), "Could not remove that job.", `Removed ${job.title}.`);
              }}>
                <Trash2 className="size-4" />
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Select aria-label={`Status of ${job.title}`} className="h-11 w-auto sm:h-10" value={status} onChange={(event) =>
                void change(() => db.jobApplications.update(id, { status: event.target.value as JobApplicationStatus,
                  ...(status === "interview" || event.target.value === "interview" ? { reachedInterview: true } : {}), updatedAt: new Date().toISOString() }),
                  "Could not change the status.")}>
                {jobApplicationStatuses.map((option) => <option key={option} value={option}>{statusLabels[option]}</option>)}
              </Select>
              {!closed.has(id) && job.applyUrl && (
                <a href={job.applyUrl} target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: status === "saved" ? "default" : "outline" }), "min-h-11 sm:min-h-10")}>
                  {status === "saved" ? "Apply" : "Open job"} <ExternalLink className="size-4" aria-hidden="true" />
                </a>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => onReview(job)}>Review resume for this role</Button>
              <Button onClick={() => onPractice(job)}>Practice this role <ArrowRight className="size-4" aria-hidden="true" /></Button>
            </div>
            {status !== "saved" && (
              <details className="mt-2 text-sm" open={!!recruiterFeedback || undefined}>
                <summary className="cursor-pointer py-2.5 font-medium text-brand">Notes</summary>
                <form className="mt-1 space-y-2" onSubmit={(event) => {
                  event.preventDefault();
                  const feedback = String(new FormData(event.currentTarget).get("feedback") ?? "").trim();
                  void change(() => db.jobApplications.update(id, { recruiterFeedback: feedback, updatedAt: new Date().toISOString() }),
                    "Could not save the notes.", `Saved your notes on ${job.title}.`);
                }}>
                  <Textarea name="feedback" aria-label={`Notes on ${job.title}`} defaultValue={recruiterFeedback} maxLength={3000} rows={3} placeholder="What did the recruiter say?" />
                  <Button type="submit" variant="outline">Save notes</Button>
                </form>
              </details>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
