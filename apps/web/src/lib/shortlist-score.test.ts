import { describe, expect, it, vi, afterEach } from "vitest";
import { defaultJobSearchFilters, type JobPosting, type JobApplication } from "./job-search";
import { assessJobs, verdict } from "./shortlist-score";
import { parseMail } from "./job-mail";
import { confirmedRejections } from "./job-shortlist";

const job: JobPosting = { title: "Backend engineer", board: "Example", annualSalaries: [], id: "one", locations: [],
  workplaceType: "", jobUrl: "", applyUrl: "", minimumYears: null, matchedSkills: ["Python", "SQL"] };
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("caps high scores and never upgrades a role with no evidence", () => {
  expect(verdict(job, .8).label).toBe("Strong fit");
  expect(verdict({ ...job, description: "Requires 5+ years" }, 1).label).toBe("Stretch");
  expect(verdict({ ...job, minimumYears: 6 }, 1).label).toBe("Stretch");
  expect(verdict({ ...job, matchedSkills: [] }, 1).label).toBe("Stretch");
  expect(verdict({ ...job, matchedSkills: [] }, .1).label).toBe("Skip");
});
it("limits batches, requires opt-in and handles a bad response", async () => {
  vi.stubEnv("MOCKLITH_FIT_TOKEN", "test");
  vi.stubEnv("MOCKLITH_FIT_URL", "https://example.test");
  const fetcher = vi.fn().mockResolvedValueOnce(Response.json({ scores: Array(16).fill(.8) }))
    .mockResolvedValueOnce(Response.json({ scores: [2] }));
  vi.stubGlobal("fetch", fetcher);
  const filters = { ...defaultJobSearchFilters, resumeFit: { roles: ["software"], skills: ["Python"] } };
  const jobs = Array.from({ length: 17 }, () => ({ ...job }));
  await assessJobs(jobs, filters);
  expect(fetcher).not.toHaveBeenCalled();
  await assessJobs(jobs, { ...filters, shortlist: { semantic: true, sponsorship: false } });
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(jobs[0].assessment?.method).toBe("Semantic");
  expect(jobs[16].assessment?.method).toBe("Rules");
});
describe("read-only labeled mail", () => {
  function parse(sender: string, subject: string, content: string, auth = sender) {
    return parseMail({ internalDate: "1000", payload: { mimeType: "text/html",
      headers: [{ name: "From", value: "jobs@" + sender }, { name: "Subject", value: subject },
        { name: "Authentication-Results", value: "mx.google.com; dmarc=pass header.from=" + auth }],
      body: { data: Buffer.from(content).toString("base64url") } } }, { "example.com": "Example" });
  }
  it("allows only matching portal links", () => {
    for (const host of ["linkedin.com", "wellfound.com", "instahyre.com"]) {
      const body = '<a href="https://' + host + '/jobs/view/123?ref=tracking">Python developer</a><a href="https://fake.test/jobs/45">Fake</a>';
      expect(parse(host, "Jobs", body).jobs.map(j => j.jobUrl)).toEqual(["https://" + host + "/jobs/view/123"]);
      expect(parse(host, "Jobs", body, "other.com").jobs).toHaveLength(0);
    }
  });
  it("requires unambiguous recent employer rejection and leaves interviews alone", () => {
    const body = "We have decided not to move forward with your application.";
    const decision = parse("example.com", "Your application at Example", body).decisions;
    expect(parse("example.com", "Application update", body).decisions).toHaveLength(0);
    const item: JobApplication = { id: job.id, job, status: "submitted", updatedAt: new Date(1).toISOString() };
    expect(confirmedRejections([item], decision)).toEqual([item]);
    expect(confirmedRejections([item, { ...item, id: "two" }], decision)).toEqual([]);
    expect(confirmedRejections([{ ...item, status: "interview" }], decision)).toEqual([]);
    expect(confirmedRejections([{ ...item, updatedAt: new Date(2000).toISOString() }], decision)).toEqual([]);
  });
});

it("uses the threshold of the adapter that scored each batch", async () => {
  vi.stubEnv("MOCKLITH_FIT_TOKEN", "test");
  vi.stubEnv("MOCKLITH_FIT_URL", "https://example.test");
  vi.stubGlobal("fetch", vi.fn()
    .mockResolvedValueOnce(Response.json({ adapter: "roles-v3", scores: Array(16).fill(.47) }))
    .mockResolvedValueOnce(Response.json({ adapter: "roles-v2", scores: [.47] })));
  const jobs = Array.from({ length: 17 }, () => ({ ...job }));
  await assessJobs(jobs, { ...defaultJobSearchFilters, resumeFit: { roles: ["software"], skills: ["Python"] },
    shortlist: { semantic: true, sponsorship: false } });
  expect(jobs[0].assessment?.label).toBe("Stretch");
  expect(jobs[16].assessment?.label).toBe("Strong fit");
  expect(verdict(job, .48, "roles-v3").label).toBe("Strong fit");
  expect(verdict({ ...job, minimumYears: 5 }, .98, "roles-v3").label).toBe("Stretch");
  expect(verdict(job, .47).label).toBe("Strong fit");
});

it.each(["roles-v4", "roles-v6", "roles-v8"])("uses %s skill evidence for ties without overriding preferences or experience rules", async (adapter) => {
  expect(verdict(job, .47, adapter).label).toBe("Stretch");
  vi.stubEnv("MOCKLITH_FIT_TOKEN", "test");
  vi.stubEnv("MOCKLITH_FIT_URL", "https://example.test");
  const request = vi.fn().mockResolvedValueOnce(Response.json({
    adapter, scores: [.49, .49, .96], skill_affinity: [.1, .8, .95],
  }));
  vi.stubGlobal("fetch", request);
  const jobs = ["a", "b", "c"].map((id, i) => ({ ...job, id, skills: ["Python", "SQL"],
    fitScore: i < 2 ? 8 : 5, minimumYears: i === 2 ? 7 : 1,
    description: "About us\n" + "Intro ".repeat(500) + "\nResponsibilities\nDesign scalable Python APIs." }));
  await assessJobs(jobs, { ...defaultJobSearchFilters, resumeFit: { roles: ["software"], skills: ["Python"] },
    shortlist: { semantic: true, sponsorship: false } });
  expect(jobs.map(j => j.id)).toEqual(["b", "a", "c"]);
  expect(jobs.map(j => j.assessment?.label)).toEqual(["Strong fit", "Strong fit", "Stretch"]);
  const body = JSON.parse(request.mock.calls[0][1].body);
  expect(body.skill_tags[0]).toEqual(["Python", "SQL"]);
  expect(body.jobs[0]).toContain("Design scalable Python APIs.");
});

it("uses the second pass only for order and never promotes a stretch verdict", async () => {
  vi.stubEnv("MOCKLITH_FIT_TOKEN", "test");
  vi.stubEnv("MOCKLITH_FIT_URL", "http://localhost:8090");
  const request = vi.fn().mockResolvedValueOnce(Response.json({ reranker: "tiny", adapter: "roles-v4", scores: [.7, .8] }))
    .mockResolvedValueOnce(Response.json({ reranker: "tiny", adjustments: [-.2, .2] }));
  vi.stubGlobal("fetch", request);
  const jobs = [{ ...job, title: "Python developer", requiredSkills: ["Java"] }, { ...job, title: "SQL developer" }];
  await assessJobs(jobs, { ...defaultJobSearchFilters, resumeFit: { roles: ["software"], skills: ["Python"] },
    shortlist: { semantic: true, sponsorship: false } });
  expect(request.mock.calls[1][0].pathname).toBe("/rerank");
  expect(JSON.parse(request.mock.calls[1][1].body).jobs[0]).toContain("SQL developer");
  expect(jobs[0].title).toBe("Python developer");
  expect(jobs[0].assessment?.label).toBe("Stretch");
  expect(jobs[0].assessment?.reason).toContain("Java");
});

it("bounds reranking to 100 and falls back if the reranker fails", async () => {
  vi.stubEnv("MOCKLITH_FIT_TOKEN", "test");
  vi.stubEnv("MOCKLITH_FIT_URL", "https://example.test");
  const request = vi.fn(async (url: URL, options: RequestInit) => {
    if (url.pathname === "/rerank") return Response.json({ error: "down" }, { status: 503 });
    return Response.json({ adapter: "roles-v4", reranker: "tiny", scores: JSON.parse(String(options.body)).jobs.map(() => .75) });
  });
  vi.stubGlobal("fetch", request);
  const jobs = Array.from({length: 105}, (_,i) => ({ ...job, id: String(i) }));
  await assessJobs(jobs, { ...defaultJobSearchFilters, resumeFit: { roles: ["software"], skills: ["SQL"] },
    shortlist: { semantic: true, sponsorship: false } });
  expect(JSON.parse(String(request.mock.calls.at(-1)?.[1].body)).jobs).toHaveLength(100);
  expect(jobs.every(j => j.assessment?.label === "Strong fit" && j.rankingScore === undefined)).toBe(true);
});
