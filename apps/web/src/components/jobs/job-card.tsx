import { Bookmark, BookmarkCheck, ExternalLink, MapPin, Mic } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { employerSource, type JobPosting } from "@/lib/job-search";
import { cn } from "@/lib/utils";

const feedNames = ["Arbeitnow", "Jobicy", "Himalayas", "Remote OK", "We Work Remotely", "Working Nomads", "Remotive", "Youth4work"];

function money(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat(currency === "INR" ? "en-IN" : undefined, {
      style: "currency", currency, notation: "compact", maximumFractionDigits: 1,
    }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString()}`;
  }
}

function salaryLabel({ currency, minimum, maximum }: JobPosting["annualSalaries"][number]): string {
  if (minimum !== null && maximum !== null && minimum !== maximum) return `${money(minimum, currency)} to ${money(maximum, currency)} a year`;
  if (minimum !== null) return `${money(minimum, currency)}${maximum === null ? " or more" : ""} a year`;
  return maximum !== null ? `Up to ${money(maximum, currency)} a year` : "";
}

export function postedLabel(publishedAt: number, now = Date.now()): string {
  const days = Math.floor((now - publishedAt) / 86_400_000);
  if (days < 1) return "Posted today";
  if (days < 7) return `Posted ${days} day${days === 1 ? "" : "s"} ago`;
  if (days < 60) return `Posted ${Math.floor(days / 7)} week${days < 14 ? "" : "s"} ago`;
  return `Posted ${Math.floor(days / 30)} months ago`;
}

export function placesLabel(locations: string[]): string {
  if (!locations.length) return "Place not listed";
  return locations.length > 2 ? `${locations.slice(0, 2).join(" · ")} and ${locations.length - 2} more` : locations.join(" · ");
}

export function JobCard({ job, isNew, isSaved, resumeSkills, onSave, onPractice }: {
  job: JobPosting;
  isNew?: boolean;
  isSaved: boolean;
  resumeSkills?: string[];
  onSave: () => void;
  onPractice: () => void;
}) {
  const facts = [
    job.workplaceType,
    job.minimumYears !== null && (job.minimumYears === 0 ? "No experience needed" : `${job.minimumYears}+ years`),
    ...job.annualSalaries.slice(0, 1).map(salaryLabel),
    job.publishedAt && postedLabel(job.publishedAt),
  ].filter(Boolean) as string[];
  const missing = resumeSkills ? job.skills?.filter((skill) => !resumeSkills.includes(skill)) ?? [] : [];
  const feed = job.source !== employerSource ? feedNames.find((name) => name === job.source) ?? "a job board" : undefined;
  return (
    <li className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          <h3 className="text-base leading-snug font-semibold text-slate-950">
            {job.title}
            {isNew && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 align-middle text-xs font-medium text-emerald-900">New</span>}
          </h3>
          <p className="mt-1 text-sm text-slate-700">{job.board}</p>
          <p className="mt-0.5 flex items-start gap-1 text-sm text-slate-600">
            <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> {placesLabel(job.locations)}
          </p>
        </div>
        <Button variant="ghost" className="-mt-2 -mr-2 size-11 shrink-0 p-0 sm:size-10" onClick={onSave} disabled={isSaved} aria-label={isSaved ? `Saved: ${job.title}` : `Save ${job.title}`}>
          {isSaved ? <BookmarkCheck className="size-5 text-brand" /> : <Bookmark className="size-5" />}
        </Button>
      </div>
      {!!facts.length && (
        <ul className="mt-3 flex flex-wrap gap-1.5 text-xs text-slate-700">
          {facts.map((fact) => <li key={fact} className="rounded-full bg-slate-100 px-2.5 py-1">{fact}</li>)}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <details className="group min-w-0 flex-1 basis-40 text-sm open:basis-full">
          <summary className="cursor-pointer py-2.5 font-medium text-brand">Details</summary>
          <div className="mt-1 space-y-3 [overflow-wrap:anywhere]">
            {!!missing.length && <p className="text-slate-700"><span className="font-medium">Not in your resume:</span> {missing.join(", ")}</p>}
            {job.description
              ? <p className="max-h-80 overflow-auto rounded-lg bg-slate-50 p-3 leading-relaxed whitespace-pre-line text-slate-700">{job.description}</p>
              : <p className="text-slate-600">The full description is on the employer’s page.</p>}
            {feed && <p className="text-xs text-slate-600">Found on <a href={job.jobUrl} target="_blank" rel="noreferrer" className="underline">{feed}</a>.</p>}
            {job.description && (
              <Button variant="outline" className="h-auto whitespace-normal" onClick={onPractice}><Mic className="size-4" aria-hidden="true" /> Practice an interview for this job</Button>
            )}
          </div>
        </details>
        <a href={job.applyUrl} target="_blank" rel="noreferrer" aria-label={`Apply for ${job.title} at ${job.board}`}
          className={cn(buttonVariants(), "min-h-11 px-5 sm:min-h-10")}>
          Apply <ExternalLink className="size-4" aria-hidden="true" />
        </a>
      </div>
    </li>
  );
}
