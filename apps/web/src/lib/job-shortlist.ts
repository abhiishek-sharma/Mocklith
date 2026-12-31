import { buildJobFitProfile } from "./job-fit";
import { compareJobListings, type JobPosting, type JobSearchFilters } from "./job-search";

export const companyStages = ["Early stage", "Growth stage", "Established"] as const;

export interface ShortlistPreferences {
  morning?: boolean;
  semantic?: boolean;
  web?: boolean;
  sponsorship: boolean;
  companyStage?: (typeof companyStages)[number];
  exclude?: string[];
}

export function sponsorshipStatus(description = ""): "available" | "unavailable" | "unknown" {
  if (/\b(?:no|without) (?:visa |immigration )?sponsorship\b|\b(?:cannot|can not|will not|do not|unable to) (?:offer |provide )?(?:(?:visa |immigration )?sponsorship|sponsor)\b|\b(?:visa |immigration )sponsorship (?:is )?not (?:available|provided|offered)\b/i.test(description)) {
    return "unavailable";
  }
  return /\b(?:visa |immigration )sponsorship (?:is )?(?:available|provided|offered)\b|\b(?:we|employer) (?:can|will) (?:offer |provide )?(?:visa sponsorship|sponsor)\b/i.test(description)
    ? "available" : "unknown";
}

function companyStage(description = "") {
  if (/\b(?:we are|we're|our company is) (?:an? )?(?:early[- ]stage|pre[- ]seed|seed[- ]stage)\b/i.test(description)) return "Early stage";
  if (/\b(?:we are|we're|our company is) (?:an? )?(?:growth[- ]stage|series [b-d])\b/i.test(description)) return "Growth stage";
  if (/\b(?:we are|we're|our company is) (?:an? )?(?:established company|publicly traded company)\b/i.test(description)) return "Established";
}

export function meetsShortlistPreferences(job: JobPosting, preferences: ShortlistPreferences): boolean {
  if (preferences.sponsorship && sponsorshipStatus(job.description) === "unavailable") return false;
  const titleAndEmployer = (job.title + " " + job.board).toLowerCase();
  return !preferences.exclude?.some((term) => titleAndEmployer.includes(term.toLowerCase()));
}

export function shortlistOrder(filters: JobSearchFilters) {
  function preferenceWeight(job: JobPosting) {
    return Number(!!filters.shortlist?.sponsorship && sponsorshipStatus(job.description) === "available") +
      Number(!!filters.shortlist?.companyStage && companyStage(job.description) === filters.shortlist.companyStage);
  }
  return (a: JobPosting, b: JobPosting) => preferenceWeight(b) - preferenceWeight(a) ||
    (b.rankingScore ?? -10) - (a.rankingScore ?? -10) || compareJobListings(a, b);
}

export function resumeEvidence(text: string): string[] {
  return text.split(/\r?\n/).map((line) => line.replace(/^\s*[•\-–]\s*/, "").trim())
    .filter((line) => /\b(?:built|designed|developed|deployed|implemented|led|launched|created|delivered|maintained|automated|improved|reduced|increased)\b/i.test(line))
    .slice(0, 100);
}

export function explainShortlist(job: JobPosting, filters: JobSearchFilters, evidence: string[]) {
  const matched = job.matchedSkills?.slice(0, 3) ?? [];
  const facts = evidence.filter((line) => buildJobFitProfile(line).skills.some((skill) => matched.includes(skill)));
  const gaps = [];
  if (matched.length && job.relatedSkills?.length) gaps.push("Related experience in " + job.relatedSkills.join(", "));
  if (!job.publishedAt) gaps.push("Posting date unspecified");
  if (!job.annualSalaries.length) gaps.push("Pay unspecified");
  else if (filters.salary && !job.annualSalaries.some(({ currency }) => currency === filters.currency)) gaps.push("Pay is in another currency");
  if (filters.shortlist?.sponsorship && sponsorshipStatus(job.description) === "unknown") gaps.push("Sponsorship unspecified");
  if (job.workplaceType === "Remote" && (!job.remoteEligibility || (!job.remoteEligibility.worldwide && !job.remoteEligibility.countries.length))) gaps.push("Remote eligibility unspecified");
  if (filters.shortlist?.companyStage && companyStage(job.description) === undefined) gaps.push("Company stage unspecified");
  return { matched, proof: facts[0], facts: [...new Set(facts)].slice(0, 6), gaps };
}

export function confirmedRejections(items: import("./job-search").JobApplication[], decisions: { company: string; received: number }[]) {
  return items.filter(item => {
    if (!["submitted", "reply"].includes(item.status)) return false;
    const company = item.job.board.trim().toLowerCase();
    return decisions.some(d => d.company.toLowerCase() === company && d.received > Date.parse(item.updatedAt))
      && items.filter(other => other.job.board.trim().toLowerCase() === company && other.status !== "saved").length === 1;
  });
}

/** Move intact accomplishment bullets only within a contiguous block. Never cross employer headings. */
export function tailoredResume(text: string, facts: string[]) {
  const lines = text.split(/\r?\n/);
  const selected = new Set(facts);
  const bullet = /^\s*[•–-]\s+/;
  const priority = (line: string) => Number(selected.has(line.replace(bullet, "").trim()));
  for (let start = 0; start < lines.length;) {
    if (!bullet.test(lines[start])) { start++; continue; }
    let end = start + 1;
    while (end < lines.length && bullet.test(lines[end])) end++;
    // A following continuation line might belong to the last bullet.
    if (end === lines.length || !lines[end].trim()) {
      const block = lines.slice(start, end).sort((a, b) => priority(b) - priority(a));
      block.forEach((line, index) => { lines[start + index] = line; });
    }
    start = end;
  }
  return lines.join("\n");
}
