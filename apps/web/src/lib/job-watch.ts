import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { discoverJobs } from "@/lib/job-feeds";
import { countryName } from "@/lib/job-eligibility";
import { jobRoleQueries, jobWatchHours, jobWorkModes, matchesJobFilters, rankJob, type JobPosting, type JobSearchResult, type JobWatchStatus } from "@/lib/job-search";

export const watchSettingsSchema = z.object({
  filters: z.object({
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
    workFromCountry: z.string().trim().max(100).refine((country) => !!countryName(country)).optional(),
    resumeFit: z.object({
      roles: z.array(z.string().max(40)).max(20),
      skills: z.array(z.string().max(40)).max(50),
    }).refine(({ roles, skills }) => roles.length + skills.length > 0).optional(),
  }).refine(({ salary, currency }) => !salary || /^[A-Z]{3}$/i.test(currency)),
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

function watchDir() {
  return join(process.env.MOCKLITH_DATA_DIR || join(homedir(), ".mocklith"), "job-watch");
}

async function readState<T>(name: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(join(watchDir(), name), "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

async function writeState(name: string, value: unknown) {
  const dir = watchDir();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const tmp = join(dir, randomUUID() + ".tmp");
  try {
    await writeFile(tmp, JSON.stringify(value), { mode: 0o600 });
    await rename(tmp, join(dir, name));
  } finally {
    await rm(tmp, { force: true });
  }
}

async function readWatch() {
  const settings = await readState<Settings>("settings.json");
  const scan = settings ? await readState<ScanState>("results.json") : null;
  return { settings, scan: scan?.revision === settings?.revision ? scan : null };
}

function nextAttempt(settings: Settings, scan: ScanState) {
  const interval = settings.hours * 60 * 60_000;
  return scan.attemptedAt + (scan.error ? Math.min(retryInterval, interval) : interval);
}

export async function getWatchStatus(): Promise<JobWatchStatus> {
  const { settings, scan } = await readWatch();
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

export function saveWatch(value: z.infer<typeof watchSettingsSchema> | null) {
  return updateStorage(async () => {
    if (value) {
      const current = await readState<Settings>("settings.json");
      const sameFilters = current && JSON.stringify(current.filters) === JSON.stringify(value.filters);
      const revision = sameFilters ? current.revision : randomUUID();
      await writeState("settings.json", { ...value, revision });
    } else {
      await rm(join(watchDir(), "settings.json"), { force: true });
      await rm(join(watchDir(), "results.json"), { force: true });
    }
  });
}

export async function runJobWatch() {
  if (runtime.mocklithJobWatchRunning) return;
  runtime.mocklithJobWatchRunning = true;
  try {
    const { settings, scan } = await readWatch();
    const attemptedAt = Date.now();
    if (!settings || (scan && nextAttempt(settings, scan) > attemptedAt)) return;
    let latest = scan?.latest ?? null;
    let error: string | null = null;
    try {
      const { keywords, locations, workFromCountry, resumeFit, employerOnly, appliedAI, linkedIn } = settings.filters;
      const found: JobSearchResult = await discoverJobs(
        keywords, locations, workFromCountry, jobRoleQueries(settings.filters), employerOnly, true, linkedIn,
      );
      if (!found.sources.length) throw new Error("No sources available");
      const previous = latest?.jobs ?? [];
      const previousIds = new Set(previous.map(({ id }) => id));
      const current = new Map<string, JobPosting>();
      const discoveredIds = new Set<string>();
      for (const job of found.jobs) {
        if (matchesJobFilters(job, settings.filters, attemptedAt)) {
          current.set(job.id, rankJob(job, resumeFit, appliedAI));
          if (!previousIds.has(job.id)) discoveredIds.add(job.id);
        }
      }
      const jobs = [...current.values()].sort((a, b) => (b.fitScore ?? 0) - (a.fitScore ?? 0) ||
        (b.publishedAt ?? 0) - (a.publishedAt ?? 0)).slice(0, 500);
      latest = {
        ...found,
        jobs,
        newJobIds: jobs.flatMap(({ id }) => discoveredIds.has(id) ? [id] : []),
        checkedAt: new Date().toISOString(),
      };
    } catch {
      error = `Job sources were unavailable. The watch will retry in ${Math.min(15, Math.round(settings.hours * 60))} minutes.`;
    }
    await updateStorage(async () => {
      const currentSettings = await readState<Settings>("settings.json");
      if (currentSettings?.revision === settings.revision) {
        await writeState("results.json", { revision: settings.revision, attemptedAt, latest, error });
      }
    });
  } finally {
    runtime.mocklithJobWatchRunning = false;
  }
}

export function startJobWatch() {
  if (runtime.mocklithJobWatchTimer) return;
  const tick = () => void runJobWatch().catch(() => console.warn("Mocklith job watch could not access its local storage."));
  runtime.mocklithJobWatchTimer = setInterval(tick, 60_000);
  runtime.mocklithJobWatchTimer.unref();
  tick();
}
