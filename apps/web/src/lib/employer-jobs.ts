import { createHash } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { z } from "zod";
import { jobBoards, type JobBoard } from "@/lib/job-boards";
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

function readGreenhouse(raw: unknown, { slug, employer }: JobBoard): JobPosting[] {
  const parsed = greenhouseJob.safeParse(raw);
  if (!parsed.success) return [];
  const job = parsed.data;
  // Some employers, such as Stripe, show their Greenhouse jobs on their own site and link there.
  const ownSite = greenhouseOrigins.includes(new URL(job.absolute_url).origin) ? undefined : secureListingLink(job.absolute_url);
  const listing = ownSite ? `${greenhouseOrigins[0]}/${slug}/jobs/${job.id}` : job.absolute_url;
  return normalizePosting(employerSource, greenhouseOrigins, listing, {
    title: job.title, board: employer, locations: job.location?.name ? [job.location.name] : [],
    workplaceType: "", annualSalaries: [], publishedAt: dateValue(job.first_published),
    expiresAt: dateValue(job.application_deadline),
  }, decodeCharacters(job.content ?? ""))
    .map((posting) => ({ ...posting, jobUrl: ownSite ?? posting.jobUrl, applyUrl: ownSite ?? posting.applyUrl }));
}

function readAshby(raw: unknown, { employer }: JobBoard): JobPosting[] {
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
  return normalizePosting(employerSource, ashbyOrigin, job.jobUrl, {
    title: job.title,
    board: employer,
    locations: [...new Set(locations)],
    workplaceType: job.workplaceType ?? "",
    annualSalaries: (job.compensation?.summaryComponents ?? []).flatMap((part) =>
      part.compensationType === "Salary" ? annualSalary(part.interval, part.currencyCode, part.minValue, part.maxValue) : []),
    publishedAt: dateValue(job.publishedAt),
  }, job.descriptionPlain || job.descriptionHtml, remoteCountries.length ? remoteCountries : undefined, job.applyUrl)
    .map((posting) => ({ ...posting, marketLocations: posting.locations }));
}

function readLever(raw: unknown, { employer }: JobBoard): JobPosting[] {
  const parsed = leverJob.safeParse(raw);
  if (!parsed.success) return [];
  const job = parsed.data;
  const places = job.categories?.allLocations?.length ? job.categories.allLocations : [job.categories?.location ?? ""];
  const salary = job.salaryRange;
  const description = [job.descriptionPlain, ...(job.lists ?? []).map(({ text, content }) => `${text}\n${content}`), job.additionalPlain]
    .filter(Boolean).join("\n\n");
  return normalizePosting(employerSource, leverOrigin, job.hostedUrl, {
    title: job.text,
    board: employer,
    locations: [...new Set([...places, job.country ?? ""].filter(Boolean))],
    workplaceType: job.workplaceType ?? "",
    annualSalaries: salary ? annualSalary(salary.interval, salary.currency, salary.min, salary.max) : [],
    publishedAt: job.createdAt && job.createdAt > 0 ? job.createdAt : undefined,
  }, description, undefined, job.applyUrl);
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
  const { id, name, releasedDate, location } = parsed.data;
  const place = location?.fullLocation || [location?.city, countryName(location?.country ?? "")].filter(Boolean).join(", ");
  return normalizePosting(employerSource, smartRecruitersOrigin, `https://jobs.smartrecruiters.com/${slug}/${id}`, {
    title: name, board: employer, locations: place ? [place] : [],
    workplaceType: location?.hybrid ? "Hybrid" : location?.remote ? "Remote" : "",
    annualSalaries: [], publishedAt: dateValue(releasedDate),
  });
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

const minute = 60_000;
const recheckAfter = 30 * minute;
// Without a fresh answer, a career page's jobs are dropped rather than shown after they may have closed.
const keepUnconfirmed = 2 * 60 * minute;
const maximumPages = 10;
const boardsAtOnce = 12;
const boardsPerHost = 4;

type BoardState = {
  /** Jobs by a hash of what the employer sent, so an unchanged job is read only once. */
  jobs: Map<string, JobPosting[]>;
  /** False when the page has more jobs than were read, so a missing job may still be open. */
  complete: boolean;
  confirmedAt: number;
  nextCheckAt: number;
  failures: number;
  etag?: string;
  request?: Promise<void>;
};
type EmployerStore = { boards: Map<string, BoardState>; waitUntil: Map<string, number>; refresh?: Promise<void> };
// Next.js can load this module once for pages and once for the job watch. Both use the same jobs.
const runtime = globalThis as typeof globalThis & { mocklithEmployerJobs?: EmployerStore };

function employerStore(): EmployerStore {
  return runtime.mocklithEmployerJobs ??= { boards: new Map(), waitUntil: new Map() };
}

/** Forget every job that was read. For tests. */
export function resetEmployerJobs() {
  runtime.mocklithEmployerJobs = undefined;
}

const boardKey = ({ system, slug }: JobBoard) => `${system}:${slug}`;
const boardHost = (board: JobBoard) => systems[board.system].page(board, 0).host;

/** Descriptions of thousands of jobs are kept packed, and opened for the few that are shown. */
function pack(job: JobPosting): JobPosting {
  const { description, ...rest } = job;
  // A copy of its own size, because zlib answers with a much larger buffer.
  return description ? { ...rest, packedDescription: new Uint8Array(deflateRawSync(description)) } : rest;
}

export function openDescription(job: JobPosting): JobPosting {
  const { packedDescription, ...rest } = job;
  return packedDescription ? { ...rest, description: inflateRawSync(packedDescription).toString("utf8") } : rest;
}

class BoardError extends Error {
  constructor(readonly status: number) {
    super(`Career page returned ${status}`);
  }
}

async function readPage(board: JobBoard, offset: number, signal: AbortSignal, etag?: string) {
  const url = systems[board.system].page(board, offset);
  const response = await fetch(url, {
    signal, redirect: "error", cache: "no-store", headers: etag ? { "If-None-Match": etag } : undefined,
  });
  if (response.status === 304) return { unchanged: true as const };
  if (response.status === 429) {
    const retry = response.headers.get("retry-after");
    const retryAt = retry && /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry ?? "");
    employerStore().waitUntil.set(url.host, Math.max(retryAt || 0, Date.now() + minute));
  }
  if (!response.ok) throw new BoardError(response.status);
  return { unchanged: false as const, etag: response.headers.get("etag") ?? undefined, page: systems[board.system].list(await response.json(), offset) };
}

async function readBoard(board: JobBoard, state: BoardState) {
  const signal = AbortSignal.timeout(30_000);
  const jobs = new Map<string, JobPosting[]>();
  let etag: string | undefined;
  let offset: number | undefined = 0;
  let pausedAt = performance.now();
  for (let count = 0; offset !== undefined && count < maximumPages; count++) {
    const answer = await readPage(board, offset, signal, count ? undefined : state.etag);
    if (answer.unchanged) return;
    for (const raw of answer.page.jobs) {
      const hash = createHash("sha1").update(JSON.stringify(raw)).digest("base64");
      jobs.set(hash, state.jobs.get(hash) ?? systems[board.system].read(raw, board).map(pack));
      // Reading a long career page must not hold up other requests.
      if (performance.now() - pausedAt > 15) {
        await new Promise((resolve) => setImmediate(resolve));
        pausedAt = performance.now();
      }
    }
    offset = answer.page.next;
    if (!count && offset === undefined) etag = answer.etag;
  }
  Object.assign(state, { jobs, etag, complete: offset === undefined });
}

function boardState(board: JobBoard): BoardState {
  const { boards } = employerStore();
  const state = boards.get(boardKey(board)) ?? { jobs: new Map(), complete: false, confirmedAt: 0, nextCheckAt: 0, failures: 0 };
  boards.set(boardKey(board), state);
  return state;
}

function checkBoard(board: JobBoard): Promise<void> {
  const state = boardState(board);
  return state.request ??= readBoard(board, state).then(() => {
    Object.assign(state, { confirmedAt: Date.now(), nextCheckAt: Date.now() + recheckAfter, failures: 0 });
  }, (error: unknown) => {
    const gone = error instanceof BoardError && (error.status === 404 || error.status === 410);
    state.failures += 1;
    state.nextCheckAt = Date.now() + (gone ? 24 * 60 * minute : Math.min(6 * 60, 2 ** state.failures) * minute);
    if (gone) Object.assign(state, { jobs: new Map(), complete: true, confirmedAt: Date.now(), etag: undefined });
    else if (Date.now() - state.confirmedAt > keepUnconfirmed) Object.assign(state, { jobs: new Map(), etag: undefined });
  }).finally(() => { state.request = undefined; });
}

async function refreshEmployers() {
  const { boards, waitUntil } = employerStore();
  const waiting = jobBoards.filter((board) => (boards.get(boardKey(board))?.nextCheckAt ?? 0) <= Date.now());
  // Take the hiring systems in turn, so one slow system does not hold back the others.
  const order = new Map<string, number>();
  const queue = waiting.map((board) => {
    const place = order.get(board.system) ?? 0;
    order.set(board.system, place + 1);
    return { board, place };
  }).sort((left, right) => left.place - right.place).map(({ board }) => board);
  const busy = new Map<string, number>();
  await new Promise<void>((resolve) => {
    let running = 0;
    const startNext = () => {
      while (running < boardsAtOnce) {
        const index = queue.findIndex((board) => (busy.get(boardHost(board)) ?? 0) < boardsPerHost);
        if (index === -1) break;
        const [board] = queue.splice(index, 1);
        const host = boardHost(board);
        const retryAt = waitUntil.get(host) ?? 0;
        if (retryAt > Date.now()) {
          boardState(board).nextCheckAt = retryAt;
          continue;
        }
        running += 1;
        busy.set(host, (busy.get(host) ?? 0) + 1);
        void checkBoard(board).finally(() => {
          running -= 1;
          busy.set(host, (busy.get(host) ?? 1) - 1);
          startNext();
        });
      }
      if (!running) resolve();
    };
    startNext();
  });
}

export interface EmployerJobs {
  jobs: JobPosting[];
  /** Career pages that answered, out of all of them. */
  read: number;
  total: number;
  /** True while career pages are still being read for the first time. */
  loading: boolean;
}

/** Jobs that are on employers' career pages now. Waits up to waitMs for pages that are still being read. */
export async function getEmployerJobs(waitMs = Infinity): Promise<EmployerJobs> {
  const store = employerStore();
  if (!store.refresh) {
    const refresh = refreshEmployers().finally(() => { store.refresh = undefined; });
    store.refresh = refresh;
  }
  if (waitMs === Infinity) await store.refresh;
  else if (![...store.boards.values()].some(({ confirmedAt }) => confirmedAt)) {
    let timer: NodeJS.Timeout | undefined;
    await Promise.race([store.refresh, new Promise((resolve) => { timer = setTimeout(resolve, waitMs); })]);
    clearTimeout(timer);
  }
  const states = [...store.boards.values()];
  return {
    jobs: states.flatMap(({ jobs }) => [...jobs.values()].flat()),
    read: states.filter(({ jobs, confirmedAt }) => confirmedAt && jobs.size).length,
    total: jobBoards.length,
    loading: !!store.refresh && jobBoards.some((board) => !store.boards.get(boardKey(board))?.nextCheckAt),
  };
}

/** Which of these saved jobs their employer has taken down. Jobs that can't be checked are left out. */
export async function findClosedJobs(saved: { id: string; board: string }[]): Promise<string[]> {
  const store = employerStore();
  const employers = new Map(saved.map(({ board }) => [board, jobBoards.filter(({ employer }) => employer === board)]));
  await Promise.all([...new Set([...employers.values()].flat())]
    .filter((board) => (store.boards.get(boardKey(board))?.nextCheckAt ?? 0) <= Date.now()).map(checkBoard));
  return saved.filter(({ id, board }) => {
    const places = employers.get(board) ?? [];
    return places.some((place) => jobAddresses(place).some((address) => id.startsWith(address))) && places.every((place) => {
      const state = store.boards.get(boardKey(place));
      return state?.complete && Date.now() - state.confirmedAt < keepUnconfirmed &&
        ![...state.jobs.values()].flat().some((job) => lastPart(job.id) === lastPart(id));
    });
  }).map(({ id }) => id);
}

const lastPart = (address: string) => address.slice(address.lastIndexOf("/") + 1);

function jobAddresses({ system, slug }: JobBoard): string[] {
  switch (system) {
    case "greenhouse": return greenhouseOrigins.map((origin) => `${origin}/${slug}/`);
    case "ashby": return [`${ashbyOrigin[0]}/${slug}/`];
    case "lever": return [`${leverOrigin[0]}/${slug}/`];
    case "workable": return [`${workableOrigin[0]}/`];
    case "smartrecruiters": return [`${smartRecruitersOrigin[0]}/${slug}/`];
  }
}
