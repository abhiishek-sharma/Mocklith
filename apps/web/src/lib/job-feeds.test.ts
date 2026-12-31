import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { findClosedJobs, openDescription, refreshEmployerJobs, resetEmployerJobs } from "./employer-jobs";
import { discoverJobs } from "./job-feeds";

vi.mock("./job-boards", async (original) => ({ ...await original<typeof import("./job-boards")>(), loadEmployerRegistry: () => [
  { system: "greenhouse", slug: "groww", employer: "Groww" }, { system: "greenhouse", slug: "stripe", employer: "Stripe" },
  { system: "ashby", slug: "linear", employer: "Linear" }, { system: "lever", slug: "palantir", employer: "Palantir" },
  { system: "workable", slug: "cloudfactory", employer: "CloudFactory" }, { system: "smartrecruiters", slug: "Freshworks", employer: "Freshworks" },
  { system: "smartrecruiters", slug: "BoschGroup", employer: "Bosch", indiaOnly: true },
] }));

let directory: string;
const day = 86_400_000;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "mocklith-employer-feeds-"));
  vi.stubEnv("MOCKLITH_DATA_DIR", directory);
});

afterEach(async () => {
  await resetEmployerJobs();
  await rm(directory, { recursive: true, force: true });
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

it("reads public employer listings and preserves official workplace modes and application links", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const ashbyJob = {
    title: "Backend Engineer", isListed: true, location: "London, United Kingdom", workplaceType: "Hybrid",
    descriptionPlain: "Build Python services. Other positions may be fully remote.",
    address: { postalAddress: { addressCountry: "United Kingdom" } },
    publishedAt: "2026-12-21T09:00:00Z",
    jobUrl: "https://jobs.ashbyhq.com/linear/public-job",
    applyUrl: "https://jobs.ashbyhq.com/linear/public-job/application",
    compensation: { summaryComponents: [
      { compensationType: "Salary", interval: "1 YEAR", currencyCode: "GBP", minValue: 80000, maxValue: 100000 },
      { compensationType: "Bonus", interval: "1 YEAR", currencyCode: "GBP", minValue: 10000, maxValue: 10000 },
    ] },
  };
  const leverJob = {
    text: "Software Engineer", categories: { location: "New York" }, workplaceType: "on-site",
    descriptionPlain: "", description: "<p>Build data processing tools.</p>", createdAt: Date.parse("2026-12-21T08:00:00Z"),
    hostedUrl: "https://jobs.lever.co/palantir/public-job",
    applyUrl: "https://jobs.lever.co/palantir/public-job/apply",
  };
  const workableJob = {
    title: "AI Engineer", url: "https://apply.workable.com/j/sample",
    application_url: "https://apply.workable.com/j/sample/apply",
    telecommuting: true, description: "Work remotely from India. Build Python services.",
    published_on: "2026-12-22", locations: [{ city: "Bengaluru", country: "India" }, { country: "United Kingdom", hidden: true }],
  };
  const smartJob = {
    id: "744000123456", name: "Forward Deployed Engineer", visibility: "PUBLIC",
    jobAd: { sections: { jobDescription: { text: "Deploy services." }, qualifications: { text: "Python is required." } } },
    location: { city: "Bengaluru", country: "in", hybrid: true }, releasedDate: "2026-12-22T08:00:00Z",
  };
  let linearUnavailable = false;
  const fetchMock = vi.fn(async (url: URL, options?: RequestInit) => {
    if (url.hostname === "api.ashbyhq.com" && url.pathname.endsWith("/linear")) {
      if (linearUnavailable) return new Response(null, { status: 503 });
      if (new Headers(options?.headers).get("If-None-Match") === '"linear-v1"') {
        return new Response(null, { status: 304 });
      }
      return Response.json({ jobs: [
        ashbyJob,
        { ...ashbyJob, isListed: false, jobUrl: "https://jobs.ashbyhq.com/linear/unlisted" },
      ] }, { headers: { ETag: '"linear-v1"' } });
    }
    if (url.hostname === "api.lever.co") return Response.json(url.pathname.endsWith("/palantir") ? [leverJob] : []);
    if (url.hostname === "apply.workable.com" && url.pathname.endsWith("/cloudfactory")) return Response.json({ jobs: [workableJob] });
    if (url.hostname === "api.smartrecruiters.com") {
      const content = url.pathname.includes("/Freshworks/") ? [smartJob, { ...smartJob, id: "744000123457", visibility: "INTERNAL" }] : [];
      return Response.json({ content, totalFound: content.length });
    }
    return Response.json({ jobs: [] });
  });
  vi.stubGlobal("fetch", fetchMock);

  const [result, concurrent] = await Promise.all([
    discoverJobs("", [], "India", [], true),
    discoverJobs("", [], "India", [], true),
  ]);
  expect(concurrent).toEqual(result);

  expect(result.sources).toEqual(["Employer career sites"]);
  expect(result.unavailable).toEqual([]);
  expect(result.employers).toEqual({ read: 7, total: 7, loading: false });
  const listed = result.jobs.map(openDescription);
  expect(listed).toEqual(expect.arrayContaining([
    expect.objectContaining({
      title: ashbyJob.title, workplaceType: "Hybrid", applyUrl: ashbyJob.applyUrl,
      publishedAt: Date.parse(ashbyJob.publishedAt), locations: ["London, United Kingdom"],
      annualSalaries: [{ currency: "GBP", minimum: 80000, maximum: 100000 }],
      skills: ["Python"],
    }),
    expect.objectContaining({
      title: leverJob.text, workplaceType: "On-site", applyUrl: leverJob.applyUrl,
      publishedAt: leverJob.createdAt, description: "Build data processing tools.",
    }),
    expect.objectContaining({
      title: workableJob.title, workplaceType: "Remote", applyUrl: workableJob.application_url,
      platform: "Workable", locations: ["Bengaluru, India"], remoteEligibility: { countries: ["IN"], worldwide: false, excludes: [] },
    }),
    expect.objectContaining({
      title: smartJob.name, requiredSkills: ["Python"], workplaceType: "Hybrid", platform: "SmartRecruiters", locations: ["Bengaluru, India"],
      applyUrl: `https://jobs.smartrecruiters.com/Freshworks/${smartJob.id}`,
    }),
  ]));
  expect(fetchMock.mock.calls.every(([url]) => [
    "api.ashbyhq.com", "api.lever.co", "boards-api.greenhouse.io", "api.smartrecruiters.com", "apply.workable.com",
  ].includes(url.hostname))).toBe(true);
  expect(listed).toHaveLength(4);
  const requests = fetchMock.mock.calls.length;
  await resetEmployerJobs();
  expect((await discoverJobs("", [], "India", [], true)).jobs).toEqual(result.jobs);
  await discoverJobs("", [], "India", [], true);
  expect(fetchMock).toHaveBeenCalledTimes(requests);

  // An unchanged page is confirmed without being read again.
  vi.setSystemTime(Date.now() + day);
  await refreshEmployerJobs();
  expect((await discoverJobs("", [], "India", [], true)).jobs).toEqual(result.jobs);
  expect(fetchMock.mock.calls.length).toBeGreaterThan(requests);
  expect(fetchMock.mock.calls.some(([url, options]) =>
    url.pathname.endsWith("/linear") && new Headers(options?.headers).has("If-None-Match"),
  )).toBe(true);

  // Jobs stay for a while when a page does not answer, and go once they can no longer be confirmed.
  linearUnavailable = true;
  vi.setSystemTime(Date.now() + day);
  await refreshEmployerJobs();
  expect((await discoverJobs("", [], "India", [], true)).jobs).toEqual(result.jobs);
  vi.setSystemTime(Date.now() + day + 1);
  expect((await discoverJobs("", [], "India", [], true)).jobs.some(({ board }) => board === "Linear")).toBe(false);
});

it("drops a job that its employer took down, and says which saved jobs are closed", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const post = (id: number) => ({
    id, title: `Engineer ${id}`, location: { name: "Bengaluru" }, absolute_url: `https://job-boards.greenhouse.io/groww/jobs/${id}`, content: "",
  });
  let open = [post(1), post(2)];
  let gone = false;
  vi.stubGlobal("fetch", vi.fn(async (url: URL) => {
    if (url.pathname.includes("/groww/")) return gone ? new Response(null, { status: 404 }) : Response.json({ jobs: open });
    return new Response(null, { status: 503 });
  }));
  const search = async () => (await discoverJobs("", [], "India", [], true)).jobs.map(({ title }) => title);
  const saved = [1, 2].map((id) => ({ id: `https://job-boards.greenhouse.io/groww/jobs/${id}`, board: "Groww" }));
  const elsewhere = [{ id: "https://jobs.ashbyhq.com/linear/x", board: "Linear" }, { id: "https://example.com/1", board: "Unknown" }];
  expect(await search()).toEqual(["Engineer 1", "Engineer 2"]);
  expect(await findClosedJobs([...saved, ...elsewhere])).toEqual([]);

  open = [post(2)];
  vi.setSystemTime(Date.now() + day);
  await refreshEmployerJobs();
  expect(await search()).toEqual(["Engineer 2"]);
  expect(await findClosedJobs([...saved, ...elsewhere])).toEqual([saved[0].id]);

  gone = true;
  vi.setSystemTime(Date.now() + day);
  await refreshEmployerJobs();
  expect(await findClosedJobs(saved)).toEqual(saved.map(({ id }) => id));
});

it("imports opted-in India searches through SerpApi and reuses LinkedIn results for an hour", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubEnv("SERPAPI_API_KEY", "test-key");
  const linkedInRequests: URL[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: URL) => {
    if (url.hostname === "serpapi.com") {
      linkedInRequests.push(url);
      return Response.json({ search_metadata: { status: "Success" }, jobs_results: [
        { job_id: "123", title: "AI Engineer", company_name: "Example Labs",
          location: "Bengaluru, India", posted_date: "2026-12-22",
          link: "https://in.linkedin.com/jobs/view/ai-engineer-123" },
        { job_id: "124", title: "Invalid link", company_name: "Example",
          link: "https://example.com/jobs/view/invalid-link-124" },
      ] });
    }
    if (url.hostname === "api.smartrecruiters.com") return Response.json({ content: [], totalFound: 0 });
    if (url.hostname === "api.lever.co") return Response.json([]);
    if (url.hostname === "www.arbeitnow.com") return Response.json({ data: [], links: { next: null } });
    return Response.json({ jobs: [], totalCount: 0, limit: 20, nextCursor: null });
  }));
  const search = (enabled: boolean) => discoverJobs("", ["India", "Remote"], "India", ["AI engineer", "forward deployed engineer"], false, false, enabled);
  await search(false);
  expect(linkedInRequests).toHaveLength(0);
  const first = await search(true);
  expect(first.jobs.filter((job) => job.source === "LinkedIn")).toEqual([expect.objectContaining({
    id: "https://www.linkedin.com/jobs/view/123", title: "AI Engineer", board: "Example Labs",
    locations: ["Bengaluru, India"], publishedAt: Date.parse("2026-12-22"),
  })]);
  expect(linkedInRequests[0].searchParams.get("engine")).toBe("linkedin_jobs");
  expect(linkedInRequests[0].searchParams.get("location")).toBe("India");
  expect(linkedInRequests[0].searchParams.get("date_posted")).toBe("past_week");
  expect(linkedInRequests[0].searchParams.get("q")).toBe('"AI engineer" OR "forward deployed engineer"');
  vi.setSystemTime(Date.now() + 20_000);
  await search(true);
  expect(linkedInRequests).toHaveLength(1);
  vi.setSystemTime(Date.now() + 60 * 60_000);
  await search(true);
  expect(linkedInRequests).toHaveLength(2);
});

it("keeps jobs that an employer lists on its own site, with readable text", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 86_400_000 });
  const jobs = [1, 2].map((id) => ({
    id, title: "R&amp;D Engineer", location: { name: "Bengaluru, India" },
    absolute_url: `https://stripe.com/jobs/search?gh_jid=${id}`,
    content: "&lt;p&gt;We&amp;rsquo;re hiring &amp;amp; growing.&amp;nbsp;Join us&lt;/p&gt;",
  }));
  vi.stubGlobal("fetch", vi.fn(async (url: URL) => {
    if (url.hostname === "api.lever.co") return Response.json([]);
    if (url.hostname === "api.smartrecruiters.com") return Response.json({ content: [], totalFound: 0 });
    return Response.json({ jobs: url.pathname.includes("/stripe/") ? jobs : [] });
  }));
  const result = await discoverJobs("", [], "India", [], true);
  expect(result.jobs.map(openDescription).map(({ id, title, description, applyUrl }) => ({ id, title, description, applyUrl }))).toEqual([1, 2].map((id) => ({
    id: `https://job-boards.greenhouse.io/stripe/jobs/${id}`, title: "R&D Engineer",
    description: "We’re hiring & growing. Join us", applyUrl: `https://stripe.com/jobs/search?gh_jid=${id}`,
  })));
});


it("links to the specific role when a feed supplies a generic board URL, and keeps employer-owned applications", async () => {
  vi.stubGlobal("fetch", vi.fn(async (url: URL) => {
    if (url.hostname === "api.ashbyhq.com" && url.pathname.endsWith("/linear")) return Response.json({ jobs: [{
      title: "Design Engineer", isListed: true, jobUrl: "https://jobs.ashbyhq.com/linear/role-1",
      applyUrl: "https://example.com/jobs/design-engineer/apply",
    }] });
    if (url.hostname === "api.lever.co") return Response.json([{
      text: "Product Engineer", hostedUrl: "https://jobs.lever.co/palantir/role-2",
      applyUrl: "https://jobs.lever.co/palantir",
    }]);
    if (url.hostname === "boards-api.greenhouse.io" && url.pathname.includes("/groww/")) return Response.json({ jobs: [
      { id: 3, title: "ML Engineer", absolute_url: "https://job-boards.greenhouse.io/groww/jobs/3?gh_src=source" },
      { id: 4, title: "Data Engineer", absolute_url: "https://example.com/company/careers" },
    ] });
    if (url.hostname === "api.smartrecruiters.com") return Response.json({ content: [], totalFound: 0 });
    return Response.json({ jobs: [] });
  }));
  const result = await discoverJobs("", [], "India", [], true);
  expect(Object.fromEntries(result.jobs.map(({ title, applyUrl }) => [title, applyUrl]))).toEqual({
    "Design Engineer": "https://example.com/jobs/design-engineer/apply",
    "Product Engineer": "https://jobs.lever.co/palantir/role-2/apply",
    "ML Engineer": "https://job-boards.greenhouse.io/groww/jobs/3?gh_src=source#application-form",
    "Data Engineer": "https://job-boards.greenhouse.io/groww/jobs/4#application-form",
  });
});
