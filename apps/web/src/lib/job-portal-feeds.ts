import { SaxesParser } from "saxes";
import { z } from "zod";
import { countryCode } from "./job-eligibility";
import { dateValue, normalizePosting, secureListingLink } from "./job-posting";
import { jobPortalFromHost, portalRefreshMinutes, type SearchPublisher, type JobPortal } from "./job-source-catalog";
import type { JobPosting } from "./job-search";

const minute = 60_000;
type PortalResult = { jobs: JobPosting[]; partial: boolean };
type CachedPortal = { request: Promise<PortalResult>; checkAfter: number; successful?: { jobs: JobPosting[]; checkedAt: number } };
const portalQueries = new Map<string, CachedPortal>();

export function refreshJobPortal(portal: JobPortal, queryKey: string, load: () => Promise<PortalResult>): Promise<PortalResult> {
  const key = JSON.stringify([portal, queryKey]);
  const previous = portalQueries.get(key);
  const now = Date.now();
  if (previous && previous.checkAfter > now) return previous.request;
  if (!previous && portalQueries.size >= 128) {
    const oldest = portalQueries.keys().next().value;
    if (oldest) portalQueries.delete(oldest);
  }
  const interval = portalRefreshMinutes[portal] * minute;
  const entry: CachedPortal = {
    checkAfter: now + interval,
    successful: previous?.successful,
    request: Promise.resolve().then(load).then((result) => {
      if (!result.partial) {
        entry.successful = { jobs: result.jobs, checkedAt: Date.now() };
        return result;
      }
      const last = entry.successful;
      if (!last || Date.now() - last.checkedAt >= interval * 2) return result;
      const jobs = new Map(last.jobs.map((job) => [job.id, job]));
      for (const job of result.jobs) jobs.set(job.id, job);
      return { jobs: [...jobs.values()], partial: true };
    }, (error) => {
      if (portal === "HN Who is hiring") entry.checkAfter = Date.now() + 5 * minute;
      const last = entry.successful;
      if (last && Date.now() - last.checkedAt < interval * 2) return { jobs: last.jobs, partial: true };
      throw error;
    }),
  };
  portalQueries.set(key, entry);
  return entry.request;
}

async function fetchPortal(url: string | URL, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(12_000), redirect: "error", cache: "no-store" });
  if (!response.ok) throw new Error(`Job portal returned HTTP ${response.status}`);
  return response;
}

function remoteRegions(location: string): string[] {
  return location.split(/[,;/|]/).flatMap((part) => {
    const label = part.trim();
    if (/^(?:global|worldwide|anywhere(?: in the world)?)$/i.test(label)) return ["Worldwide"];
    const country = countryCode(label.replace(/\s*[-–]\s*remote$/i, ""));
    return country ? [country] : [];
  });
}

function remoteListing(source: string, origins: string[], url: string, title: string, company: string, location: string, publishedAt?: number, description?: string) {
  return normalizePosting(source, origins, url, {
    title, board: company, locations: location ? [location] : [],
    publishedAt, workplaceType: "Remote", annualSalaries: [],
  }, description, remoteRegions(location)).map((job) => ({
    ...job, description: job.description?.slice(0, 1600),
  }));
}

const remoteOKJob = z.object({
  position: z.string(), company: z.string(), url: z.string().url(),
  location: z.string().nullish(), epoch: z.number().nullish(), description: z.string().nullish(),
});
export async function loadRemoteOK(): Promise<PortalResult> {
  const response = await fetchPortal("https://remoteok.com/api");
  const jobs = z.array(z.unknown()).parse(await response.json()).flatMap((item) => {
    const parsed = remoteOKJob.safeParse(item);
    if (!parsed.success) return [];
    const job = parsed.data;
    return remoteListing("Remote OK", ["https://remoteok.com", "https://www.remoteok.com"],
      job.url, job.position, job.company, job.location ?? "", dateValue(job.epoch), job.description ?? undefined);
  });
  return { jobs, partial: false };
}

const workingNomadsJob = z.object({
  title: z.string(), company_name: z.string(), url: z.string().url(),
  location: z.string().nullish(), pub_date: z.string().nullish(), description: z.string().nullish(),
});
export async function loadWorkingNomads(): Promise<PortalResult> {
  const response = await fetchPortal("https://www.workingnomads.com/api/exposed_jobs/");
  const jobs = z.array(z.unknown()).parse(await response.json()).flatMap((item) => {
    const parsed = workingNomadsJob.safeParse(item);
    if (!parsed.success) return [];
    const job = parsed.data;
    return remoteListing("Working Nomads", ["https://www.workingnomads.com", "https://workingnomads.com"],
      job.url, job.title, job.company_name, job.location ?? "", dateValue(job.pub_date), job.description ?? undefined);
  });
  return { jobs, partial: false };
}

const remotiveJob = z.object({
  title: z.string(), company_name: z.string(), url: z.string().url(),
  candidate_required_location: z.string().nullish(), publication_date: z.string().nullish(), description: z.string().nullish(),
});
export async function loadRemotive(): Promise<PortalResult> {
  const response = await fetchPortal("https://remotive.com/api/remote-jobs");
  const data = z.object({ jobs: z.array(z.unknown()) }).parse(await response.json());
  const jobs = data.jobs.flatMap((item) => {
    const parsed = remotiveJob.safeParse(item);
    if (!parsed.success) return [];
    const job = parsed.data;
    return remoteListing("Remotive", ["https://remotive.com", "https://www.remotive.com"],
      job.url, job.title, job.company_name, job.candidate_required_location ?? "", dateValue(job.publication_date), job.description ?? undefined);
  });
  return { jobs, partial: false };
}

type RssItem = Record<string, string | undefined>;
function parseRssItems(xml: string): RssItem[] {
  const items: RssItem[] = [];
  const fields = new Set(["title", "link", "pubDate", "region", "country", "description"]);
  let entry: RssItem | undefined;
  let field: string | undefined;
  let isFeed = false;
  const parser = new SaxesParser();
  parser.on("doctype", () => { throw new Error("Unexpected document type in job feed"); });
  parser.on("opentag", ({ name }) => {
    if (name === "channel") isFeed = true;
    if (name === "item") entry = {};
    else if (entry && fields.has(name)) field = name;
  });
  const append = (value: string) => {
    if (entry && field) entry[field] = (entry[field] ?? "") + value;
  };
  parser.on("text", append);
  parser.on("cdata", append);
  parser.on("closetag", ({ name }) => {
    if (name === "item" && entry) {
      items.push(entry);
      entry = undefined;
    }
    if (name === field) field = undefined;
  });
  parser.write(xml).close();
  if (!isFeed) throw new Error("The job feed answered with another page");
  return items;
}

export async function loadWeWorkRemotely(): Promise<PortalResult> {
  const response = await fetchPortal("https://weworkremotely.com/remote-jobs.rss");
  const jobs = parseRssItems(await response.text()).flatMap(({ title, link, pubDate, region, country, description }) => {
    if (!title || !link) return [];
    const match = title.match(/^([^:]+):\s*(.+)$/);
    const location = [...new Set([region?.trim(), country?.trim()].filter(Boolean))].join(", ");
    return remoteListing("We Work Remotely", ["https://weworkremotely.com", "https://www.weworkremotely.com"],
      link.trim(), match?.[2] ?? title, match?.[1]?.trim() ?? "Employer on We Work Remotely", location, dateValue(pubDate), description);
  });
  return { jobs, partial: false };
}

const youth4workJob = z.object({
  title: z.string(), company: z.string(), url: z.string().url(),
  city: z.string().nullish(), posted: z.string().nullish(), type: z.string().nullish(),
  skills: z.string().nullish(), experienceYears: z.union([z.number(), z.string()]).nullish(),
  salaryLakhsPerYear: z.string().nullish(),
});
export async function loadYouth4work(keywords: string, city?: string): Promise<PortalResult> {
  const response = await fetchPortal("https://mcp.youth4work.com/api/v1/public/tools/search_jobs", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: keywords || undefined, city }),
  });
  const data = z.object({ results: z.array(z.unknown()) }).parse(await response.json());
  const jobs = data.results.flatMap((item) => {
    const parsed = youth4workJob.safeParse(item);
    if (!parsed.success) return [];
    const job = parsed.data;
    const minYears = String(job.experienceYears ?? "").trim().match(/^(\d{1,2})(?:\s*[-–]\s*\d{1,2}|\s*\+)?$/)?.[1];
    const salary = job.salaryLakhsPerYear?.trim().match(/^(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)$/);
    const annualSalaries = salary ? [{ currency: "INR", minimum: Number(salary[1]) * 100_000, maximum: Number(salary[2]) * 100_000 }] : [];
    return normalizePosting("Youth4work", ["https://www.cos.youth4work.com", "https://www.youth4work.com", "https://youth4work.com"], job.url, {
      title: job.title, board: job.company, locations: job.city ? [job.city, "India"] : ["India"],
      workplaceType: job.type === "work-from-home" ? "Remote" : "",
      publishedAt: dateValue(job.posted), annualSalaries,
    }, job.skills ? `Listed skills: ${job.skills}` : undefined).map((posting) => ({
      ...posting, minimumYears: minYears ? Number(minYears) : null,
    }));
  });
  return { jobs, partial: false };
}

const joobleJob = z.object({
  title: z.string(), company: z.string(), location: z.string().nullish(),
  link: z.string().url(), snippet: z.string().nullish(), source: z.string().nullish(),
});
export async function loadJoobleIndia(key: string, keywords: string, location: string): Promise<PortalResult> {
  const response = await fetchPortal(`https://in.jooble.org/api/${encodeURIComponent(key)}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ keywords, location, page: 1, ResultOnPage: 30 }),
  });
  const data = z.object({ jobs: z.array(z.unknown()) }).parse(await response.json());
  const jobs = data.jobs.flatMap((item) => {
    const parsed = joobleJob.safeParse(item);
    if (!parsed.success) return [];
    const job = parsed.data;
    return normalizePosting("Jooble India", null, job.link, {
      title: job.title, board: job.company, locations: job.location ? [job.location] : [],
      workplaceType: "", annualSalaries: [],
    }, job.snippet).map((posting) => ({ ...posting, platform: job.source?.trim() || "Jooble India" }));
  });
  return { jobs, partial: false };
}

const jsearchJob = z.object({
  job_title: z.string(), employer_name: z.string(), job_apply_link: z.string().url(),
  apply_options: z.array(z.object({ publisher: z.string().nullish(), apply_link: z.string().url(), is_direct: z.boolean().nullish() })).nullish(),
  job_location: z.string().nullish(), job_city: z.string().nullish(), job_country: z.string().nullish(),
  job_description: z.string().nullish(), job_is_remote: z.boolean().nullish(),
  job_posted_at_datetime_utc: z.string().nullish(), job_publisher: z.string().nullish(),
});
export async function loadJSearch(key: string, keywords: string, location: string, country: string, publisher?: SearchPublisher, preferEmployer = false): Promise<PortalResult> {
  const query = [keywords || "jobs", location].filter(Boolean).join(" in ") + (publisher ? ` via ${publisher}` : "");
  const params = new URLSearchParams({ query, country, num_pages: "1", date_posted: "week" });
  const response = await fetchPortal(`https://api.openwebninja.com/jsearch/search-v2?${params}`, { headers: { "x-api-key": key } });
  const feed = z.object({ status: z.literal("OK"), data: z.union([z.array(z.unknown()), z.object({ jobs: z.array(z.unknown()) })]) }).parse(await response.json());
  const jobs = (Array.isArray(feed.data) ? feed.data : feed.data.jobs).flatMap((item) => {
    const parsed = jsearchJob.safeParse(item);
    if (!parsed.success) return [];
    const job = parsed.data;
    const place = job.job_location || [job.job_city, job.job_country].filter(Boolean).join(", ");
    const primary = { publisher: job.job_publisher, apply_link: job.job_apply_link };
    const option = publisher ? [primary, ...(job.apply_options ?? [])].find(({ apply_link }) =>
      jobPortalFromHost(new URL(apply_link).hostname) === publisher,
    ) : primary;
    if (!option || !secureListingLink(option.apply_link)) return [];
    // A publisher match must be backed by its actual domain. Only follow
    // employer alternatives attached to the very same listing by JSearch.
    const direct = preferEmployer ? job.apply_options?.find(item =>
      item.is_direct && secureListingLink(item.apply_link) && !jobPortalFromHost(new URL(item.apply_link).hostname)) : undefined;
    return normalizePosting("JSearch", null, option.apply_link, {
      title: job.job_title, board: job.employer_name, locations: place ? [place] : [],
      workplaceType: job.job_is_remote ? "Remote" : "",
      publishedAt: dateValue(job.job_posted_at_datetime_utc), annualSalaries: [],
    }, job.job_description, undefined, direct?.apply_link).map((posting) => ({ ...posting, platform: publisher ?? posting.platform ?? (option.publisher?.trim() || "JSearch") }));
  });
  return { jobs, partial: false };
}
