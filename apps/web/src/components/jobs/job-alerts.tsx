import { Bell } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { jobRoles } from "@/lib/job-fit";
import { jobWatchHours, watchFrequencyLabel, type JobPosting, type JobSearchFilters, type JobWatchStatus } from "@/lib/job-search";

/** The search in a few words, such as "react · Data · Remote · India". */
export function describeSearch(filters: JobSearchFilters): string {
  return [
    filters.keywords, ...(filters.roles ?? []).map((role) => jobRoles[role as keyof typeof jobRoles]), filters.workplace,
    filters.experience && (filters.experience === "0" ? "Fresher" : `Up to ${filters.experience} years`),
    filters.resumeFit && "Matches my resume", filters.locations.join(", ") || "Any place",
  ].filter(Boolean).join(" · ");
}

/** Compare only the choices that were made. An empty choice is the same as a missing one. */
function sameFilters(left: JobSearchFilters, right: JobSearchFilters): boolean {
  const choices = (filters: JobSearchFilters) =>
    JSON.stringify(Object.entries(filters).filter(([, value]) => value && String(value)).sort(([a], [b]) => a.localeCompare(b)));
  return choices(left) === choices(right);
}

export function JobAlerts({ watch, filters, busy, onSave, renderJobs }: {
  watch?: JobWatchStatus;
  filters: JobSearchFilters;
  busy: boolean;
  onSave: (settings: { filters: JobSearchFilters; hours: number } | null) => void;
  renderJobs: (jobs: JobPosting[], newIds: Set<string>) => React.ReactNode;
}) {
  const [chosenHours, setChosenHours] = useState<number>();
  const active = watch?.settings;
  const hours = chosenHours ?? active?.hours ?? 1;
  const newIds = new Set(watch?.latest?.newJobIds);
  const jobs = [...(watch?.latest?.jobs ?? [])].sort((left, right) => Number(newIds.has(right.id)) - Number(newIds.has(left.id)));
  const sameSearch = active && sameFilters(active.filters, filters);
  return (
    <section aria-labelledby="job-alerts" className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <h2 id="job-alerts" className="flex items-center gap-2 text-base font-semibold"><Bell className="size-4 text-brand" aria-hidden="true" /> {active ? "Your alert is on" : "Get told about new jobs"}</h2>
        <p className="text-sm text-slate-600 [overflow-wrap:anywhere]">
          {active ? `${describeSearch(active.filters)}, checked ${watchFrequencyLabel(active.hours)}.`
            : `Mocklith can repeat your search while it is running, even with this page closed: ${describeSearch(filters)}.`}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Select aria-label="How often to check" className="h-11 w-auto sm:h-10" value={hours} onChange={(event) => {
            const next = Number(event.target.value);
            setChosenHours(next);
            if (active) onSave({ filters: active.filters, hours: next });
          }}>
            {jobWatchHours.map((option) => <option key={option} value={option}>Check {watchFrequencyLabel(option)}</option>)}
          </Select>
          {!active && <Button className="min-h-11 sm:min-h-10" disabled={busy || !watch} onClick={() => onSave({ filters, hours })}>Turn on</Button>}
          {active && !sameSearch && <Button className="min-h-11 sm:min-h-10" variant="outline" disabled={busy} onClick={() => onSave({ filters, hours })}>Use my current search</Button>}
          {active && <Button className="min-h-11 sm:min-h-10" variant="ghost" disabled={busy} onClick={() => onSave(null)}>Turn off</Button>}
        </div>
        {active && <p role="status" className="text-xs text-slate-600">
          {watch.error ?? (watch.latest ? watch.nextCheckAt && `Next check around ${new Date(watch.nextCheckAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.` : "The first check is under way.")}
        </p>}
      </div>
      {active && watch.latest && (jobs.length
        ? renderJobs(jobs, newIds)
        : <p className="py-6 text-center text-sm text-slate-600">Nothing matches yet.</p>)}
    </section>
  );
}
