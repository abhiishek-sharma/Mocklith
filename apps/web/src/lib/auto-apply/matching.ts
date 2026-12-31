import { z } from "zod";
import { extraPublishers } from "../job-source-catalog";
import { countryCode, countryName, isInMarket, remoteEligibility } from "../job-eligibility";
import { defaultJobSearchFilters, matchesJobFilters, type JobPosting } from "../job-search";

export const portals = ["Naukri", "Instahyre", "Hirist", "iimjobs"] as const;
export type Portal = typeof portals[number];
export const sources = [...portals, "Career pages", "Job boards"] as const;
export const screenSchema = z.object({
  skills: z.array(z.string().trim().min(1).max(64)).min(1).max(50),
  workRights: z.enum(["authorized", "sponsorship", "unknown"]),
  fullTime: z.boolean(),
  minimum: z.number().int().min(0).max(1_000_000_000),
  currency: z.string().regex(/^(?:[A-Z]{3})?$/),
}).refine(screen => !screen.minimum || !!screen.currency, "Choose a currency for your minimum pay.");
export const preferencesSchema = z.object({
  screen: screenSchema.optional(),
  sources: z.array(z.enum(sources)).max(sources.length),
  publishers: z.array(z.enum(extraPublishers)).max(extraPublishers.length).optional(),
  roles: z.array(z.string().min(1).max(40)).max(20),
  keywords: z.array(z.string().trim().min(1).max(100)).max(10),
  years: z.number().int().min(0).max(60),
  locations: z.array(z.string().trim().min(1).max(100)).max(12),
  remote: z.boolean(),
  country: z.string().trim().max(80).refine(value => !!countryName(value)),
}).refine(p => p.roles.length || p.keywords.length)
  .refine(p => p.sources.length || p.publishers?.length);
export type Preferences = z.infer<typeof preferencesSchema>;
export type Match = { token: string; job: JobPosting; source: Portal | "Career pages" };
export type Outcome = { state: "submitted" | "review" | "unknown"; message: string };
export type Preview = { screened?: { job: JobPosting; reason: string; status: "review" | "skip" }[]; matches: Match[]; manual?: JobPosting[]; notes: string[] };

// Treat explicit workplace phrases as evidence. "Hybrid AI" and "remote sensing" are not modes.
export function workplaceEvidence(job: JobPosting): JobPosting {
  if (job.workplaceType || !job.description) return job;
  const text = job.description;
  const match = text.match(/(?:\b(?:work(?:place| mode| arrangement| model| location)|job location|location type)\s*[:–-]\s*|\(\s*)(on[ -]?site|hybrid|remote)(?=\s*(?:[.,;)\n]|$))/i)
    ?? text.match(/\b(on[ -]?site|hybrid|remote)\s+(?:role|position|work(?:ing)? model|arrangement|schedule)\b/i);
  if (!match) return job;
  if (/^remote$/i.test(match[1])) return { ...job, workplaceType:"Remote",
    remoteEligibility:job.remoteEligibility ?? remoteEligibility(text,[],job.locations) };
  return { ...job, workplaceType:/^hybrid$/i.test(match[1]) ? "Hybrid" : "On-site" };
}

export function matchesPreferences(job: JobPosting, prefs: Preferences) {
  if (prefs.screen) job = workplaceEvidence(job);
  if (job.workplaceType === "Remote" && !prefs.remote) return false;
  // A remote listing explicitly based in the requested country can be reviewed
  // when the feed omits hiring eligibility. Never bypass a stated exclusion.
  const eligibility = job.remoteEligibility;
  const localRemote = prefs.screen && job.workplaceType === "Remote" &&
    !eligibility?.worldwide && !eligibility?.countries.length &&
    !eligibility?.excludes.includes(countryCode(prefs.country) ?? "") &&
    isInMarket(job.locations, prefs.country);
  const locations = job.workplaceType === "Remote" ? (localRemote ? [] : ["Remote"]) : prefs.locations;
  if (prefs.remote && !locations.length && !localRemote) return false;
  const filters = {
    ...defaultJobSearchFilters, locations, roles: prefs.roles, experience: prefs.screen && job.minimumYears === null ? "" : String(prefs.years), workFromCountry: prefs.country,
  };
  return (prefs.keywords.length ? prefs.keywords : [""]).some(keywords => matchesJobFilters(job, { ...filters, keywords }));
}

// Never accept an arbitrary user URL as an automation target.
export function destination(link: string): Match["source"] | undefined {
  if (!URL.canParse(link)) return;
  const { protocol, port, username, password, hostname, pathname } = new URL(link);
  if (protocol !== "https:" || port || username || password) return;
  if (/^(?:www\.)?naukri\.com$/.test(hostname) && /^\/job-listings-[\w-]+\/?$/i.test(pathname)) return "Naukri";
  if (/^(?:www\.)?instahyre\.com$/.test(hostname) && /^\/job-\d+-[\w-]+\/?$/i.test(pathname)) return "Instahyre";
  if (/^\/j\/[a-z0-9-]+-\d+\/?$/i.test(pathname)) {
    if (hostname === "www.hirist.com") return "Hirist";
    if (hostname === "www.iimjobs.com") return "iimjobs";
  }
  if (hostname === "apply.workable.com" && /^\/(?:[\w-]+\/)?j\/[a-z0-9]+\/apply\/?$/i.test(pathname)) return "Career pages";
  if (/^[a-z0-9-]+\.recruitee\.com$/.test(hostname) && /^\/o\/[\w-]+\/c\/new\/?$/.test(pathname)) return "Career pages";
  if (/^(?:job-)?boards\.greenhouse\.io$/.test(hostname) && /^\/[\w-]+\/jobs\/\d+\/?$/.test(pathname)) return "Career pages";
  if (/^jobs\.(?:(?:eu\.)?lever\.co|ashbyhq\.com)$/.test(hostname) &&
    /^\/[\w.-]+\/[a-f0-9-]{32,36}\/(apply|application)\/?$/i.test(pathname)) return "Career pages";
}

// A feed may link to the description rather than the hosted application.
export function careerForm(job: JobPosting): JobPosting {
  const url = new URL(job.applyUrl);
  if (/^jobs\.(?:(?:eu\.)?lever\.co|ashbyhq\.com)$/.test(url.hostname) &&
      /^\/[\w.-]+\/[a-f0-9-]{32,36}\/?$/i.test(url.pathname)) {
    url.pathname = url.pathname.replace(/\/$/, "") + (url.hostname === "jobs.ashbyhq.com" ? "/application" : "/apply");
  } else if (url.hostname === "apply.workable.com" && /^\/(?:[\w-]+\/)?j\/[a-z0-9]+\/?$/i.test(url.pathname)) {
    url.pathname = url.pathname.replace(/\/$/, "") + "/apply/";
  } else if (/^[a-z0-9-]+\.recruitee\.com$/.test(url.hostname) && /^\/o\/[\w-]+\/?$/.test(url.pathname)) {
    url.pathname = url.pathname.replace(/\/$/, "") + "/c/new";
  }
  return url.href === job.applyUrl ? job : { ...job, applyUrl: url.href };
}

export function applicationKey(job: JobPosting) {
  const url = new URL(job.applyUrl);
  return url.origin + url.pathname.replace(/\/$/, "");
}
