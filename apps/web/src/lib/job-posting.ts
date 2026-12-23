import { remoteEligibility } from "./job-eligibility";
import { buildJobFitProfile } from "./job-fit";
import { getMinimumYears, jobWorkMode, type JobPosting } from "./job-search";
import { jobPortalFromHost } from "./job-source-catalog";

const platforms: Record<string, string> = {
  "job-boards.greenhouse.io": "Greenhouse", "boards.greenhouse.io": "Greenhouse",
  "jobs.ashbyhq.com": "Ashby", "jobs.lever.co": "Lever",
  "apply.workable.com": "Workable", "jobs.smartrecruiters.com": "SmartRecruiters",
};

export function dateValue(value: number | string | null | undefined): number | undefined {
  const date = typeof value === "number" ? value * 1000 : value ? Date.parse(value) : NaN;
  return Number.isFinite(date) && date > 0 ? date : undefined;
}

export function annualSalary(
  period: string | null | undefined, currency: string | null | undefined,
  minimum: number | null | undefined, maximum: number | null | undefined,
): JobPosting["annualSalaries"] {
  if (!["annual", "yearly", "1 year", "per-year-salary"].includes(period?.toLowerCase() ?? "") || !currency || (minimum == null && maximum == null)) return [];
  return [{ currency: currency.toUpperCase(), minimum: minimum ?? null, maximum: maximum ?? null }];
}

export function normalizePosting(
  source: string, allowedOrigins: readonly string[] | null, urlValue: string, job: Pick<JobPosting, "title" | "board" | "locations" | "workplaceType" | "annualSalaries" | "publishedAt" | "expiresAt">,
  description?: string | null,
  remoteCountries?: string[],
  applyUrl?: string | null,
): JobPosting[] {
  const link = secureListingLink(urlValue);
  if (!link || !job.title.trim()) return [];
  const url = new URL(link);
  if (allowedOrigins && !allowedOrigins.includes(url.origin)) return [];
  if (job.expiresAt && job.expiresAt <= Date.now()) return [];
  const identity = new URL(url);
  for (const key of [...identity.searchParams.keys()]) {
    if (key.startsWith("utm_") || ["gh_src", "gh_jid", "ref"].includes(key) && identity.pathname.includes("/jobs/")) {
      identity.searchParams.delete(key);
    }
  }
  identity.searchParams.sort();
  const descriptionText = (description ?? "")
    .replace(/<\/(?:p|li|div|h[1-6])>|<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"').replace(/[ \t]+/g, " ").replace(/\n[ \t]*\n+/g, "\n\n").trim();
  const statedMode = jobWorkMode(job.workplaceType);
  const inferredMode = jobWorkMode([job.title, ...job.locations].join(" ")) ??
    (/\b(?:fully remote|100% remote|remote (?:position|role)|work remotely from)\b/i.test(descriptionText) ? "Remote" : "");
  const workplaceType = statedMode ?? inferredMode;
  const application = secureListingLink(applyUrl);
  const directApply = application && (!allowedOrigins || allowedOrigins.includes(new URL(application).origin))
    ? application : url.href;
  return [{
    ...job,
    id: identity.origin + identity.pathname.replace(/\/$/, "") + (allowedOrigins ? "" : identity.search),
    source,
    platform: platforms[url.hostname] ?? jobPortalFromHost(url.hostname),
    jobUrl: url.href,
    applyUrl: directApply,
    description: descriptionText.slice(0, 12_000) || undefined,
    minimumYears: getMinimumYears(descriptionText),
    workplaceType,
    remoteEligibility: workplaceType === "Remote" ? remoteEligibility(descriptionText, remoteCountries, job.locations) : undefined,
    marketLocations: remoteCountries ? [] : job.locations,
    skills: buildJobFitProfile(descriptionText).skills,
  }];
}

export function secureListingLink(value: string | null | undefined): string | undefined {
  try {
    const url = new URL(value ?? "");
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {
    return undefined;
  }
}
