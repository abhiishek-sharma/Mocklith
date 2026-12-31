import { expect, it } from "vitest";
import { remoteEligibility } from "../job-eligibility";
import { jobRoleQueries } from "../job-search";
import { applicationKey, careerForm, destination, matchesPreferences, type Preferences } from "./matching";

const url = "https://jobs.lever.co/example/11111111-1111-4111-8111-111111111111/apply";
const prefs: Preferences = { roles: ["ai","software","science","data"], years: 3, country: "India", remote: true,
  keywords: ["Python", "data scientist"], locations: ["Noida"], sources: ["Career pages"] };
const job = { id: url, title: "Data Scientist", board: "Example", locations: ["Noida"], workplaceType: "Hybrid",
  minimumYears: 3, annualSalaries: [], jobUrl: url, applyUrl: url };

it("includes all chosen fields in searches and accepts alternative keywords and locations", () => {
  expect(jobRoleQueries({ roles: prefs.roles })).toHaveLength(4);
  expect(matchesPreferences(job, prefs)).toBe(true);
  expect(matchesPreferences({ ...job, title: "Python Engineer" }, prefs)).toBe(true);
  expect(matchesPreferences({ ...job, minimumYears: 4 }, prefs)).toBe(false);
  expect(matchesPreferences({ ...job, locations: ["Pune"] }, prefs)).toBe(false);
  const remote = { ...job, locations: ["Remote"], workplaceType: "Remote", remoteEligibility: remoteEligibility("Work remotely from India.") };
  expect(matchesPreferences(remote, prefs)).toBe(true);
  expect(matchesPreferences(remote, { ...prefs, remote: false })).toBe(false);
  expect(matchesPreferences(remote, { ...prefs, country: "Canada" })).toBe(false);
  expect(matchesPreferences(job, { ...prefs, locations: [] })).toBe(false);
});

it("limits automation to hosted listing paths and ignores tracking variants for retries", () => {
  expect(destination(url)).toBe("Career pages");
  expect(destination("https://job-boards.greenhouse.io/example/jobs/123")).toBe("Career pages");
  expect(destination(url.replace("lever.co", "ashbyhq.com").replace("/apply", "/application"))).toBe("Career pages");
  for (const link of [url.replace("https:", "http:"), url.replace(".co/", ".co.example/"), url.replace("jobs.", "user@jobs."), "https://www.naukri.com/login", "not a url"]) {
    expect(destination(link)).toBeUndefined();
  }
  expect(applicationKey({ ...job, applyUrl: url + "/?source=ref" })).toBe(applicationKey(job));
});

it("only upgrades recognized employer paths to hosted application forms", () => {
  for (const [listing, suffix] of [
    ["https://apply.workable.com/company/j/ABC123", "/apply/"],
    ["https://company.recruitee.com/o/software-engineer", "/c/new"],
    [url.slice(0,-6), "/apply"],
  ]) {
    const form = careerForm({...job, applyUrl: listing});
    expect(form.applyUrl).toBe(listing + suffix);
    expect(destination(form.applyUrl)).toBe("Career pages");
    expect(destination(form.applyUrl.replace(".com/", ".com.example/").replace(".co/", ".co.example/"))).toBeUndefined();
  }
  for (const link of ["https://www.hirist.com/login","https://www.iimjobs.com/j/no-id","https://www.hirist.com.example/j/title-123"]) {
    expect(destination(link)).toBeUndefined();
  }
});
