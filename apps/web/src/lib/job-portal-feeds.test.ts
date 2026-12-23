import { afterEach, expect, it, vi } from "vitest";
import { canWorkRemotelyFrom } from "./job-eligibility";
import { loadJSearch, loadJoobleIndia, loadRemotive, loadRemoteOK, loadWeWorkRemotely, loadWorkingNomads, loadYouth4work, refreshJobPortal } from "./job-portal-feeds";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("reads the public remote feeds and preserves source links without assuming remote eligibility", async () => {
  const fetchMock = vi.fn(async (value: string | URL) => {
    const { hostname } = new URL(value);
    if (hostname === "weworkremotely.com") return new Response(
      "<rss><channel><item><title>ACME &amp; Co: Backend Engineer</title><region>Anywhere in the World</region>" +
      "<pubDate>Tue, 22 Dec 2026 04:09:26 +0000</pubDate><link>https://weworkremotely.com/remote-jobs/acme</link>" +
      "<description><![CDATA[<p>Build Python APIs.</p>]]></description></item></channel></rss>",
    );
    if (hostname === "remoteok.com") return Response.json([
      { legal: "Attribution" },
      { company: "ACME", position: "Engineer", url: "https://remoteok.com/remote-jobs/acme",
        location: "Canada", description: "Build testing tools." },
    ]);
    if (hostname === "www.workingnomads.com") return Response.json([
      { company_name: "ACME", title: "Engineer", url: "https://www.workingnomads.com/job/go/1/", location: "APAC" },
    ]);
    return Response.json({ jobs: [
      { company_name: "ACME", title: "Engineer", url: "https://remotive.com/remote-jobs/acme", candidate_required_location: "India" },
    ] });
  });
  vi.stubGlobal("fetch", fetchMock);

  const feeds = await Promise.all([loadWeWorkRemotely(), loadRemoteOK(), loadWorkingNomads(), loadRemotive()]);
  const [rss, remoteOK, nomads, remotive] = feeds.flatMap(({ jobs }) => jobs);
  expect(rss).toMatchObject({
    source: "We Work Remotely", board: "ACME & Co", title: "Backend Engineer", description: "Build Python APIs.",
    applyUrl: "https://weworkremotely.com/remote-jobs/acme", publishedAt: Date.parse("2026-12-22T04:09:26Z"),
  });
  expect(canWorkRemotelyFrom(rss.remoteEligibility, "India")).toBe(true);
  expect(canWorkRemotelyFrom(remoteOK.remoteEligibility, "India")).toBe(false);
  expect(canWorkRemotelyFrom(nomads.remoteEligibility, "India")).toBe(false);
  expect(canWorkRemotelyFrom(remotive.remoteEligibility, "India")).toBe(true);
});

it("keeps publication dates and publishers accurate for credentialed portals", async () => {
  vi.stubGlobal("fetch", vi.fn(async (value: string | URL) => {
    if (new URL(value).hostname === "in.jooble.org") return Response.json({ jobs: [
      { title: "Engineer", company: "ACME", location: "India", source: "Employer",
        link: "https://in.jooble.org/jdp/123", updated: "2026-12-22T04:00:00Z" },
    ] });
    return Response.json({ status: "OK", data: { jobs: [
      { job_title: "Engineer", employer_name: "ACME", job_location: "India", job_publisher: "Indeed",
        job_apply_link: "https://in.indeed.com/viewjob?jk=1", job_posted_at_datetime_utc: "2026-12-22T04:00:00Z" },
    ] } });
  }));

  const [jooble, jsearch] = await Promise.all([
    loadJoobleIndia("test-key", "AI engineer", "India"),
    loadJSearch("test-key", "AI engineer", "India", "in"),
  ]);
  expect(jooble.jobs[0]).toMatchObject({ source: "Jooble India", platform: "Employer" });
  expect(jooble.jobs[0]?.publishedAt).toBeUndefined();
  expect(jsearch.jobs[0]).toMatchObject({ source: "JSearch", platform: "Indeed", publishedAt: Date.parse("2026-12-22T04:00:00Z") });
  expect((await loadJSearch("test-key", "AI engineer", "India", "in", "Indeed")).jobs).toHaveLength(1);
  expect((await loadJSearch("test-key", "AI engineer", "India", "in", "Naukri")).jobs).toHaveLength(0);
});

it("preserves Youth4work's published India location, experience, and annual salary", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ results: [
    { title: "AI Engineer", company: "ACME", city: "Pune", posted: "2026-12-22",
      url: "https://www.cos.youth4work.com/acme/jobs/123", experienceYears: "3 - 5", salaryLakhsPerYear: "7.5-12" },
  ] })));
  const result = await loadYouth4work("AI engineer", "Pune");
  expect(result.jobs[0]).toMatchObject({
    source: "Youth4work", locations: ["Pune", "India"], minimumYears: 3,
    publishedAt: Date.parse("2026-12-22"), annualSalaries: [{ currency: "INR", minimum: 750000, maximum: 1200000 }],
  });
});

it("refreshes each portal independently and shares a single request inside its refresh interval", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const load = vi.fn(async () => ({ jobs: [], partial: false }));
  const check = () => Promise.all([
    refreshJobPortal("We Work Remotely", "", load),
    refreshJobPortal("Remotive", "", load),
  ]);
  const start = Date.now();
  await Promise.all([check(), check()]);
  expect(load).toHaveBeenCalledTimes(2);
  vi.setSystemTime(start + 5 * 60_000);
  await check();
  expect(load).toHaveBeenCalledTimes(3);
  vi.setSystemTime(start + 6 * 60 * 60_000);
  await check();
  expect(load).toHaveBeenCalledTimes(5);
});
