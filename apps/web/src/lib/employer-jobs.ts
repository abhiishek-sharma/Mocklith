import { normalizeRecruiteeOffer, readRecruiteeXml, type RecruiteeOffer } from "./startup-job-feeds";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { z } from "zod";
import { boardKey, loadEmployerRegistry, type JobBoard } from "@/lib/job-boards";
import { EmployerIndex, employerTick, type BoardClaim } from "./employer-index";
import { countryCode, countryName } from "@/lib/job-eligibility";
import { employerSource, type JobPosting } from "@/lib/job-search";
import { annualSalary, dateValue, decodeCharacters, normalizePosting, secureListingLink } from "./job-posting";

const jobsFeed = z.object({ jobs: z.array(z.unknown()) });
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
const ashbyOrigin = ["https://jobs.ashbyhq.com"];
const leverOrigin = ["https://jobs.lever.co", "https://jobs.eu.lever.co"];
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
  jobAd: z.object({ sections: z.record(z.string(), z.unknown()) }).nullish().catch(undefined),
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
  description: z.string().nullish(),
  additional: z.string().nullish(),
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

// A vendor can supply an employer-owned application URL. Ignore generic careers pages.
function employerApplication(url: URL): boolean {
  if (["gh_jid", "jobId", "job_id", "postingId"].some((field) => Boolean(url.searchParams.get(field)))) return true;
  const path = url.pathname.split("/").filter(Boolean);
  return path.length >= 2 && !/^(?:careers?|jobs?|openings|search|positions|login)$/i.test(path.at(-1) ?? "");
}

function hostedApplication(value: string, applyUrl: string | null | undefined, origins: string[], slug: string, suffix: string) {
  const listingLink = secureListingLink(value);
  if (!listingLink) return;
  const listing = new URL(listingLink);
  const segments = listing.pathname.split("/").filter(Boolean);
  if (!origins.includes(listing.origin) || segments.length !== 2 || segments[0].toLowerCase() !== slug.toLowerCase()) return;
  const application = new URL(listing);
  application.pathname = `/${segments.join("/")}/${suffix}`;
  application.hash = "";
  const reported = secureListingLink(applyUrl);
  if (reported) {
    const target = new URL(reported);
    const knownPlatform = [...greenhouseOrigins, ...ashbyOrigin, ...leverOrigin].includes(target.origin);
    if (origins.includes(target.origin) && target.pathname.replace(/\/$/, "") === application.pathname) return reported;
    if (!knownPlatform && employerApplication(target)) return reported;
  }
  return application.href;
}

function readGreenhouse(raw: unknown, { slug, employer }: JobBoard): JobPosting[] {
  const parsed = greenhouseJob.safeParse(raw);
  if (!parsed.success) return [];
  const job = parsed.data;
  const url = secureListingLink(job.absolute_url);
  const published = url ? new URL(url) : undefined;
  const path = `/${slug}/jobs/${job.id}`;
  const hosted = published && greenhouseOrigins.includes(published.origin) && published.pathname.replace(/\/$/, "").toLowerCase() === path.toLowerCase()
    ? published : new URL(path, greenhouseOrigins[0]);
  const ownSite = published && ![...greenhouseOrigins, ...ashbyOrigin, ...leverOrigin].includes(published.origin) &&
    employerApplication(published) ? published.href : undefined;
  const application = new URL(hosted);
  application.hash = "application-form";
  return normalizePosting(employerSource, greenhouseOrigins, hosted.href, {
    title: job.title, board: employer, locations: job.location?.name ? [job.location.name] : [],
    workplaceType: "", annualSalaries: [], publishedAt: dateValue(job.first_published),
    expiresAt: dateValue(job.application_deadline),
  }, decodeCharacters(job.content ?? ""))
    .map((posting) => ({ ...posting, jobUrl: ownSite ?? posting.jobUrl, applyUrl: ownSite ?? application.href }));
}

function readAshby(raw: unknown, { employer, slug }: JobBoard): JobPosting[] {
  const parsed = ashbyJob.safeParse(raw);
  if (!parsed.success || !parsed.data.isListed) return [];
  const job = parsed.data;
  const applyUrl = hostedApplication(job.jobUrl, job.applyUrl, ashbyOrigin, slug, "application");
  if (!applyUrl) return [];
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
  return normalizePosting(employerSource, ashbyOrigin, job.jobUrl, {
    title: job.title,
    board: employer,
    locations: [...new Set(locations)],
    workplaceType: job.workplaceType ?? "",
    annualSalaries: (job.compensation?.summaryComponents ?? []).flatMap((part) =>
      part.compensationType === "Salary" ? annualSalary(part.interval, part.currencyCode, part.minValue, part.maxValue) : []),
    publishedAt: dateValue(job.publishedAt),
  }, job.descriptionPlain?.trim() || job.descriptionHtml, remoteCountries.length ? remoteCountries : undefined)
    .map((posting) => ({ ...posting, applyUrl, marketLocations: posting.locations }));
}

function readLever(raw: unknown, { employer, slug }: JobBoard): JobPosting[] {
  const parsed = leverJob.safeParse(raw);
  if (!parsed.success) return [];
  const job = parsed.data;
  const applyUrl = hostedApplication(job.hostedUrl, job.applyUrl, leverOrigin, slug, "apply");
  if (!applyUrl) return [];
  const places = job.categories?.allLocations?.length ? job.categories.allLocations : [job.categories?.location ?? ""];
  const salary = job.salaryRange;
  const description = [job.descriptionPlain?.trim() || job.description, ...(job.lists ?? []).map(({ text, content }) => `${text}\n${content}`), job.additionalPlain?.trim() || job.additional]
    .filter(Boolean).join("\n\n");
  return normalizePosting(employerSource, leverOrigin, job.hostedUrl, {
    title: job.text,
    board: employer,
    locations: [...new Set([...places, job.country ?? ""].filter(Boolean))],
    workplaceType: job.workplaceType ?? "",
    annualSalaries: salary ? annualSalary(salary.interval, salary.currency, salary.min, salary.max) : [],
    publishedAt: job.createdAt && job.createdAt > 0 ? job.createdAt : undefined,
  }, description).map((posting) => ({ ...posting, applyUrl }));
}

function readWorkable(raw: unknown, { employer }: JobBoard): JobPosting[] {
  const parsed = workableJob.safeParse(raw);
  if (!parsed.success) return [];
  const job = parsed.data;
  const locations = (job.locations ?? []).filter(({ hidden }) => !hidden)
    .map(({ city, country }) => [city, country].filter(Boolean).join(", ")).filter(Boolean);
  return normalizePosting(employerSource, workableOrigin, job.url, {
    title: job.title, board: employer, locations: [...new Set(locations)],
    workplaceType: (job.workplace_type ?? job.workplace ?? (job.telecommuting ? "Remote" : "")).replaceAll("_", "-"),
    publishedAt: dateValue(job.published_on ?? job.published_at), annualSalaries: [],
  }, [job.description, job.requirements].filter(Boolean).join("\n\n"), undefined, job.application_url);
}

function readSmartRecruiters(raw: unknown, { slug, employer }: JobBoard): JobPosting[] {
  const parsed = smartRecruitersJob.safeParse(raw);
  if (!parsed.success || (parsed.data.visibility && parsed.data.visibility !== "PUBLIC")) return [];
  const { id, name, releasedDate, location, jobAd } = parsed.data;
  const description = ["jobDescription", "qualifications", "additionalInformation"].flatMap(key => {
    const section = jobAd?.sections[key];
    return section && typeof section === "object" && "text" in section && typeof section.text === "string" ? [section.text] : [];
  }).join("\n");
  const place = location?.fullLocation || [location?.city, countryName(location?.country ?? "")].filter(Boolean).join(", ");
  return normalizePosting(employerSource, smartRecruitersOrigin, `https://jobs.smartrecruiters.com/${slug}/${id}`, {
    title: name, board: employer, locations: place ? [place] : [],
    workplaceType: location?.hybrid ? "Hybrid" : location?.remote ? "Remote" : "",
    annualSalaries: [], publishedAt: dateValue(releasedDate),
  }, description);
}

type Page = { jobs: unknown[]; next?: number };
type System = { page: (board: JobBoard, offset: number) => URL; list: (body: unknown, offset: number) => Page; read: (raw: unknown, board: JobBoard) => JobPosting[] };
const systems: Record<JobBoard["system"], System> = {
  greenhouse: {
    page: ({ slug }) => new URL(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`),
    list: (body) => jobsFeed.parse(body), read: readGreenhouse,
  },
  ashby: {
    page: ({ slug }) => new URL(`https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`),
    list: (body) => jobsFeed.parse(body), read: readAshby,
  },
  lever: {
    page: ({ slug }, offset) => new URL(`https://api.lever.co/v0/postings/${slug}?mode=json&limit=100&skip=${offset}`),
    list: (body, offset) => {
      const jobs = z.array(z.unknown()).parse(body);
      return { jobs, next: jobs.length === 100 ? offset + 100 : undefined };
    },
    read: readLever,
  },
  workable: {
    page: ({ slug }) => new URL(`https://apply.workable.com/api/v1/widget/accounts/${slug}?details=true`),
    list: (body) => jobsFeed.parse(body), read: readWorkable,
  },
  recruitee: {
    page: ({ slug }) => new URL(`https://${slug}.recruitee.com/api/feeds/offers.xml`),
    list: (body) => ({ jobs: readRecruiteeXml(z.string().parse(body)) }),
    read: (body, { slug, employer }) => normalizeRecruiteeOffer(body as RecruiteeOffer, employer, `https://${slug}.recruitee.com`),
  },
  smartrecruiters: {
    page: ({ slug, indiaOnly }, offset) => new URL(
      `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100&offset=${offset}${indiaOnly ? "&country=in" : ""}`),
    list: (body, offset) => {
      const { content, totalFound } = smartRecruitersFeed.parse(body);
      const seen = offset + content.length;
      return { jobs: content, next: content.length && seen < totalFound ? seen : undefined };
    },
    read: readSmartRecruiters,
  },
};

const maximumPages = 10;

type EmployerRuntime = {
  index: EmployerIndex;
  boards: Map<string, JobBoard>;
  timer?: NodeJS.Timeout;
  refresh?: Promise<void>;
};
// Instrumentation and routes may be bundled separately in the same Next.js worker.
const runtime = globalThis as typeof globalThis & { mocklithEmployerIndex?: EmployerRuntime };

function employerRuntime(): EmployerRuntime {
  if (runtime.mocklithEmployerIndex) return runtime.mocklithEmployerIndex;
  const boards = loadEmployerRegistry();
  const directory = process.env.MOCKLITH_DATA_DIR || join(homedir(), ".mocklith");
  mkdirSync(directory, { recursive: true });
  const index = new EmployerIndex(join(directory, "employer-jobs.sqlite"));
  try {
    index.syncBoards(boards, Date.now());
  } catch (error) {
    index.close();
    throw error;
  }
  return runtime.mocklithEmployerIndex = { index, boards: new Map(boards.map((board) => [boardKey(board), board])) };
}

export async function resetEmployerJobs() {
  const worker = runtime.mocklithEmployerIndex;
  if (!worker) return;
  clearInterval(worker.timer);
  await worker.refresh;
  worker.index.close();
  runtime.mocklithEmployerIndex = undefined;
}

export function openDescription(job: JobPosting): JobPosting {
  const { employerBoardKey, ...posting } = job;
  if (!employerBoardKey) return posting;
  const packed = employerRuntime().index.description(employerBoardKey, job.id);
  return packed ? { ...posting, description: inflateRawSync(packed).toString("utf8") } : posting;
}

class BoardError extends Error {
  constructor(readonly status: number, readonly offset: number, readonly retryAt?: number) {
    super(`Career page returned ${status}`);
  }
}

async function readPage(board: JobBoard, offset: number, signal: AbortSignal, etag?: string) {
  const url = systems[board.system].page(board, offset);
  const response = await fetch(url, {
    signal, redirect: "error", cache: "no-store", headers: etag ? { "If-None-Match": etag } : undefined,
  });
  if (response.status === 304 && etag) return { unchanged: true as const };
  if (response.status === 429) {
    const retry = response.headers.get("retry-after");
    const now = Date.now();
    const retryAt = retry && /^\d+$/.test(retry) ? now + Number(retry) * 1000 : Date.parse(retry ?? "");
    throw new BoardError(429, offset, Math.max(Number.isFinite(retryAt) ? retryAt : 0, now + 60_000));
  }
  if (!response.ok) throw new BoardError(response.status, offset);
  return {
    unchanged: false as const,
    etag: response.headers.get("etag") ?? undefined,
    page: systems[board.system].list(board.system === "recruitee" ? await response.text() : await response.json(), offset),
  };
}

async function readBoard(board: JobBoard, previousEtag: string | null) {
  const signal = AbortSignal.timeout(30_000);
  const jobs = new Map<string, JobPosting>();
  let etag: string | undefined;
  let offset: number | undefined = 0;
  let pausedAt = performance.now();
  for (let count = 0; offset !== undefined && count < maximumPages; count++) {
    const answer = await readPage(board, offset, signal, count ? undefined : previousEtag ?? undefined);
    if (answer.unchanged) return { unchanged: true as const };
    for (const raw of answer.page.jobs) {
      for (const job of systems[board.system].read(raw, board)) jobs.set(job.id, job);
      // Reading a long career page must not hold up other requests.
      if (performance.now() - pausedAt > 15) {
        await new Promise((resolve) => setImmediate(resolve));
        pausedAt = performance.now();
      }
    }
    offset = answer.page.next;
    if (!count && offset === undefined) etag = answer.etag;
  }
  return { jobs: [...jobs.values()], etag, complete: offset === undefined };
}

async function checkBoard(index: EmployerIndex, board: JobBoard, claim: BoardClaim) {
  const result = await readBoard(board, claim.etag).catch((error: unknown) => {
    if (error instanceof BoardError && !error.offset && (error.status === 404 || error.status === 410)) {
      return { jobs: [], complete: true };
    }
    return { failed: true as const, retryAt: error instanceof BoardError ? error.retryAt : undefined };
  });
  index.finish(board, claim, result, Date.now());
}

export function refreshEmployerJobs(): Promise<void> {
  const worker = employerRuntime();
  if (worker.refresh) return worker.refresh;
  const claims = worker.index.claim(Date.now());
  worker.refresh = Promise.allSettled(claims.map((claim) => {
    const board = worker.boards.get(claim.id);
    if (board) return checkBoard(worker.index, board, claim);
  })).then((results) => {
    const failed = results.find((result) => result.status === "rejected");
    if (failed?.status === "rejected") throw failed.reason;
  }).finally(() => { worker.refresh = undefined; });
  return worker.refresh;
}

export function startEmployerJobIndex() {
  const worker = employerRuntime();
  if (worker.timer) return;
  const tick = () => {
    void Promise.resolve().then(refreshEmployerJobs).catch((error: unknown) => {
      console.warn("Mocklith could not refresh its employer job index.", error);
    });
  };
  worker.timer = setInterval(tick, employerTick).unref();
  tick();
}

export interface EmployerJobs {
  jobs: JobPosting[];
  /** Career pages that answered recently, out of all of them. */
  read: number;
  total: number;
  /** True while some career pages are still waiting for their first check. */
  loading: boolean;
}

/** Read the shared index. On first startup, optionally wait for the active background batch. */
export async function getEmployerJobs(waitMs = 0, postedAfter?: number): Promise<EmployerJobs> {
  startEmployerJobIndex();
  const worker = employerRuntime();
  if (waitMs > 0) {
    // Startup schedules the first tick as a microtask.
    await Promise.resolve();
    if (worker.refresh && !worker.index.hasConfirmedBoards(Date.now())) {
      let timer: NodeJS.Timeout | undefined;
      try {
        if (waitMs === Infinity) await worker.refresh;
        else await Promise.race([worker.refresh, new Promise((resolve) => { timer = setTimeout(resolve, waitMs); })]);
      } finally {
        clearTimeout(timer);
      }
    }
  }
  return worker.index.snapshot(Date.now(), postedAfter);
}

/** Which saved jobs have disappeared from a confirmed, complete employer feed. */
export async function findClosedJobs(saved: { id: string; board: string }[]): Promise<string[]> {
  if (!saved.length) return [];
  const worker = employerRuntime();
  const requested = new Set(saved.map(({ board }) => board));
  const employers = new Map<string, JobBoard[]>();
  for (const board of worker.boards.values()) {
    if (!requested.has(board.employer)) continue;
    const places = employers.get(board.employer) ?? [];
    places.push(board);
    employers.set(board.employer, places);
  }
  const seen = new Map<string, string[] | undefined>();
  const now = Date.now();
  return saved.filter(({ id, board }) => {
    const places = employers.get(board) ?? [];
    return places.some((place) => jobAddresses(place).some((address) => id.startsWith(address))) && places.every((place) => {
      const key = boardKey(place);
      if (!seen.has(key)) seen.set(key, worker.index.listingsIfConfirmed(key, now));
      const ids = seen.get(key);
      return ids && !ids.some((listed) => lastPart(listed) === lastPart(id));
    });
  }).map(({ id }) => id);
}

const lastPart = (address: string) => address.slice(address.lastIndexOf("/") + 1);

function jobAddresses({ system, slug }: JobBoard): string[] {
  switch (system) {
    case "greenhouse": return greenhouseOrigins.map((origin) => `${origin}/${slug}/`);
    case "ashby": return [`${ashbyOrigin[0]}/${slug}/`];
    case "lever": return leverOrigin.map((origin) => `${origin}/${slug}/`);
    case "workable": return [`${workableOrigin[0]}/`];
    case "recruitee": return [`https://${slug}.recruitee.com/`];
    case "smartrecruiters": return [`${smartRecruitersOrigin[0]}/${slug}/`];
  }
}
