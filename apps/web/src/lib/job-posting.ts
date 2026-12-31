import { requiredSkills } from "./job-competencies";
import { remoteEligibility } from "./job-eligibility";
import { buildJobFitProfile, hasAIDuties } from "./job-fit";
import { getMinimumYears, jobWorkMode, type JobPosting } from "./job-search";
import { jobPortalFromHost } from "./job-source-catalog";

const platforms: Record<string, string> = {
  "job-boards.greenhouse.io": "Greenhouse", "boards.greenhouse.io": "Greenhouse",
  "jobs.ashbyhq.com": "Ashby", "jobs.lever.co": "Lever", "jobs.eu.lever.co": "Lever",
  "apply.workable.com": "Workable", "jobs.smartrecruiters.com": "SmartRecruiters",
};

const namedCharacters: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", hellip: "…", bull: "•", middot: "·",
  lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", euro: "€", pound: "£", yen: "¥", copy: "©", reg: "®", trade: "™",
  eacute: "é", egrave: "è", uuml: "ü", ouml: "ö", auml: "ä", szlig: "ß", ntilde: "ñ", ccedil: "ç",
};

/** Turn HTML character codes, such as &rsquo; or &#8217;, into the characters they stand for. */
export function decodeCharacters(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|([a-z]{2,8}));/gi, (code, decimal, hex, name) => {
    if (name) return namedCharacters[name] ?? namedCharacters[name.toLowerCase()] ?? code;
    const point = decimal ? Number(decimal) : parseInt(hex, 16);
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : code;
  });
}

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
  const title = decodeCharacters(job.title).trim();
  const descriptionText = decodeCharacters((description ?? "")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(?:p|li|div|h[1-6])>|<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, " "))
    .replace(/[ \t\u00a0]+/g, " ").replace(/\n[ \t]*\n+/g, "\n\n").trim();
  const statedMode = jobWorkMode(job.workplaceType);
  const inferredMode = jobWorkMode([title, ...job.locations].join(" ")) ??
    (/\b(?:fully remote|100% remote|remote (?:position|role)|work remotely from)\b/i.test(descriptionText) ? "Remote" : "");
  const workplaceType = statedMode ?? inferredMode;
  const application = secureListingLink(applyUrl);
  const directApply = application && (!allowedOrigins || allowedOrigins.includes(new URL(application).origin))
    ? application : url.href;
  return [{
    ...job,
    title,
    board: decodeCharacters(job.board).trim(),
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
    requiredSkills: requiredSkills(descriptionText, line => buildJobFitProfile(line).skills),
    aiDuties: hasAIDuties(descriptionText) || undefined,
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
