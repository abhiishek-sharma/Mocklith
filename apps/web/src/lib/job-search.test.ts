import profiles from "./fit-profiles.json";
import { describe, expect, it } from "vitest";
import { remoteEligibility, remoteMarket } from "./job-eligibility";
import { buildJobFitProfile, hasAIDuties } from "./job-fit";
import { jobRoleQueries, addJobLocation, compareJobListings, defaultJobSearchFilters, getMinimumYears, matchesJobFilters, mergePlaces, rankJob, restoreJobFilters, type JobPosting } from "./job-search";

const job: JobPosting = {
  id: "example",
  title: "Backend engineer",
  board: "example",
  locations: ["Indianapolis, Indiana, United States", "Bengaluru, India"],
  workplaceType: "Remote",
  remoteEligibility: remoteEligibility("Work remotely from India."),
  minimumYears: 3,
  annualSalaries: [{ currency: "INR", minimum: 900000, maximum: 1200000 }],
  jobUrl: "https://jobs.ashbyhq.com/example/id",
  applyUrl: "https://jobs.ashbyhq.com/example/id/application",
};

describe("job search filters", () => {
  it("allows browsing across markets until the candidate specifies where they work", () => {
    const remote = { ...defaultJobSearchFilters, locations: ["Remote"] };
    expect(defaultJobSearchFilters.workFromCountry).toBeUndefined();
    expect(matchesJobFilters(job, remote)).toBe(true);
    expect(matchesJobFilters(job, { ...remote, workFromCountry: "Canada" })).toBe(false);
    expect(matchesJobFilters(job, { ...remote, workFromCountry: "India" })).toBe(true);
  });

  it("finds junior AI titles and related technical postings with the reported three filters", () => {
    const now = Date.parse("2026-12-28T12:00:00Z");
    const filters = { ...defaultJobSearchFilters, roles: ["ai"], experience: "3", postedWithinDays: 7 } as const;
    const listing = { ...job, publishedAt: now - 86_400_000 };
    const matches = (title: string, skills: string[] = [], aiDuties = false) =>
      matchesJobFilters({ ...listing, title, skills, aiDuties }, { ...filters, roles: [...filters.roles] }, now);
    expect(matches("AI Research Associate Intern")).toBe(true);
    expect(matches("Gen-AI Intern")).toBe(true);
    expect(matches("Computer Vision Engineer")).toBe(true);
    expect(matches("Software Engineer", [], hasAIDuties("Responsibilities\nBuild and deploy LLMs for the product."))).toBe(true);
    expect(matches("Software Engineer", ["LLMs", "RAG"], hasAIDuties("About us\nWe build LLMs and machine learning tools."))).toBe(false);
    expect(matches("Sr. Threat Researcher", ["LLMs", "RAG"])).toBe(false);
    expect(matches("Chemical Engineer, AI Expert", ["LLMs"])).toBe(false);
    expect(matches("Software Engineer", ["Python", "LLMs"])).toBe(false);
    expect(matches("Account Executive, AI", ["LLMs", "RAG"])).toBe(false);
    expect(matchesJobFilters({ ...listing, title: "AI Research Intern", publishedAt: undefined }, { ...filters, roles: ["ai"] }, now)).toBe(false);
    expect(matchesJobFilters({ ...listing, title: "Computer Vision Engineer", minimumYears: 5 }, { ...filters, roles: ["ai"] }, now)).toBe(false);
  });

  it("finds adjacent AI and deployment titles without showing unrelated or geographically restricted roles", () => {
    const resumeFit = buildJobFitProfile("Software Engineer. Built Python LLM workflows, model evaluation, and post-training pipelines.");
    const filters = { ...defaultJobSearchFilters, workFromCountry: "India", resumeFit, appliedAI: true, locations: ["India", "Remote"] };
    const fde = { ...job, title: "Forward-Deployed Software Engineer", locations: ["London, United Kingdom"] };
    const solutions = { ...job, title: "Solutions Architect", workplaceType: "Hybrid", skills: ["LLMs", "RAG"] };
    expect(matchesJobFilters(fde, filters)).toBe(true);
    expect(matchesJobFilters(solutions, filters)).toBe(true);
    expect(matchesJobFilters({ ...fde, locations: ["Bengaluru, India"], remoteEligibility: remoteEligibility("Remote: UK only.") }, filters)).toBe(false);
    expect(matchesJobFilters({ ...job, title: "Enterprise Sales Executive, AI" }, filters)).toBe(false);
    expect(matchesJobFilters({ ...solutions, locations: ["New Delhi"], title: "Data Scientist, Evaluations" }, filters)).toBe(true);
    expect(matchesJobFilters({ ...solutions, title: "Strategic Deployment Engineer", skills: ["AI agents"] }, filters)).toBe(true);
    expect(matchesJobFilters({ ...solutions, skills: ["SQL"] }, filters)).toBe(false);
    expect(rankJob(fde, undefined, true).fitScore).toBeGreaterThan(rankJob(solutions, undefined, true).fitScore ?? 0);
  });

  it("combines employer source, work mode, and known publication date with remote eligibility", () => {
    const now = Date.parse("2026-12-22T11:00:00Z");
    const listing = { ...job, source: "Employer career sites", publishedAt: now - 3_600_000 };
    const filters = { ...defaultJobSearchFilters, workFromCountry: "India", employerOnly: true, workplace: "Remote", postedWithinDays: 1 } as const;
    expect(matchesJobFilters(listing, filters, now)).toBe(true);
    for (const change of [
      { publishedAt: undefined },
      { publishedAt: now - 90_000_000 },
      { source: "Arbeitnow" },
      { workplaceType: "Hybrid" },
      { remoteEligibility: remoteEligibility("Remote: UK only.") },
    ]) {
      expect(matchesJobFilters({ ...listing, ...change }, filters, now)).toBe(false);
    }
  });

  it("separates where a job is listed from where someone can work remotely", () => {
    const filters = { ...defaultJobSearchFilters, workFromCountry: "India", locations: ["UK remote", "Japan remote"] };
    const london = { ...job, locations: ["London, UK"] };
    expect(remoteMarket("remote Japan")).toBe("Japan");
    expect(matchesJobFilters(london, filters)).toBe(true);
    expect(matchesJobFilters({ ...london, locations: ["Tokyo, Japan"] }, filters)).toBe(true);
    expect(matchesJobFilters({ ...london, locations: ["Bengaluru, India"] }, filters)).toBe(false);
    expect(matchesJobFilters({ ...london, workplaceType: "Hybrid" }, filters)).toBe(false);
    expect(matchesJobFilters({ ...london, remoteEligibility: undefined }, filters)).toBe(false);
    for (const description of [
      "Work from anywhere in the UK.",
      "Remote worldwide. Candidates must be based in the United Kingdom.",
      "Remote worldwide. Applicants must have the right to work in the UK.",
      "Remote worldwide, excluding India.",
    ]) {
      expect(matchesJobFilters({ ...london, remoteEligibility: remoteEligibility(description) }, filters)).toBe(false);
    }
    expect(matchesJobFilters({ ...london, remoteEligibility: remoteEligibility("Remote worldwide.") }, filters)).toBe(true);
    expect(matchesJobFilters({ ...london, remoteEligibility: remoteEligibility("", ["IN"]) }, filters)).toBe(true);
    expect(matchesJobFilters({ ...london, remoteEligibility: remoteEligibility("Remote: Canada") }, { ...filters, workFromCountry: "Canada" })).toBe(true);
  });

  it("requires resume relevance and ranks stronger skill overlap first", () => {
    const resumeFit = buildJobFitProfile("Backend Engineer. Built Python services with FastAPI and PostgreSQL.");
    const filters = { ...defaultJobSearchFilters, resumeFit, locations: ["Bengaluru"] };
    const best = { ...job, id: "best", skills: ["Python", "FastAPI", "PostgreSQL"], publishedAt: 1 };
    const second = { ...job, id: "second", skills: ["Python"], publishedAt: 2 };
    expect(matchesJobFilters(best, filters)).toBe(true);
    expect(matchesJobFilters({ ...best, title: "Account Executive" }, filters)).toBe(false);
    expect(matchesJobFilters({ ...best, skills: ["Java", "Ruby", "Kubernetes"] }, filters)).toBe(false);
    expect([second, best].map((item) => rankJob(item, resumeFit)).sort(compareJobListings).map(({ id }) => id))
      .toEqual(["best", "second"]);
  });
  it("does not confuse a partial country name or combine distinct locations", () => {
    const filters = { ...defaultJobSearchFilters, locations: ["India"] };
    expect(matchesJobFilters(job, filters)).toBe(true);
    expect(matchesJobFilters({ ...job, locations: job.locations.slice(0, 1) }, filters)).toBe(false);
    expect(matchesJobFilters(job, { ...filters, locations: ["Indiana Bengaluru"] })).toBe(false);
    expect(matchesJobFilters(job, { ...filters, locations: ["remote India"] })).toBe(true);
    expect(matchesJobFilters(job, { ...filters, locations: ["USA"] })).toBe(true);
    expect(matchesJobFilters(job, { ...filters, locations: ["Bangalore"] })).toBe(true);
    expect(matchesJobFilters({ ...job, locations: ["Gurgaon, India"] }, { ...filters, locations: ["Gurugram"] })).toBe(true);
  });

  it("matches any selected place and shows a job listed once per city once", () => {
    const london = { ...job, id: "london", locations: ["London, United Kingdom"] };
    const pune = { ...job, id: "pune", locations: ["Pune, India"] };
    const filters = { ...defaultJobSearchFilters, locations: ["India", "London"] };
    expect(matchesJobFilters(london, filters)).toBe(true);
    expect(matchesJobFilters(london, { ...filters, locations: ["India"] })).toBe(false);
    expect(mergePlaces([pune, london, { ...pune, id: "other", title: "Data engineer" }]).map(({ id, locations }) => [id, locations])).toEqual([
      ["pune", ["Pune, India", "London, United Kingdom"]], ["other", ["Pune, India"]],
    ]);
  });

  it("searches the title, company and skills, and filters by kind of work", () => {
    const listed = { ...job, board: "Groww", skills: ["Kubernetes"] };
    const find = (keywords: string) => matchesJobFilters(listed, { ...defaultJobSearchFilters, keywords });
    expect([find("groww"), find("kubernetes backend"), find("groww designer")]).toEqual([true, true, false]);
    expect(matchesJobFilters(listed, { ...defaultJobSearchFilters, roles: ["software"] })).toBe(true);
    expect(matchesJobFilters(listed, { ...defaultJobSearchFilters, roles: ["sales"] })).toBe(false);
  });

  it("judges experience by the title when the posting states no years", () => {
    const fits = (title: string, experience: string) =>
      matchesJobFilters({ ...job, title, minimumYears: null }, { ...defaultJobSearchFilters, experience });
    expect([fits("Software Engineer Intern", "0"), fits("Senior Engineer", "1"), fits("Staff Engineer", "5"), fits("Product Manager", "1")])
      .toEqual([true, false, false, true]);
  });

  it("restores existing single-location settings and leaves role search optional", () => {
    expect(restoreJobFilters({ location: "India" }).locations).toEqual(["India"]);
    expect(addJobLocation(["India"], " india ")).toEqual(["India"]);
    expect(matchesJobFilters(job, defaultJobSearchFilters)).toBe(true);
    expect(matchesJobFilters(job, { ...defaultJobSearchFilters, keywords: "Backend Engineer" })).toBe(true);
    expect(matchesJobFilters(job, { ...defaultJobSearchFilters, keywords: "Sales" })).toBe(false);
  });

  it("checks stated years and lets the candidate choose whether to include unclear postings", () => {
    const filters = { ...defaultJobSearchFilters, experience: "2" };
    expect(matchesJobFilters(job, filters)).toBe(false);
    expect(matchesJobFilters({ ...job, minimumYears: null }, filters)).toBe(true);
    expect(matchesJobFilters({ ...job, minimumYears: null }, { ...filters, includeUnknownExperience: false })).toBe(false);
    expect(getMinimumYears("At least 3 years of software engineering experience.")).toBe(3);
    expect(getMinimumYears("We have worked in this market for 6 years.")).toBeNull();
  });

  it("compares the annual range only in the selected currency", () => {
    const filters = { ...defaultJobSearchFilters, salary: "1100000", currency: "INR" };
    expect(matchesJobFilters(job, filters)).toBe(true);
    expect(matchesJobFilters(job, { ...filters, currency: "USD" })).toBe(false);
    expect(matchesJobFilters(job, { ...filters, salary: "1300000" })).toBe(false);
    expect(matchesJobFilters({ ...job, annualSalaries: [] }, filters)).toBe(false);
    expect(matchesJobFilters({ ...job, annualSalaries: [] }, defaultJobSearchFilters)).toBe(true);
  });

  it("finds the same role and place however an employer writes them", () => {
    const find = (keywords: string, title: string) => matchesJobFilters({ ...job, title }, { ...defaultJobSearchFilters, keywords });
    expect(find("backend engineers", "Senior Back-End Engineer")).toBe(true);
    expect(find("ML engineer", "Machine Learning Engineer")).toBe(true);
    expect(find("full stack developer", "Fullstack Developer")).toBe(true);
    expect(find("backend engineer", "Frontend Engineer")).toBe(false);

    const near = (place: string, listed: string) =>
      matchesJobFilters({ ...job, workplaceType: "", locations: [listed] }, { ...defaultJobSearchFilters, locations: [place] });
    for (const listed of ["Noida, Uttar Pradesh", "Gurgaon", "New Delhi, India", "Delhi NCR"]) expect(near("Delhi NCR", listed)).toBe(true);
    expect(near("Delhi NCR", "Mumbai, India")).toBe(false);
    expect(near("India", "Jaipur")).toBe(true);
    expect(near("India", "Bengaluru, IN")).toBe(true);
    expect(near("India", "Fort Wayne, IN")).toBe(false);
    expect(near("Canada", "San Francisco, CA")).toBe(false);
  });

  it("reads a range of years as its lower end", () => {
    expect(getMinimumYears("3–5 years of experience in Python")).toBe(3);
    expect(getMinimumYears("Data Scientist – 6 years of experience")).toBe(6);
    expect(getMinimumYears("2 - 6 years of experience")).toBe(2);
    expect(getMinimumYears("At least 2.5 years of hands-on experience.")).toBe(3);
    expect(getMinimumYears("Experience: 2 to 4 yrs")).toBe(2);
    expect(getMinimumYears("We have grown 3-5 years in a row")).toBeNull();
  });
});

it("keeps QA specialization when matching engineering roles", () => {
  const resumeFit = buildJobFitProfile("QA Engineer working with Selenium and Playwright");
  expect(jobRoleQueries({ roles: ["software"], resumeFit })).toContain("QA engineer");
  expect(matchesJobFilters({ ...job, title: "SDET", skills: ["Playwright"] },
    { ...defaultJobSearchFilters, resumeFit, roles: ["software"] })).toBe(true);
  expect(matchesJobFilters(job, { ...defaultJobSearchFilters, resumeFit })).toBe(false);
});

it("reproduces the profile inputs for the job-fit benchmark", () => {
  for (const { text, query, expandedQuery } of profiles) {
    const resumeFit = buildJobFitProfile(text);
    expect([...jobRoleQueries({ resumeFit }), ...resumeFit.skills].join(", ")).toBe(expandedQuery ?? query);
  }
});
