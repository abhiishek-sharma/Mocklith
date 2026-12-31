import { canWorkRemotelyFrom, countryName, isInMarket, remoteMarket, type RemoteEligibility } from "./job-eligibility";
import type { ShortlistPreferences } from "./job-shortlist";
import { appliedAIRelevance, isAIJob, jobFit, jobInRole, resumeRoleQueries, type JobFitProfile } from "./job-fit";

/** The source of every job that was read from an employer's own career page. */
export const employerSource = "Employer career sites";

export const jobWorkModes = ["Remote", "Hybrid", "On-site"] as const;
export type JobWorkMode = (typeof jobWorkModes)[number];
export const jobFreshnessOptions = [1, 7, 30] as const;
export type JobFreshness = (typeof jobFreshnessOptions)[number];
export const quickWatchHours = 5 / 60;
export const jobWatchHours = [quickWatchHours, 1, 3, 6, 12, 24] as const;

export function watchFrequencyLabel(hours: number): string {
  if (hours < 1) return `every ${Math.round(hours * 60)} minutes`;
  return hours === 1 ? "every hour" : `every ${hours} hours`;
}

export function jobWorkMode(value: string): JobWorkMode | undefined {
  if (/\bhybrid\b/i.test(value)) return "Hybrid";
  if (/\bon[ -]?site\b/i.test(value)) return "On-site";
  if (/\bremote\b/i.test(value)) return "Remote";
}

export interface JobSearchFilters {
  locations: string[];
  keywords: string;
  experience: string;
  includeUnknownExperience: boolean;
  salary: string;
  currency: string;
  workFromCountry?: string;
  resumeFit?: JobFitProfile;
  workplace?: JobWorkMode;
  postedWithinDays?: JobFreshness;
  employerOnly?: boolean;
  appliedAI?: boolean;
  linkedIn?: boolean;
  shortlist?: ShortlistPreferences;
  /** Kinds of work, such as "software" or "data". */
  roles?: string[];
}

export const defaultJobSearchFilters: JobSearchFilters = {
  locations: [], keywords: "", experience: "", includeUnknownExperience: true, salary: "", currency: "",
  workFromCountry: undefined,
};

/** What a person sees before they choose filters of their own. */
export const startingJobFilters: JobSearchFilters = { ...defaultJobSearchFilters, linkedIn: true };

export interface JobPosting {
  id: string;
  title: string;
  board: string;
  source?: string;
  platform?: string;
  description?: string;
  /** Index reference for loading the description on the server. */
  employerBoardKey?: string;
  locations: string[];
  workplaceType: string;
  minimumYears: number | null;
  annualSalaries: { currency: string; minimum: number | null; maximum: number | null }[];
  jobUrl: string;
  applyUrl: string;
  publishedAt?: number;
  firstSeenAt?: number;
  expiresAt?: number;
  remoteEligibility?: RemoteEligibility;
  marketLocations?: string[];
  skills?: string[];
  aiDuties?: boolean;
  fitScore?: number;
  skillAffinity?: number;
  requiredSkills?: string[];
  relatedSkills?: string[];
  rankingScore?: number;
  assessment?: { label: "Strong fit" | "Stretch" | "Skip"; reason: string; method: "Rules" | "Semantic" };
  matchedSkills?: string[];
}

export interface JobSearchResult {
  jobs: JobPosting[];
  sources: string[];
  unavailable: string[];
  /** Career pages read so far, out of all of them, and whether more are on their way. */
  employers?: { read: number; total: number; loading: boolean };
}

export interface JobSearchPage extends JobSearchResult {
  /** How many jobs match in all. jobs holds the first of them. */
  total: number;
}

export interface JobWatchStatus {
  settings: { filters: JobSearchFilters; hours: number } | null;
  latest: (JobSearchResult & { decisions?: { company: string; received: number }[]; checkedAt: string; newJobIds?: string[] }) | null;
  nextCheckAt: string | null;
  error: string | null;
}

export function webJobSearchUrl(keywords: string, location?: string, workFromCountry = ""): string {
  const market = location && remoteMarket(location);
  const query = [keywords || "jobs", market || location, workFromCountry && (market || /^remote$/i.test(location ?? "")) ? `remote hiring from ${workFromCountry}` : ""].filter(Boolean).join(" ");
  return `https://www.google.com/search?${new URLSearchParams({ q: query, ibp: "htl;jobs" })}`;
}

export const jobApplicationStatuses = ["saved", "submitted", "reply", "interview", "rejected"] as const;
export type JobApplicationStatus = (typeof jobApplicationStatuses)[number];

export interface JobApplication {
  id: string;
  job: JobPosting;
  status: JobApplicationStatus;
  reachedInterview?: boolean;
  recruiterFeedback?: string;
  updatedAt: string;
}

export function getMinimumYears(description: string): number | null {
  // Profiles use completed years. Do not parse the "5" in "2.5 years" as five years.
  description = description.replace(/\b(\d{1,2}\.\d+)\s*(?=\+?\s*(?:years?|yrs?)\b)/gi,
    (_, value: string) => Math.ceil(Number(value)) + " ");
  const matches = description.matchAll(
    /(?:\bat least\s+|\bminimum(?:\s+of)?\s+)(\d{1,2})\s*\+?\s*years?\s+(?:of\s+)?[^.!?\n]{0,55}?\bexperience\b|\b(\d{1,2})\s*\+\s*years?\s+(?:of\s+)?[^.!?\n]{0,55}?\bexperience\b/gi,
  );
  const direct = description.matchAll(/\b(\d{1,2})\s*(?:\+\s*|or more\s+)?(?:yrs?|years?)(?:['’]s?)?\s+(?:of\s+)?(?:relevant\s+|professional\s+|hands-on\s+)?(?:experience|exp)\b/gi);
  // "3–5 years" and "3 to 5 years" ask for at least the lower number.
  const ranges = description.matchAll(
    /\b(\d{1,2})\s*(?:[-–—]|to)\s*\d{1,2}\s*\+?\s*(?:years?|yrs?)\b[^.!?\n]{0,55}?\b(?:experience|exp)\b|\bexperience\s*[:–-]?\s*(\d{1,2})\s*(?:[-–—]|to)\s*\d{1,2}\s*(?:years?|yrs?)\b/gi,
  );
  const minimums = Array.from([...matches, ...ranges], (match) => Number(match[1] ?? match[2]));
  for (const match of direct) {
    const before = description.slice(Math.max(0, match.index - 32), match.index);
    const after = description.slice(match.index + match[0].length, match.index + match[0].length + 32);
    if (/(?:\d\s*(?:[-–—]|to)|\bup to|\bat most|\bmaximum(?: of)?|\bpreferred:?|\bless than)\s*$/i.test(before)
      || /^\s*(?:is )?(?:preferred|desirable|optional|a plus)/i.test(after)) continue;
    minimums.push(Number(match[1]));
  }
  return minimums.length ? Math.max(...minimums) : null;
}

/** The fewest years that a job title such as "Senior Engineer" or "Intern" usually asks for. */
function titleYears(title: string): number | null {
  if (/\b(?:intern(?:ship)?|trainee|apprentice|fresher|graduate|entry[ -]level|junior|jr)\b/i.test(title)) return 0;
  if (/\b(?:principal|distinguished|director|head of|vp|vice president|chief)\b/i.test(title)) return 10;
  if (/\b(?:staff|lead|(?<!product |project |program |account |success |marketing |community )manager)\b/i.test(title)) return 6;
  if (/\b(?:senior|sr)\b/i.test(title)) return 4;
  return null;
}

function words(value: string): string[] {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

const titleAliases: Record<string, string> = {
  backend: "back end", frontend: "front end", fullstack: "full stack", ml: "machine learning",
};

/** Words of a job title in one form, so "Backend Engineers" finds "Back-End Engineer". */
function titleWords(value: string): string[] {
  return words(value).map((word) => word.length > 3 ? word.replace(/([^s])s$/, "$1") : word)
    .flatMap((word) => words(titleAliases[word] ?? word));
}

const locationAliases: Record<string, string> = {
  usa: "united states", us: "united states", uk: "united kingdom",
  bangalore: "bengaluru", bombay: "mumbai", gurgaon: "gurugram",
  anywhere: "worldwide",
};

const delhiNCR = ["delhi", "new delhi", "gurugram", "noida", "greater noida", "ghaziabad", "faridabad"];

function locationWords(label: string): string[] {
  return words(label).flatMap((word) => words(locationAliases[word] ?? word));
}

export function addJobLocation(locations: string[], value: string): string[] {
  const clean = value.trim().replace(/\s+/g, " ");
  const key = locationWords(clean).join(" ");
  return key && !locations.some((place) => locationWords(place).join(" ") === key) ? [...locations, clean] : locations;
}

export function restoreJobFilters(filters: Partial<JobSearchFilters> & { location?: string }): JobSearchFilters {
  return {
    ...defaultJobSearchFilters,
    ...filters,
    locations: (filters.locations ?? (filters.location ? [filters.location] : [])).reduce(addJobLocation, [] as string[]),
  };
}

function preferredLocation(job: JobPosting, locations: string[], workFromCountry = ""): number {
  return locations.findIndex((place) => {
    const wanted = locationWords(place);
    if (wanted.includes("remote")) {
      const market = remoteMarket(place);
      const remote = /\bremote\b/i.test(job.workplaceType);
      if (!remote || (workFromCountry && !canWorkRemotelyFrom(job.remoteEligibility, workFromCountry))) return false;
      if (market) return isInMarket(job.marketLocations ?? job.locations, market);
      if (wanted.length === 1) return true;
    }
    if (wanted.includes("ncr") && wanted.every((word) => ["ncr", "delhi", "new", "india"].includes(word))) {
      return job.locations.some((label) => {
        const listed = ` ${locationWords(label).join(" ")} `;
        return delhiNCR.some((city) => listed.includes(` ${city} `));
      });
    }
    const country = countryName(place);
    if (country && isInMarket(job.locations, country)) return true;
    return wanted.length > 0 && [...job.locations, ""].some((label) => {
      const listed = new Set(locationWords(`${label} ${job.workplaceType}`));
      return wanted.every((word) => listed.has(word));
    });
  });
}

export function matchesJobFilters(job: JobPosting, filters: JobSearchFilters, now = Date.now()): boolean {
  if (job.expiresAt !== undefined && job.expiresAt <= now) return false;
  if (filters.employerOnly && job.source !== employerSource) return false;
  if (filters.roles?.length && !filters.roles.some((role) => role === "ai" ? isAIJob(job.title, job.skills, job.aiDuties) : jobInRole(job.title, role))) return false;
  if (filters.postedWithinDays) {
    if (!job.publishedAt && !filters.shortlist) return false;
    if (job.publishedAt && (job.publishedAt > now || job.publishedAt < now - filters.postedWithinDays * 86_400_000)) return false;
  }
  if (filters.workplace && jobWorkMode(job.workplaceType) !== filters.workplace) return false;
  if (filters.workplace === "Remote" && filters.workFromCountry && !canWorkRemotelyFrom(job.remoteEligibility, filters.workFromCountry)) return false;
  if (filters.appliedAI && !appliedAIRelevance(job.title, job.skills)) return false;
  if (filters.appliedAI && job.workplaceType === "Remote" &&
    filters.workFromCountry && !canWorkRemotelyFrom(job.remoteEligibility, filters.workFromCountry)) return false;
  if (filters.locations.length && preferredLocation(job, filters.locations, filters.workFromCountry) === -1) return false;
  const wanted = titleWords(filters.keywords);
  if (wanted.length) {
    const listed = titleWords([job.title, job.board, ...(job.skills ?? [])].join(" "));
    if (wanted.some((word) => !listed.includes(word))) return false;
  }
  if (filters.resumeFit && !jobFit(filters.resumeFit, job.title, job.skills).score) return false;
  if (filters.experience !== "") {
    const needed = job.minimumYears ?? titleYears(job.title);
    if (needed === null && !filters.includeUnknownExperience) return false;
    if (needed !== null && needed > Number(filters.experience)) return false;
  }
  if (!filters.salary) return true;
  const salaryRanges = job.annualSalaries.filter(({ currency }) => currency === filters.currency.toUpperCase());
  return (
    (!!filters.shortlist && !salaryRanges.length) ||
    salaryRanges.some(({ minimum, maximum }) => (maximum ?? minimum ?? -1) >= Number(filters.salary))
  );
}

export function jobRoleQueries(filters: Pick<JobSearchFilters, "appliedAI" | "resumeFit" | "roles">): string[] {
  if (filters.appliedAI) return ["AI engineer", "forward deployed engineer", "AI solutions architect"];
  if (filters.roles?.length === 1 && filters.roles[0] === "ai") return ["AI engineer", "machine learning engineer", "AI intern"];
  if (filters.roles?.length === 1 && filters.roles[0] === "software" && filters.resumeFit?.roles.includes("qa")) return ["QA engineer", "software engineer"];
  if (filters.roles?.length) return resumeRoleQueries({ roles: filters.roles, skills: [] }, filters.roles.length);
  return filters.resumeFit ? resumeRoleQueries(filters.resumeFit) : [];
}

export function rankJob(job: JobPosting, profile: JobFitProfile | undefined, appliedAI = false): JobPosting {
  if (!profile && !appliedAI) return job;
  const fit: ReturnType<typeof jobFit> = profile ? jobFit(profile, job.title, job.skills) : { score: 0, skills: [] };
  const focusScore = appliedAI ? appliedAIRelevance(job.title, job.skills) * 5 : 0;
  return { ...job, fitScore: fit.score + focusScore, matchedSkills: fit.skills,
    relatedSkills: fit.related };
}

export function compareJobListings(left: JobPosting, right: JobPosting): number {
  return (right.fitScore ?? 0) - (left.fitScore ?? 0) ||
    (right.skillAffinity ?? 0) - (left.skillAffinity ?? 0) ||
    (right.publishedAt ?? 0) - (left.publishedAt ?? 0) || left.title.localeCompare(right.title);
}

/** Show a job that an employer lists once per city as one job with all its places. */
export function mergePlaces(jobs: JobPosting[]): JobPosting[] {
  const merged = new Map<string, JobPosting>();
  for (const job of jobs) {
    const key = `${job.board}\n${job.title}`.toLowerCase();
    const first = merged.get(key);
    merged.set(key, first ? { ...first, locations: [...new Set([...first.locations, ...job.locations])] } : job);
  }
  return [...merged.values()];
}
