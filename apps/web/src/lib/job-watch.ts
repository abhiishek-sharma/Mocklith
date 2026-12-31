import { readJobMail } from "./job-mail";
import { assessJobs } from "./shortlist-score";
import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { discoverJobs } from "@/lib/job-feeds";
import { openDescription } from "@/lib/employer-jobs";
import { companyStages, meetsShortlistPreferences, shortlistOrder } from "@/lib/job-shortlist";
import { countryName } from "@/lib/job-eligibility";
import { jobRoleQueries, jobWatchHours, jobWorkModes, matchesJobFilters, mergePlaces, rankJob, type JobPosting, type JobSearchResult, type JobWatchStatus } from "@/lib/job-search";

export const jobFiltersSchema = z.object({
  keywords: z.string().trim().max(100),
  locations: z.array(z.string().trim().min(1).max(100)).max(12),
  experience: z.string().regex(/^(?:\d{1,2})?$/),
  includeUnknownExperience: z.boolean(),
  salary: z.string().refine((value) => value === "" || (/^\d+(?:\.\d+)?$/.test(value) && Number(value) <= 1e12)),
  currency: z.string().trim().max(3),
  workplace: z.enum(jobWorkModes).optional(),
  postedWithinDays: z.union([z.literal(1), z.literal(7), z.literal(30)]).optional(),
  employerOnly: z.boolean().optional(),
  appliedAI: z.boolean().optional(),
  linkedIn: z.boolean().optional(),
  shortlist: z.object({
    morning: z.boolean().optional(), semantic: z.boolean().optional(), web: z.boolean().optional(),
    sponsorship: z.boolean(),
    companyStage: z.enum(companyStages).optional(),
    exclude: z.array(z.string().trim().min(1).max(60)).max(8).optional(),
  }).optional(),
  roles: z.array(z.string().max(40)).max(20).optional(),
  workFromCountry: z.string().trim().max(100).refine((country) => !!countryName(country)).optional(),
  resumeFit: z.object({
    roles: z.array(z.string().max(40)).max(20),
    skills: z.array(z.string().max(40)).max(50),
  }).refine(({ roles, skills }) => roles.length + skills.length > 0).optional(),
}).refine(({ salary, currency }) => !salary || /^[A-Z]{3}$/i.test(currency), "Choose the currency of the salary.");

export const watchSettingsSchema = z.object({
  filters: jobFiltersSchema,
  hours: z.number().refine((hours) => jobWatchHours.some((option) => option === hours), "Choose a supported watch interval."),
});

type Settings = z.infer<typeof watchSettingsSchema> & { revision: string };
type ScanState = {
  revision: string;
  attemptedAt: number;
  latest: JobWatchStatus["latest"];
  error: string | null;
};

const runtime = globalThis as typeof globalThis & {
  mocklithJobWatchTimer?: NodeJS.Timeout;
  mocklithJobWatchRunning?: boolean;
  mocklithJobWatchStorage?: Promise<void>;
};
const retryInterval = 15 * 60_000;
// People leave without stopping their watch. One that nobody has opened for this long ends.
const unseenLimit = 30 * 24 * 60 * 60_000;

/** Each browser has its own watch, so people who share a server do not see or replace each other's. */
export const watchOwnerPattern = /^[\w-]{16,64}$/;

function watchDir(owner: string) {
  return join(process.env.MOCKLITH_DATA_DIR || join(homedir(), ".mocklith"), "job-watch", owner);
}

async function readState<T>(owner: string, name: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(join(watchDir(owner), name), "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function writeState(owner: string, name: string, value: unknown) {
  const dir = watchDir(owner);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const tmp = join(dir, randomUUID() + ".tmp");
  try {
    await writeFile(tmp, JSON.stringify(value), { mode: 0o600 });
    await rename(tmp, join(dir, name));
  } finally {
    await rm(tmp, { force: true });
  }
}

async function readWatch(owner: string) {
  const settings = await readState<Settings>(owner, "settings.json");
  const scan = settings ? await readState<ScanState>(owner, "results.json") : null;
  return { settings, scan: scan?.revision === settings?.revision ? scan : null };
}

function nextAttempt(settings: Settings, scan: ScanState) {
  if (settings.filters.shortlist?.morning && !scan.error) {
    const next = new Date(scan.attemptedAt);
    next.setHours(8, 0, 0, 0);
    if (next.getTime() <= scan.attemptedAt) next.setDate(next.getDate() + 1);
    return next.getTime();
  }
  const interval = settings.hours * 60 * 60_000;
  return scan.attemptedAt + (scan.error ? Math.min(retryInterval, interval) : interval);
}

/** Hand the one watch that earlier versions kept to the first browser that asks. */
async function adoptEarlierWatch(owner: string) {
  if (!owner || !(await readState<Settings>("", "settings.json")) || (await readState<Settings>(owner, "settings.json"))) return;
  await mkdir(watchDir(owner), { recursive: true, mode: 0o700 });
  for (const name of ["results.json", "settings.json"]) {
    await rename(join(watchDir(""), name), join(watchDir(owner), name)).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}

export async function getWatchStatus(owner = ""): Promise<JobWatchStatus> {
  await updateStorage(() => adoptEarlierWatch(owner));
  const { settings, scan } = await readWatch(owner);
  if (settings) await utimes(join(watchDir(owner), "settings.json"), new Date(), new Date()).catch(() => {});
  const openJobs = scan?.latest && settings ? scan.latest.jobs.filter((job) => matchesJobFilters(job, settings.filters)) : [];
  const openIds = new Set(openJobs.map(({ id }) => id));
  return {
    settings: settings ? { filters: settings.filters, hours: settings.hours } : null,
    latest: scan?.latest && settings ? {
      ...scan.latest,
      jobs: openJobs,
      newJobIds: scan.latest.newJobIds?.filter((id) => openIds.has(id)),
    } : null,
    nextCheckAt: settings && scan ? new Date(nextAttempt(settings, scan)).toISOString() : null,
    error: scan?.error ?? null,
  };
}

function updateStorage(action: () => Promise<void>): Promise<void> {
  const update = (runtime.mocklithJobWatchStorage ?? Promise.resolve()).then(action);
  runtime.mocklithJobWatchStorage = update.catch(() => {});
  return update;
}

export function saveWatch(value: z.infer<typeof watchSettingsSchema> | null, owner = "") {
  return updateStorage(async () => {
    await adoptEarlierWatch(owner);
    if (value) {
      const current = await readState<Settings>(owner, "settings.json");
      const sameFilters = current && JSON.stringify(current.filters) === JSON.stringify(value.filters);
      const revision = sameFilters ? current.revision : randomUUID();
      await writeState(owner, "settings.json", { ...value, revision });
    } else {
      await rm(join(watchDir(owner), "settings.json"), { force: true });
      await rm(join(watchDir(owner), "results.json"), { force: true });
    }
  });
}

export async function runJobWatch() {
  if (runtime.mocklithJobWatchRunning) return;
  runtime.mocklithJobWatchRunning = true;
  try {
    const entries = await readdir(watchDir(""), { withFileTypes: true }).catch(() => []);
    const owners = entries.filter((entry) => entry.isDirectory() && watchOwnerPattern.test(entry.name)).map(({ name }) => name);
    for (const owner of ["", ...owners]) {
      // One unreadable watch must not hold up the others.
      await checkWatch(owner).catch(() => console.warn("Mocklith could not check one job watch."));
    }
  } finally {
    runtime.mocklithJobWatchRunning = false;
  }
}

async function checkWatch(owner: string) {
  const { settings, scan } = await readWatch(owner);
  const attemptedAt = Date.now();
  if (!settings) return;
  const { mtimeMs } = await stat(join(watchDir(owner), "settings.json"));
  if (attemptedAt - mtimeMs > unseenLimit) return saveWatch(null, owner);
  if (scan && nextAttempt(settings, scan) > attemptedAt) return;
  let latest = scan?.latest ?? null;
  let error: string | null = null;
  try {
    const { keywords, locations, workFromCountry, resumeFit, employerOnly, appliedAI, linkedIn, shortlist } = settings.filters;
    const found: JobSearchResult = await discoverJobs(
      keywords, locations, workFromCountry, jobRoleQueries(settings.filters), employerOnly, !shortlist || !!shortlist.web, linkedIn,
    );
    const mailOwner = process.env.MOCKLITH_GMAIL_WATCH_ID;
    let decisions;
    if (owner && owner === mailOwner && shortlist && !employerOnly) {
      try {
        const mail = await readJobMail();
        decisions = mail.decisions;
        found.jobs = found.jobs.concat(mail.jobs);
        found.sources = [...found.sources, "Job alerts"];
      } catch {
        found.unavailable = [...found.unavailable, "Job alerts"];
      }
    }
    if (!found.sources.length) throw new Error("No sources available");
    const previous = latest?.jobs ?? [];
    const previousIds = new Set(previous.map(({ id }) => id));
    const current = new Map<string, JobPosting>();
    const discoveredIds = new Set<string>();
    for (const job of found.jobs) {
      if (matchesJobFilters(job, settings.filters, attemptedAt)) {
        const candidate = shortlist ? openDescription(job) : job;
        if (shortlist && !meetsShortlistPreferences(candidate, shortlist)) continue;
        current.set(job.id, rankJob(candidate, resumeFit, appliedAI));
        if (!previousIds.has(job.id)) discoveredIds.add(job.id);
      }
    }
    const jobs = shortlist
      ? mergePlaces([...current.values()]).sort(shortlistOrder(settings.filters)).slice(0, 200)
      : [...current.values()].sort((a, b) => (b.fitScore ?? 0) - (a.fitScore ?? 0) ||
        (b.publishedAt ?? 0) - (a.publishedAt ?? 0)).slice(0, 200).map(openDescription);
    if (shortlist) await assessJobs(jobs, settings.filters);
    latest = {
      ...found, decisions,
      jobs,
      newJobIds: jobs.flatMap(({ id }) => discoveredIds.has(id) ? [id] : []),
      checkedAt: new Date().toISOString(),
    };
  } catch {
    error = `Job sources were unavailable. The watch will retry in ${Math.min(15, Math.round(settings.hours * 60))} minutes.`;
  }
  await updateStorage(async () => {
    const currentSettings = await readState<Settings>(owner, "settings.json");
    if (currentSettings?.revision === settings.revision) {
      await writeState(owner, "results.json", { revision: settings.revision, attemptedAt, latest, error });
    }
  });
}

export function startJobWatch() {
  if (runtime.mocklithJobWatchTimer) return;
  const tick = () => void runJobWatch().catch(() => console.warn("Mocklith job watch could not access its local storage."));
  runtime.mocklithJobWatchTimer = setInterval(tick, 60_000);
  runtime.mocklithJobWatchTimer.unref();
  tick();
}
