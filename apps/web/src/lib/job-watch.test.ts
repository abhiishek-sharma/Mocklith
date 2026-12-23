import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { discoverJobs } from "./job-feeds";
import { remoteEligibility } from "./job-eligibility";
import { buildJobFitProfile } from "./job-fit";
import { defaultJobSearchFilters, quickWatchHours, type JobPosting } from "./job-search";
import { getWatchStatus, runJobWatch, saveWatch } from "./job-watch";

vi.mock("./job-feeds", () => ({ discoverJobs: vi.fn() }));
const search = vi.mocked(discoverJobs);
let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "mocklith-job-watch-"));
  vi.stubEnv("MOCKLITH_DATA_DIR", directory);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-21T06:00:00Z"));
  search.mockReset();
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  await rm(directory, { recursive: true, force: true });
});

describe("background job watch", () => {
  it("searches with persisted filters on schedule without overlapping runs", async () => {
    const filters = { ...defaultJobSearchFilters, keywords: "Backend", locations: ["India"], linkedIn: true };
    search.mockResolvedValue({ jobs: [], sources: ["Sample feed"], unavailable: [] });
    await saveWatch({ filters, hours: quickWatchHours });
    await Promise.all([runJobWatch(), runJobWatch()]);
    expect(search).toHaveBeenCalledExactlyOnceWith("Backend", ["India"], "India", [], undefined, true, true);
    expect((await getWatchStatus()).nextCheckAt).toBe("2026-12-21T06:05:00.000Z");
    await runJobWatch();
    expect(search).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date("2026-12-21T06:05:00Z"));
    await runJobWatch();
    expect(search).toHaveBeenCalledTimes(2);
    await saveWatch(null);
    await runJobWatch();
    expect(search).toHaveBeenCalledTimes(2);
    expect(await getWatchStatus()).toEqual({ settings: null, latest: null, nextCheckAt: null, error: null });
  });

  it("retries a failed source check before the regular interval", async () => {
    search.mockRejectedValue(new Error("Unavailable"));
    await saveWatch({ filters: defaultJobSearchFilters, hours: 6 });
    await runJobWatch();
    expect((await getWatchStatus()).nextCheckAt).toBe("2026-12-21T06:15:00.000Z");
    expect((await getWatchStatus()).error).toMatch(/retry in 15 minutes/);
  });

  it("keeps only remotely eligible jobs that match the saved resume", async () => {
    const listing: JobPosting = {
      id: "matched", title: "Software Engineer", board: "Example", locations: ["London, UK"],
      workplaceType: "Remote", remoteEligibility: remoteEligibility("Work remotely from India."),
      minimumYears: 2, annualSalaries: [], skills: ["Python"],
      jobUrl: "https://example.com/jobs/1", applyUrl: "https://example.com/jobs/1",
    };
    search.mockResolvedValue({
      jobs: [
        listing,
        { ...listing, id: "uk-only", remoteEligibility: remoteEligibility("Remote: UK only.") },
        { ...listing, id: "unrelated", title: "Sales Manager" },
      ],
      sources: ["Sample feed"],
      unavailable: [],
    });
    await saveWatch({
      filters: {
        ...defaultJobSearchFilters,
        locations: ["UK remote"],
        resumeFit: buildJobFitProfile("Software Engineer. Built Python and FastAPI services."),
      },
      hours: 3,
    });
    await runJobWatch();
    expect((await getWatchStatus()).latest?.jobs).toEqual([
      expect.objectContaining({ id: "matched", matchedSkills: ["Python"] }),
    ]);
    expect((await getWatchStatus()).latest?.newJobIds).toEqual(["matched"]);

    search.mockResolvedValue({
      jobs: [listing, { ...listing, id: "new" }],
      sources: ["Sample feed"],
      unavailable: [],
    });
    vi.setSystemTime(new Date("2026-12-21T09:01:00Z"));
    await runJobWatch();
    const latest = (await getWatchStatus()).latest;
    expect(latest?.jobs.map(({ id }) => id)).toEqual(["matched", "new"]);
    expect(latest?.newJobIds).toEqual(["new"]);

    search.mockResolvedValue({ jobs: [{ ...listing, id: "new" }], sources: ["Sample feed"], unavailable: [] });
    vi.setSystemTime(new Date("2026-12-21T12:01:00Z"));
    await runJobWatch();
    expect((await getWatchStatus()).latest?.jobs.map(({ id }) => id)).toEqual(["new"]);
  });

  it("keeps the watches of people who share a server apart", async () => {
    search.mockResolvedValue({ jobs: [], sources: ["Sample feed"], unavailable: [] });
    const [asha, ravi] = ["asha-browser-0001", "ravi-browser-0002"];
    await saveWatch({ filters: { ...defaultJobSearchFilters, keywords: "Backend" }, hours: 1 }, asha);
    await saveWatch({ filters: { ...defaultJobSearchFilters, keywords: "Design" }, hours: 1 }, ravi);
    await runJobWatch();
    expect(search.mock.calls.map(([keywords]) => keywords).sort()).toEqual(["Backend", "Design"]);
    await saveWatch(null, ravi);
    expect((await getWatchStatus(asha)).settings?.filters.keywords).toBe("Backend");
    expect((await getWatchStatus(ravi)).settings).toBeNull();
  });

  it("gives a watch from an earlier version to the first browser, and ends one nobody opens", async () => {
    search.mockResolvedValue({ jobs: [], sources: ["Sample feed"], unavailable: [] });
    await saveWatch({ filters: { ...defaultJobSearchFilters, keywords: "Backend" }, hours: 24 });
    const owner = "asha-browser-0001";
    expect((await getWatchStatus(owner)).settings?.filters.keywords).toBe("Backend");
    expect((await getWatchStatus()).settings).toBeNull();
    vi.setSystemTime(new Date("2027-01-25T06:00:00Z"));
    await runJobWatch();
    expect(search).not.toHaveBeenCalled();
    expect((await getWatchStatus(owner)).settings).toBeNull();
  });
});
