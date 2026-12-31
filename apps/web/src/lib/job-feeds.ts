import { z } from "zod";
import { countryCode, remoteMarket } from "@/lib/job-eligibility";
import { getEmployerJobs } from "@/lib/employer-jobs";
import { employerSource, type JobPosting, type JobSearchResult } from "@/lib/job-search";
import { annualSalary, dateValue, normalizePosting, secureListingLink } from "./job-posting";
import { loadHiringThread } from "./hn-hiring";
import { loadHackerNewsJobs } from "./startup-job-feeds";
import { indiaJobPortals } from "./job-source-catalog";
import {
  loadJSearch, loadJoobleIndia, loadRemotive, loadRemoteOK, loadWeWorkRemotely, loadWorkingNomads, loadYouth4work, refreshJobPortal,
} from "./job-portal-feeds";

const arbeitsListing = z.object({
  title: z.string(),
  company_name: z.string(),
  location: z.string().nullish(),
  description: z.string().nullish(),
  remote: z.boolean(),
  url: z.string().url(),
  created_at: z.number().nullish(),
});
const jobicyListing = z.object({
  jobTitle: z.string(),
  companyName: z.string(),
  jobGeo: z.string().nullish(),
  jobDescription: z.string().nullish(),
  url: z.string().url(),
  pubDate: z.string().nullish(),
  expiryDate: z.string().nullish(),
  salaryMin: z.number().nullish(),
  salaryMax: z.number().nullish(),
  salaryCurrency: z.string().nullish(),
  salaryPeriod: z.string().nullish(),
});
const himalayasListing = z.object({
  title: z.string(),
  companyName: z.string(),
  locationRestrictions: z.array(z.string()).nullish(),
  timezoneRestrictions: z.array(z.number()).nullish(),
  description: z.string().nullish(),
  applicationLink: z.string().url(),
  pubDate: z.number().nullish(),
  expiryDate: z.number().nullish(),
  minSalary: z.number().nullish(),
  maxSalary: z.number().nullish(),
  currency: z.string().nullish(),
  salaryPeriod: z.string().nullish(),
});
const cursorFeed = z.object({ jobs: z.array(z.unknown()), nextCursor: z.string().nullish() });
const arbeitsFeed = z.object({ data: z.array(z.unknown()), links: z.object({ next: z.string().nullish() }) });
const searchFeed = cursorFeed.extend({ totalCount: z.number(), limit: z.number().positive() });

const googleJobsFeed = z.object({
  jobs_results: z.array(z.unknown()).optional(),
  search_metadata: z.object({ status: z.string() }).optional(),
  error: z.string().optional(),
});
const googleJob = z.object({
  title: z.string(),
  company_name: z.string(),
  location: z.string().nullish(),
  description: z.string().nullish(),
  share_link: z.string().nullish(),
  apply_options: z.array(z.object({ link: z.string() })).nullish(),
  detected_extensions: z.object({ work_from_home: z.boolean().optional() }).nullish(),
});
const linkedInJob = z.object({
  job_id: z.string().regex(/^\d+$/),
  title: z.string(), company_name: z.string(), link: z.string().url(),
  location: z.string().nullish(), posted_date: z.string().nullish(),
});

async function fetchPage(url: URL, signal: AbortSignal) {
  const response = await fetch(url, { signal, redirect: "error", next: { revalidate: 3600 } });
  if (!response.ok) throw new Error(`Job feed returned ${response.status}`);
  return response.json();
}

type FeedPage = { jobs: JobPosting[]; next?: string | null };

async function collectPages(load: (cursor: string | undefined, signal: AbortSignal) => Promise<FeedPage>, delay = 0) {
  const jobs: JobPosting[] = [];
  const signal = AbortSignal.timeout(12_000);
  let cursor: string | undefined;
  for (let page = 0; page < 3; page++) {
    try {
      if (page && delay) await new Promise((resolve) => setTimeout(resolve, delay));
      const result = await load(cursor, signal);
      jobs.push(...result.jobs);
      if (!result.next || result.next === cursor) break;
      cursor = result.next;
    } catch (error) {
      if (page === 0) throw error;
      return { jobs, partial: true };
    }
  }
  return { jobs, partial: false };
}

async function getArbeitnow(cursor: string | undefined, signal: AbortSignal): Promise<FeedPage> {
  const page = Number(cursor ?? "1");
  const url = new URL("https://www.arbeitnow.com/api/job-board-api");
  url.searchParams.set("page", String(page));
  const response = await fetch(url, { signal, redirect: "error", cache: "no-store" });
  if (!response.ok) throw new Error(`Arbeitnow feed returned ${response.status}`);
  const data = arbeitsFeed.parse(await response.json());
  return {
    next: data.links.next ? String(page + 1) : null,
    jobs: data.data.flatMap((raw) => {
      const parsed = arbeitsListing.safeParse(raw);
      if (!parsed.success) return [];
      const job = parsed.data;
      return normalizePosting("Arbeitnow", ["https://www.arbeitnow.com", "https://arbeitnow.com"], job.url, {
        title: job.title, board: job.company_name, locations: job.location ? [job.location] : [],
        workplaceType: job.remote ? "Remote" : "", annualSalaries: [], publishedAt: dateValue(job.created_at),
      }, job.description);
    }),
  };
}

async function getJobicy(cursor: string | undefined, signal: AbortSignal): Promise<FeedPage> {
  const url = new URL("https://jobicy.com/api/jobs?count=100");
  if (cursor) url.searchParams.set("cursor", cursor);
  const data = cursorFeed.parse(await fetchPage(url, signal));
  return {
    next: data.nextCursor,
    jobs: data.jobs.flatMap((raw) => {
      const parsed = jobicyListing.safeParse(raw);
      if (!parsed.success) return [];
      const job = parsed.data;
      return normalizePosting("Jobicy", ["https://jobicy.com"], job.url, {
        title: job.jobTitle, board: job.companyName,
        locations: job.jobGeo?.split(/\s*[,;]\s*/).filter(Boolean) ?? [],
        workplaceType: "Remote",
        annualSalaries: annualSalary(job.salaryPeriod, job.salaryCurrency, job.salaryMin, job.salaryMax),
        publishedAt: dateValue(job.pubDate), expiresAt: dateValue(job.expiryDate),
      }, job.jobDescription, job.jobGeo?.split(/\s*[,;/]\s*/).filter(Boolean) ?? []);
    }),
  };
}

async function getHimalayas(keywords: string, cursor: string | undefined, signal: AbortSignal): Promise<FeedPage> {
  const url = new URL(keywords ? "https://himalayas.app/jobs/api/search" : "https://himalayas.app/jobs/api?limit=20");
  const page = Number(cursor ?? "1");
  if (keywords) {
    url.searchParams.set("q", keywords);
    url.searchParams.set("page", String(page));
  } else if (cursor) url.searchParams.set("cursor", cursor);
  const rawPage = await fetchPage(url, signal);
  const data = cursorFeed.parse(rawPage);
  const search = keywords ? searchFeed.parse(rawPage) : undefined;
  return {
    next: search ? (page * search.limit < search.totalCount ? String(page + 1) : null) : data.nextCursor,
    jobs: data.jobs.flatMap((raw) => {
      const parsed = himalayasListing.safeParse(raw);
      if (!parsed.success) return [];
      const job = parsed.data;
      return normalizePosting("Himalayas", ["https://himalayas.app"], job.applicationLink, {
        title: job.title, board: job.companyName,
        locations: job.locationRestrictions?.length ? job.locationRestrictions : ["No country restriction listed"],
        workplaceType: "Remote",
        annualSalaries: annualSalary(job.salaryPeriod, job.currency, job.minSalary, job.maxSalary),
        publishedAt: dateValue(job.pubDate), expiresAt: dateValue(job.expiryDate),
      }, job.description, job.locationRestrictions ?? []);
    }),
  };
}

async function getWebJobs(key: string, keywords: string, location: string, workFromCountry: string): Promise<JobPosting[]> {
  const market = remoteMarket(location);
  const remote = !!market || /^remote$/i.test(location);
  const options = new URLSearchParams({
    engine: "google_jobs",
    q: [keywords || "jobs", remote && workFromCountry ? `remote hiring from ${workFromCountry}` : ""].filter(Boolean).join(" "),
    api_key: key,
  });
  if (market) {
    const code = countryCode(market)?.toLowerCase();
    if (code) options.set("gl", code === "gb" ? "uk" : code);
  } else if (location && !remote) {
    options.set("location", location);
  }
  const url = new URL(`https://serpapi.com/search?${options}`);
  const response = await fetch(url, { signal: AbortSignal.timeout(12_000), redirect: "error", cache: "no-store" });
  if (!response.ok) throw new Error("Web job search unavailable");
  const data = googleJobsFeed.parse(await response.json());
  if (data.error && data.search_metadata?.status !== "Success") throw new Error("Web job search unavailable");
  return (data.jobs_results ?? []).flatMap((raw) => {
    const parsed = googleJob.safeParse(raw);
    if (!parsed.success) return [];
    const job = parsed.data;
    const link = (job.apply_options ?? []).map(({ link }) => secureListingLink(link)).find(Boolean) ?? secureListingLink(job.share_link);
    if (!link) return [];
    return normalizePosting("Google Jobs", null, link, {
      title: job.title, board: job.company_name, locations: job.location ? [job.location] : [],
      workplaceType: job.detected_extensions?.work_from_home ? "Remote" : "", annualSalaries: [],
    }, job.description);
  });
}

async function getWebSearch(key: string, keywords: string, locations: string[], workFromCountry: string) {
  const targets = locations.length ? locations : [workFromCountry];
  const responses = await Promise.allSettled(targets.map((location) => getWebJobs(key, keywords, location, workFromCountry)));
  const successful = responses.flatMap((response) => response.status === "fulfilled" ? [response.value] : []);
  if (!successful.length) throw new Error("Web job search unavailable");
  return { jobs: successful.flat(), partial: successful.length < responses.length };
}

async function loadLinkedInJobs(params: URLSearchParams, key: string): Promise<JobPosting[]> {
  const query = new URLSearchParams(params);
  query.set("api_key", key);
  const response = await fetch(new URL(`https://serpapi.com/search.json?${query}`), {
    signal: AbortSignal.timeout(12_000), redirect: "error", cache: "no-store",
  });
  if (!response.ok) throw new Error("LinkedIn search unavailable through SerpApi");
  const data = googleJobsFeed.parse(await response.json());
  if (data.error || data.search_metadata?.status !== "Success") throw new Error("LinkedIn search unavailable through SerpApi");
  return (data.jobs_results ?? []).flatMap((raw) => {
    const parsed = linkedInJob.safeParse(raw);
    if (!parsed.success) return [];
    const job = parsed.data;
    const link = new URL(job.link);
    if (!/^(?:[a-z0-9]+\.)?linkedin\.com$/i.test(link.hostname) ||
      !link.pathname.startsWith("/jobs/view/") || link.protocol !== "https:" || link.username || link.password) return [];
    return normalizePosting("LinkedIn", ["https://www.linkedin.com"], `https://www.linkedin.com/jobs/view/${job.job_id}`, {
      title: job.title,
      board: job.company_name,
      locations: job.location ? [job.location] : [],
      workplaceType: "",
      annualSalaries: [],
      publishedAt: dateValue(job.posted_date),
    });
  });
}

async function getLinkedInSearch(key: string, keywords: string, locations: string[], workFromCountry: string) {
  const targets = [...new Set((locations.length ? locations : [workFromCountry]).map((location) =>
    remoteMarket(location) || (/^remote$/i.test(location) ? workFromCountry : location),
  ))].slice(0, 3);
  const responses = await Promise.allSettled(targets.map((location) => {
    const params = new URLSearchParams({ engine: "linkedin_jobs", location, date_posted: "past_week", hl: "en" });
    if (keywords) params.set("q", keywords);
    return loadLinkedInJobs(params, key);
  }));
  const successful = responses.flatMap((response) => response.status === "fulfilled" ? [response.value] : []);
  if (!successful.length) throw new Error("LinkedIn search unavailable through SerpApi");
  return { jobs: successful.flat(), partial: successful.length < targets.length };
}

// The full monthly thread can be slow. Keep its cached request running for
// subsequent searches without making the first results wait on the whole post.
async function hiringThreadResults() {
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      refreshJobPortal("HN Who is hiring", "", loadHiringThread),
      new Promise<{ jobs: JobPosting[]; partial: boolean }>(resolve => {
        timeout = setTimeout(() => resolve({ jobs: [], partial: true }), 2500);
      }),
    ]);
  } finally {
    clearTimeout(timeout);
  }
}

function publicBoards(keywords: string) {
  return [
    { source: "HN Who is hiring", request: hiringThreadResults() },
    { source: "Hacker News", request: refreshJobPortal("Hacker News", "", loadHackerNewsJobs) },
    { source: "Arbeitnow", request: refreshJobPortal("Arbeitnow", "", () => collectPages(getArbeitnow)) },
    { source: "Jobicy", request: refreshJobPortal("Jobicy", "", () => collectPages(getJobicy, 1100)) },
    { source: "Himalayas", request: refreshJobPortal("Himalayas", keywords, () => collectPages((cursor, signal) => getHimalayas(keywords, cursor, signal))) },
    { source: "Remote OK", request: refreshJobPortal("Remote OK", "", loadRemoteOK) },
    { source: "We Work Remotely", request: refreshJobPortal("We Work Remotely", "", loadWeWorkRemotely) },
    { source: "Working Nomads", request: refreshJobPortal("Working Nomads", "", loadWorkingNomads) },
    { source: "Remotive", request: refreshJobPortal("Remotive", "", loadRemotive) },
  ];
}

export async function searchPublicBoards(keywords: string, country: string) {
  const feeds = publicBoards(keywords);
  if (countryCode(country) === "IN") {
    feeds.push({ source: "Youth4work", request: refreshJobPortal("Youth4work", JSON.stringify([keywords, undefined]), () => loadYouth4work(keywords)) });
  }
  const { jobs, sources, unavailable } = await collectFeeds(feeds);
  return { jobs: openJobs(jobs), sources, unavailable };
}

export async function discoverJobs(
  keywords: string, locations: string[] = [], workFromCountry = "", resumeQueries: string[] = [],
  employerOnly = false, includeWeb = true, linkedIn = false, waitForEmployers = Infinity, postedAfter?: number,
): Promise<JobSearchResult> {
  const employerRequest = getEmployerJobs(waitForEmployers, postedAfter);
  const feeds = [
    { source: employerSource, request: employerRequest.then(({ jobs, read, loading }) => {
      if (!read && !loading) throw new Error("No career page answered");
      return { jobs, partial: false };
    }) },
  ];
  if (!employerOnly) {
    const serpKey = process.env.SERPAPI_API_KEY?.trim();
    const roleQuery = resumeQueries.join(" OR ");
    const webKeywords = keywords || roleQuery;
    const searchKey = JSON.stringify([webKeywords, locations, workFromCountry]);
    const market = locations.find((location) => !/\bremote\b/i.test(location)) ||
      locations.map(remoteMarket).find(Boolean) || workFromCountry;
    const country = (countryCode(market) ?? countryCode(workFromCountry) ?? "").toLowerCase();
    const joobleKey = process.env.JOOBLE_INDIA_API_KEY?.trim();
    const jsearchKey = process.env.JSEARCH_API_KEY?.trim();
    feeds.push(...publicBoards(keywords));
    if (includeWeb && serpKey && market) {
      feeds.push({ source: "Google Jobs", request: refreshJobPortal("Google Jobs", searchKey, () =>
        getWebSearch(serpKey, webKeywords, locations.slice(0, 3), workFromCountry)) });
    }
    if (linkedIn && serpKey && market) {
      const linkedinKeywords = keywords || resumeQueries.map((term) => `"${term}"`).join(" OR ");
      feeds.push({ source: "LinkedIn", request: refreshJobPortal("LinkedIn", searchKey, () =>
        getLinkedInSearch(serpKey, linkedinKeywords, locations, workFromCountry)) });
    }
    if (includeWeb && country === "in" && joobleKey) {
      const query = keywords || resumeQueries.join(", ");
      feeds.push({ source: "Jooble India", request: refreshJobPortal("Jooble India", JSON.stringify([query, market]), () =>
        loadJoobleIndia(joobleKey, query, market)) });
    }
    if (country === "in") {
      const query = keywords || resumeQueries[0] || "";
      const city = countryCode(market) ? undefined : market;
      feeds.push({ source: "Youth4work", request: refreshJobPortal("Youth4work", JSON.stringify([query, city]), () =>
        loadYouth4work(query, city)) });
    }
    if (includeWeb && jsearchKey && country) {
      const publishers = country === "in" ? indiaJobPortals.filter((portal) => portal !== "LinkedIn" || !linkedIn || !serpKey) : [];
      feeds.push({ source: "JSearch", request: refreshJobPortal("JSearch", JSON.stringify([webKeywords, market, country, publishers]), async () => {
        const outcomes = await Promise.allSettled([undefined, ...publishers].map((publisher) =>
          loadJSearch(jsearchKey, webKeywords, market, country, publisher),
        ));
        const completed = outcomes.flatMap((outcome) => outcome.status === "fulfilled" ? [outcome.value] : []);
        if (!completed.length) throw new Error("JSearch is unavailable");
        return { jobs: completed.flatMap(({ jobs }) => jobs), partial: completed.length < outcomes.length };
      }) });
    }
  }
  const { jobs: found, sources, unavailable } = await collectFeeds(feeds);
  const employers = await employerRequest.catch(() => undefined);
  return {
    jobs: openJobs(found), sources, unavailable,
    employers: employers && { read: employers.read, total: employers.total, loading: employers.loading },
  };
}

async function collectFeeds(feeds: { source: string; request: Promise<{ jobs: JobPosting[]; partial: boolean }> }[]) {
  const responses = await Promise.allSettled(feeds.map(({ request }) => request));
  const sources: string[] = [];
  const unavailable: string[] = [];
  const found: JobPosting[] = [];
  for (const [index, response] of responses.entries()) {
    const { source } = feeds[index];
    if (response.status === "rejected") {
      unavailable.push(source);
      continue;
    }
    sources.push(source);
    if (response.value.partial) unavailable.push(source);
    found.push(...response.value.jobs);
  }
  return { jobs: found, sources, unavailable };
}

const listingKey = ({ board, title }: JobPosting) => `${board}\n${title}`.toLowerCase().replace(/[^\p{L}\p{N}\n]+/gu, " ");
function canonicalJobLink(link: string) {
  const url = new URL(link);
  url.hash = "";
  for (const key of [...url.searchParams.keys()]) {
    if (key.startsWith("utm_") || ["source", "gh_src", "ref"].includes(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return url.toString().replace(/\/$/, "");
}

const longestListing = 45 * 86_400_000;

/** Leave out repeats, and listings on job boards that are too old to still be open. */
function openJobs(found: JobPosting[]): JobPosting[] {
  const jobs = new Map<string, JobPosting>();
  const employers = found.filter((job) => job.source === employerSource);
  const onCareerPages = new Set(employers.map(listingKey));
  const employerLinks = new Set(employers.flatMap(({ jobUrl, applyUrl }) => [canonicalJobLink(jobUrl), canonicalJobLink(applyUrl)]));
  const oldest = Date.now() - longestListing;
  for (const job of found) {
    if (jobs.has(job.id)) continue;
    if (job.source !== employerSource) {
      if (onCareerPages.has(listingKey(job)) || employerLinks.has(canonicalJobLink(job.applyUrl))) continue;
      if (!job.expiresAt && job.publishedAt && job.publishedAt < oldest) continue;
    }
    jobs.set(job.id, job);
  }
  return [...jobs.values()];
}
