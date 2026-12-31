import { tailoredResume } from "@/lib/job-shortlist";
import { Bookmark, BookmarkCheck, ExternalLink, MapPin, Mic } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { employerSource, type JobPosting } from "@/lib/job-search";
import { cn } from "@/lib/utils";
import styles from "@/app/jobs/jobs.module.css";

const feedNames = ["Arbeitnow", "Jobicy", "Himalayas", "Remote OK", "We Work Remotely", "Working Nomads", "Remotive", "Youth4work", "Hacker News", "HN Who is hiring"];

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

export function JobCard({ job, isNew, isSaved, resumeSkills, originalText, shortlist, onSave, onPractice }: {
  job: JobPosting;
  isNew?: boolean;
  isSaved: boolean;
  resumeSkills?: string[];
  originalText?: string;
  shortlist?: { matched: string[]; proof?: string; facts: string[]; gaps: string[] };
  onSave: () => void;
  onPractice: () => void;
}) {
  const facts = [
    job.minimumYears !== null && (job.minimumYears === 0 ? "No experience needed" : `${job.minimumYears}+ years`),
    ...job.annualSalaries.slice(0, 1).map(salaryLabel),
    job.publishedAt ? postedLabel(job.publishedAt) : job.firstSeenAt
      ? `First indexed ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(job.firstSeenAt)}` : null,
  ].filter(Boolean) as string[];
  const missing = resumeSkills ? job.skills?.filter((skill) => !resumeSkills.includes(skill)) ?? [] : [];
  const feed = job.source === employerSource ? job.platform ?? "Company careers" :
    feedNames.find((name) => name === job.source) ?? "Job board";
  return (
    <li className={styles.row}>
      <div className={styles.details}>
        <div className={styles.flags}>
          <h3>{job.title}</h3>
          {isNew && <span className={styles.fresh}>New</span>}
        </div>
        <p className={styles.employer}>{job.board}</p>
        <ul className={styles.facts} aria-label="Job facts">
          <li><MapPin className="size-3.5 shrink-0" aria-hidden="true" /> {placesLabel(job.locations)}</li>
          {job.workplaceType && <li className={styles.workplace}>{job.workplaceType}</li>}
          {facts.map((fact) => <li key={fact}>{fact}</li>)}
          <li>{feed}</li>
        </ul>
      </div>
      <div className={styles.rowActions}>
        <Button variant="ghost" size="icon" onClick={onSave} disabled={isSaved} aria-label={isSaved ? `Saved: ${job.title}` : `Save ${job.title}`}>
          {isSaved ? <BookmarkCheck className="size-4 text-brand" /> : <Bookmark className="size-4" />}
        </Button>
        <a href={job.applyUrl} target="_blank" rel="noreferrer" aria-label={`Apply for ${job.title} at ${job.board}`}
          className={cn(buttonVariants({ variant: "outline" }), styles.apply)}>
          Apply <ExternalLink className="size-3.5" aria-hidden="true" />
        </a>
      </div>
      {shortlist && (
        <div className={styles.match}>
          {job.assessment && <p><strong>{job.assessment.label}</strong> · {job.assessment.method} · {job.assessment.reason}</p>}
          {shortlist.matched.length > 0
            ? <p><strong>Skills match</strong> {shortlist.matched.join(", ")}</p>
            : <p><strong>Role match</strong> This title matches the roles detected in your résumé.</p>}
          {shortlist.proof && <p><strong>From your résumé</strong> {shortlist.proof}</p>}
          {!!shortlist.facts.length && <details>
            <summary>Review tailored résumé bullets</summary>
            <ul className="list-disc pl-5">{shortlist.facts.map(line => <li key={line}>{line}</li>)}</ul>
            <a className="font-semibold underline" download="resume-bullets.txt"
              href={"data:text/plain;charset=utf-8," + encodeURIComponent(shortlist.facts.map(line => "• " + line).join("\n"))}>Download these exact lines</a>
            {originalText && <div className="mt-2">
              <p>Matching bullets move up within each complete list. Review the plain text before applying.</p>
              <button type="button" className="font-semibold underline" onClick={() => {
                const text = tailoredResume(originalText, shortlist.facts);
                const link = document.createElement("a");
                link.download = "resume.txt";
                link.href = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
                link.click();
                setTimeout(() => URL.revokeObjectURL(link.href), 10000);
              }}>Download full résumé</button>
            </div>}
          </details>}
          {shortlist.gaps.length > 0 && <p>{shortlist.gaps.join(" · ")}</p>}
        </div>
      )}
      <details className={styles.expand}>
        <summary>Details</summary>
        <div className="mt-1 space-y-3 [overflow-wrap:anywhere]">
          {!!missing.length && <p><strong>Not in your resume:</strong> {missing.join(", ")}</p>}
          {job.description
            ? <p className={styles.description}>{job.description}</p>
            : <p>The full description is on the employer’s page.</p>}
          <p className="text-xs">Source <a href={job.jobUrl} target="_blank" rel="noreferrer" className="underline">{feed}</a></p>
          {job.description && (
            <Button variant="outline" className="h-auto whitespace-normal" onClick={onPractice}><Mic className="size-4" aria-hidden="true" /> Practice an interview for this job</Button>
          )}
        </div>
      </details>
    </li>
  );
}
