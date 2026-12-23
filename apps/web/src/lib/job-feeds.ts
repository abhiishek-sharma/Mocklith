import { z } from "zod";
import { countryCode, countryName, remoteMarket } from "@/lib/job-eligibility";
import { type JobPosting, type JobSearchResult } from "@/lib/job-search";
import { annualSalary, dateValue, decodeCharacters, normalizePosting, secureListingLink } from "./job-posting";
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

const greenhouseBoards = {
  stripe: "Stripe", cloudflare: "Cloudflare", razorpaysoftwareprivatelimited: "Razorpay",
  airbnb: "Airbnb", monzo: "Monzo", deliveroo: "Deliveroo", wikimedia: "Wikimedia Foundation",
  khanacademy: "Khan Academy", coursera: "Coursera", gitlab: "GitLab", groww: "Groww",
  pinterest: "Pinterest", databricks: "Databricks",
  anthropic: "Anthropic", scaleai: "Scale AI", slice: "slice", elastic: "Elastic",
};
const greenhouseFeed = z.object({ jobs: z.array(z.unknown()) });
const greenhouseOrigins = ["https://job-boards.greenhouse.io", "https://boards.greenhouse.io"];
const greenhouseJob = z.object({
  id: z.number(),
  title: z.string(),
  location: z.object({ name: z.string().nullish() }).nullish(),
  absolute_url: z.string().url(),
  content: z.string().nullish(),
  first_published: z.string().nullish(),
  application_deadline: z.string().nullish(),
});
const ashbyBoards = {
  linear: "Linear", openai: "OpenAI", ramp: "Ramp",
  sarvam: "Sarvam AI", cohere: "Cohere", langchain: "LangChain", baseten: "Baseten",
  mercor: "Mercor", perplexity: "Perplexity", elevenlabs: "ElevenLabs", firecrawl: "Firecrawl",
  pinecone: "Pinecone", openrouter: "OpenRouter", sierra: "Sierra", anyscale: "Anyscale", cerebras: "Cerebras",
};
const leverBoards = { palantir: "Palantir" };
const workableBoards = { cloudfactory: "CloudFactory", exus: "EXUS", lucidya: "Lucidya" };
// For these multi-market boards, query the published India list as well as the global list.
const smartRecruitersBoards = {
  Freshworks: "Freshworks", Version1: "Version 1", Eurofins: "Eurofins",
};
const smartRecruitersIndiaBoards = { BoschGroup: "Bosch", WesternDigital: "Western Digital" };
const ashbyOrigin = ["https://jobs.ashbyhq.com"];
const leverOrigin = ["https://jobs.lever.co"];
const workableOrigin = ["https://apply.workable.com"];
const smartRecruitersOrigin = ["https://jobs.smartrecruiters.com"];
const workableJob = z.object({
  title: z.string(), url: z.string().url(), application_url: z.string().nullish(),
  description: z.string().nullish(), requirements: z.string().nullish(),
  workplace_type: z.string().nullish(), workplace: z.string().nullish(),
  telecommuting: z.boolean().nullish(), published_on: z.string().nullish(), published_at: z.string().nullish(),
  locations: z.array(z.object({
    city: z.string().nullish(), country: z.string().nullish(), hidden: z.boolean().nullish(),
  })).nullish(),
});
const smartRecruitersFeed = z.object({ content: z.array(z.unknown()), totalFound: z.number().int().nonnegative() });
const smartRecruitersJob = z.object({
  id: z.string().regex(/^\d+$/), name: z.string(), releasedDate: z.string().nullish(),
  visibility: z.string().nullish(),
  location: z.object({
    city: z.string().nullish(), country: z.string().nullish(), fullLocation: z.string().nullish(),
    remote: z.boolean().nullish(), hybrid: z.boolean().nullish(),
  }).nullish(),
});
const ashbyLocation = z.object({
  location: z.string().nullish(),
  address: z.object({ postalAddress: z.object({ addressCountry: z.string().nullish() }).nullish() }).nullish(),
});
const ashbyJob = ashbyLocation.extend({
  title: z.string(),
  secondaryLocations: z.array(ashbyLocation).nullish(),
  workplaceType: z.string().nullish(),
  isListed: z.boolean(),
  descriptionPlain: z.string().nullish(),
  descriptionHtml: z.string().nullish(),
  publishedAt: z.string().nullish(),
  jobUrl: z.string().url(),
  applyUrl: z.string().nullish(),
  compensation: z.object({ summaryComponents: z.array(z.object({
    compensationType: z.string(),
    interval: z.string().nullish(),
    currencyCode: z.string().nullish(),
    minValue: z.number().nullish(),
    maxValue: z.number().nullish(),
  })).nullish() }).nullish(),
});
const leverJob = z.object({
  text: z.string(),
  categories: z.object({
    location: z.string().nullish(),
    allLocations: z.array(z.string()).nullish(),
  }).nullish(),
  workplaceType: z.string().nullish(),
  country: z.string().nullish(),
  descriptionPlain: z.string().nullish(),
  lists: z.array(z.object({ text: z.string(), content: z.string() })).nullish(),
  additionalPlain: z.string().nullish(),
  createdAt: z.number().nullish(),
  hostedUrl: z.string().url(),
  applyUrl: z.string().nullish(),
  salaryRange: z.object({
    interval: z.string().nullish(),
    currency: z.string().nullish(),
    min: z.number().nullish(),
    max: z.number().nullish(),
  }).nullish(),
});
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

const employerPages = new Map<string, { etag: string; body: unknown }>();
const employerRetryAt = new Map<string, number>();

async function fetchEmployerPage(url: URL, signal: AbortSignal): Promise<unknown> {
  const key = url.href;
  if ((employerRetryAt.get(url.origin) ?? 0) > Date.now()) throw new Error("Employer feed is waiting to retry");
  const cached = employerPages.get(key);
  const response = await fetch(url, {
    signal, redirect: "error", cache: "no-store",
    headers: cached ? { "If-None-Match": cached.etag } : undefined,
  });
  if (response.status === 304 && cached) return cached.body;
  if (response.status === 429) {
    const retry = response.headers.get("retry-after");
    const retryAt = retry && /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry ?? "");
    const delayUntil = Math.max(retryAt || 0, Date.now() + 60_000);
    employerRetryAt.set(url.origin, Math.max(delayUntil, employerRetryAt.get(url.origin) ?? 0));
  }
  if (!response.ok) throw new Error(`Employer job feed returned ${response.status}`);
  const body: unknown = await response.json();
  const etag = response.headers.get("etag");
  if (etag) employerPages.set(key, { etag, body });
  else employerPages.delete(key);
  return body;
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

async function getGreenhouse(board: string, employer: string): Promise<JobPosting[]> {
  const url = new URL(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs?content=true`);
  const data = greenhouseFeed.parse(await fetchEmployerPage(url, AbortSignal.timeout(9_000)));
  return data.jobs.flatMap((raw) => {
    const parsed = greenhouseJob.safeParse(raw);
    if (!parsed.success) return [];
    const job = parsed.data;
    // Some employers, such as Stripe, show their Greenhouse jobs on their own site and link there.
    const ownSite = greenhouseOrigins.includes(new URL(job.absolute_url).origin) ? undefined : secureListingLink(job.absolute_url);
    const listing = ownSite ? `${greenhouseOrigins[0]}/${board}/jobs/${job.id}` : job.absolute_url;
    return normalizePosting("Employer career sites", greenhouseOrigins, listing, {
      title: job.title, board: employer, locations: job.location?.name ? [job.location.name] : [],
      workplaceType: "", annualSalaries: [], publishedAt: dateValue(job.first_published),
      expiresAt: dateValue(job.application_deadline),
    }, decodeCharacters(job.content ?? ""))
      .map((posting) => ({ ...posting, jobUrl: ownSite ?? posting.jobUrl, applyUrl: ownSite ?? posting.applyUrl }));
  });
}

async function getAshby(board: string, employer: string): Promise<JobPosting[]> {
  const url = new URL(`https://api.ashbyhq.com/posting-api/job-board/${board}?includeCompensation=true`);
  const data = greenhouseFeed.parse(await fetchEmployerPage(url, AbortSignal.timeout(9_000)));
  return data.jobs.flatMap((raw) => {
    const parsed = ashbyJob.safeParse(raw);
    if (!parsed.success || !parsed.data.isListed) return [];
    const job = parsed.data;
    const places = [job, ...(job.secondaryLocations ?? [])];
    const locations = places.flatMap(({ location, address }) => {
      const country = address?.postalAddress?.addressCountry;
      const listedCountry = location?.split(",").at(-1)?.trim();
      const code = countryCode(country ?? "");
      const repeatedCountry = country && listedCountry && (
        country.toLowerCase() === listedCountry.toLowerCase() ||
        (code && code === countryCode(listedCountry))
      );
      const label = [location, repeatedCountry ? undefined : country].filter(Boolean).join(", ");
      return label ? [label] : [];
    });
    const remoteCountries = job.workplaceType === "Remote" ? places.flatMap(({ location, address }) =>
      location && address?.postalAddress?.addressCountry ? [address.postalAddress.addressCountry] : [],
    ) : [];
    return normalizePosting("Employer career sites", ashbyOrigin, job.jobUrl, {
      title: job.title,
      board: employer,
      locations: [...new Set(locations)],
      workplaceType: job.workplaceType ?? "",
      annualSalaries: (job.compensation?.summaryComponents ?? []).flatMap((part) =>
        part.compensationType === "Salary" ? annualSalary(part.interval, part.currencyCode, part.minValue, part.maxValue) : []),
      publishedAt: dateValue(job.publishedAt),
    }, job.descriptionPlain || job.descriptionHtml, remoteCountries.length ? remoteCountries : undefined, job.applyUrl)
      .map((posting) => ({ ...posting, marketLocations: posting.locations }));
  });
}

async function getLever(board: string, employer: string, skip: number, signal: AbortSignal): Promise<FeedPage> {
  const url = new URL(`https://api.lever.co/v0/postings/${board}?mode=json&limit=100&skip=${skip}`);
  const data = z.array(z.unknown()).parse(await fetchEmployerPage(url, signal));
  return {
    jobs: data.flatMap((raw) => {
      const parsed = leverJob.safeParse(raw);
      if (!parsed.success) return [];
      const job = parsed.data;
      const places = job.categories?.allLocations?.length ? job.categories.allLocations : [job.categories?.location ?? ""];
      const salary = job.salaryRange;
      const description = [job.descriptionPlain, ...(job.lists ?? []).map(({ text, content }) => `${text}\n${content}`), job.additionalPlain]
        .filter(Boolean).join("\n\n");
      return normalizePosting("Employer career sites", leverOrigin, job.hostedUrl, {
        title: job.text,
        board: employer,
        locations: [...new Set([...places, job.country ?? ""].filter(Boolean))],
        workplaceType: job.workplaceType ?? "",
        annualSalaries: salary ? annualSalary(salary.interval, salary.currency, salary.min, salary.max) : [],
        publishedAt: job.createdAt && job.createdAt > 0 ? job.createdAt : undefined,
      }, description, undefined, job.applyUrl);
    }),
    next: data.length === 100 ? String(skip + 100) : null,
  };
}

async function getWorkable(board: string, employer: string): Promise<JobPosting[]> {
  const url = new URL(`https://apply.workable.com/api/v1/widget/accounts/${board}?details=true`);
  const data = greenhouseFeed.parse(await fetchEmployerPage(url, AbortSignal.timeout(9_000)));
  return data.jobs.flatMap((raw) => {
    const parsed = workableJob.safeParse(raw);
    if (!parsed.success) return [];
    const job = parsed.data;
    const locations = (job.locations ?? []).filter(({ hidden }) => !hidden)
      .map(({ city, country }) => [city, country].filter(Boolean).join(", ")).filter(Boolean);
    return normalizePosting("Employer career sites", workableOrigin, job.url, {
      title: job.title, board: employer, locations: [...new Set(locations)],
      workplaceType: (job.workplace_type ?? job.workplace ?? (job.telecommuting ? "Remote" : "")).replaceAll("_", "-"),
      publishedAt: dateValue(job.published_on ?? job.published_at), annualSalaries: [],
    }, [job.description, job.requirements].filter(Boolean).join("\n\n"), undefined, job.application_url);
  });
}

async function getSmartRecruiters(board: string, employer: string, offset: number, signal: AbortSignal, indiaOnly: boolean): Promise<FeedPage> {
  const url = new URL(`https://api.smartrecruiters.com/v1/companies/${board}/postings?limit=100&offset=${offset}`);
  if (indiaOnly) url.searchParams.set("country", "in");
  const data = smartRecruitersFeed.parse(await fetchEmployerPage(url, signal));
  return {
    jobs: data.content.flatMap((raw) => {
      const parsed = smartRecruitersJob.safeParse(raw);
      if (!parsed.success || (parsed.data.visibility && parsed.data.visibility !== "PUBLIC")) return [];
      const { id, name, releasedDate, location } = parsed.data;
      const place = location?.fullLocation || [location?.city, countryName(location?.country ?? "")].filter(Boolean).join(", ");
      return normalizePosting("Employer career sites", smartRecruitersOrigin, `https://jobs.smartrecruiters.com/${board}/${id}`, {
        title: name, board: employer, locations: place ? [place] : [],
        workplaceType: location?.hybrid ? "Hybrid" : location?.remote ? "Remote" : "",
        annualSalaries: [], publishedAt: dateValue(releasedDate),
      });
    }),
    next: data.content.length && offset + data.content.length < data.totalFound ? String(offset + data.content.length) : null,
  };
}

type EmployerBoardResult = { jobs: JobPosting[]; partial: boolean };
const lastCompleteBoards = new Map<string, { jobs: JobPosting[]; checkedAt: number }>();

async function refreshEmployerBoard(key: string, load: () => Promise<EmployerBoardResult>): Promise<EmployerBoardResult> {
  const cached = lastCompleteBoards.get(key);
  const recent = cached && Date.now() - cached.checkedAt < 15 * 60_000 ? cached.jobs : undefined;
  try {
    const result = await load();
    if (!result.partial) {
      lastCompleteBoards.set(key, { jobs: result.jobs, checkedAt: Date.now() });
      return result;
    }
    if (!recent) return result;
    const jobs = new Map(recent.map((job) => [job.id, job]));
    for (const job of result.jobs) jobs.set(job.id, job);
    return { jobs: [...jobs.values()], partial: true };
  } catch (error) {
    if (!recent) throw error;
    return { jobs: recent, partial: true };
  }
}

async function loadEmployerJobs() {
  const responses = await Promise.allSettled([
    ...Object.entries(greenhouseBoards).map(([board, name]) => refreshEmployerBoard(`greenhouse:${board}`,
      async () => ({ jobs: await getGreenhouse(board, name), partial: false }))),
    ...Object.entries(ashbyBoards).map(([board, name]) => refreshEmployerBoard(`ashby:${board}`,
      async () => ({ jobs: await getAshby(board, name), partial: false }))),
    ...Object.entries(leverBoards).map(([board, name]) => refreshEmployerBoard(`lever:${board}`,
      () => collectPages((cursor, signal) => getLever(board, name, Number(cursor ?? 0), signal)))),
    ...Object.entries(workableBoards).map(([board, name]) => refreshEmployerBoard(`workable:${board}`,
      async () => ({ jobs: await getWorkable(board, name), partial: false }))),
    ...Object.entries(smartRecruitersBoards).flatMap(([board, name]) => [false, true].map((indiaOnly) =>
      refreshEmployerBoard(`smartrecruiters:${board}:${indiaOnly}`,
        () => collectPages((cursor, signal) => getSmartRecruiters(board, name, Number(cursor ?? 0), signal, indiaOnly))))),
    ...Object.entries(smartRecruitersIndiaBoards).map(([board, name]) =>
      refreshEmployerBoard(`smartrecruiters:${board}:in`,
        () => collectPages((cursor, signal) => getSmartRecruiters(board, name, Number(cursor ?? 0), signal, true)))),
  ]);
  const successful = responses.flatMap((response) => response.status === "fulfilled" ? [response.value] : []);
  if (!successful.length) throw new Error("Employer boards unavailable");
  return { jobs: successful.flatMap(({ jobs }) => jobs), partial: successful.length < responses.length || successful.some(({ partial }) => partial) };
}

let employerSnapshot: { request: ReturnType<typeof loadEmployerJobs>; startedAt: number; pending: boolean } | undefined;

function getEmployerJobs() {
  const now = Date.now();
  if (employerSnapshot && (employerSnapshot.pending || now - employerSnapshot.startedAt < 15_000)) {
    return employerSnapshot.request;
  }
  const snapshot = { request: loadEmployerJobs(), startedAt: now, pending: true };
  employerSnapshot = snapshot;
  const complete = () => { snapshot.pending = false; };
  void snapshot.request.then(complete, complete);
  return snapshot.request;
}

async function getWebJobs(key: string, keywords: string, location: string, workFromCountry: string): Promise<JobPosting[]> {
  const market = remoteMarket(location);
  const remote = !!market || /^remote$/i.test(location);
  const options = new URLSearchParams({
    engine: "google_jobs",
    q: [keywords || "jobs", remote ? `remote hiring from ${workFromCountry}` : ""].filter(Boolean).join(" "),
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

export async function discoverJobs(
  keywords: string, locations: string[] = [], workFromCountry = "India", resumeQueries: string[] = [],
  employerOnly = false, includeWeb = true, linkedIn = false,
): Promise<JobSearchResult> {
  const feeds = [
    { source: "Employer career sites", request: getEmployerJobs() },
  ];
  if (!employerOnly) {
    const serpKey = process.env.SERPAPI_API_KEY?.trim();
    const roleQuery = resumeQueries.join(" OR ");
    const webKeywords = keywords || roleQuery;
    const searchKey = JSON.stringify([webKeywords, locations, workFromCountry]);
    const market = locations.find((location) => !/\bremote\b/i.test(location)) ||
      locations.map(remoteMarket).find(Boolean) || workFromCountry;
    const country = (countryCode(market) ?? countryCode(workFromCountry) ?? "IN").toLowerCase();
    const joobleKey = process.env.JOOBLE_INDIA_API_KEY?.trim();
    const jsearchKey = process.env.JSEARCH_API_KEY?.trim();
    feeds.push(
      { source: "Arbeitnow", request: refreshJobPortal("Arbeitnow", "", () => collectPages(getArbeitnow)) },
      { source: "Jobicy", request: refreshJobPortal("Jobicy", "", () => collectPages(getJobicy, 1100)) },
      { source: "Himalayas", request: refreshJobPortal("Himalayas", keywords, () => collectPages((cursor, signal) => getHimalayas(keywords, cursor, signal))) },
      { source: "Remote OK", request: refreshJobPortal("Remote OK", "", loadRemoteOK) },
      { source: "We Work Remotely", request: refreshJobPortal("We Work Remotely", "", loadWeWorkRemotely) },
      { source: "Working Nomads", request: refreshJobPortal("Working Nomads", "", loadWorkingNomads) },
      { source: "Remotive", request: refreshJobPortal("Remotive", "", loadRemotive) },
    );
    if (includeWeb && serpKey) {
      feeds.push({ source: "Google Jobs", request: refreshJobPortal("Google Jobs", searchKey, () =>
        getWebSearch(serpKey, webKeywords, locations.slice(0, 3), workFromCountry)) });
    }
    if (linkedIn && serpKey) {
      const linkedinKeywords = keywords || resumeQueries.map((term) => `"${term}"`).join(" OR ");
      feeds.push({ source: "LinkedIn", request: refreshJobPortal("LinkedIn", searchKey, () =>
        getLinkedInSearch(serpKey, linkedinKeywords, locations, workFromCountry)) });
    }
    if (country === "in" && joobleKey) {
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
    if (jsearchKey) {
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
  const responses = await Promise.allSettled(feeds.map(({ request }) => request));
  const jobs = new Map<string, JobPosting>();
  const sources: string[] = [];
  const unavailable: string[] = [];
  for (const [index, response] of responses.entries()) {
    const { source } = feeds[index];
    if (response.status === "rejected") {
      unavailable.push(source);
      continue;
    }
    sources.push(source);
    if (response.value.partial) unavailable.push(source);
    for (const job of response.value.jobs) {
      if (!jobs.has(job.id)) jobs.set(job.id, job);
    }
  }
  return { jobs: [...jobs.values()], sources, unavailable };
}
