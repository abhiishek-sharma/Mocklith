import { expect, test } from "@playwright/test";

test("a new candidate can take a saved role through review and practice without a key", async ({ page }, info) => {
  const target = "Manage onboarding for enterprise customers and report renewal rates.";
  const resume = "I trained 30 new customers and monitored renewal rates each month.";
  await page.route("**/health", r => r.fulfill({ json: { status: "ok", dependencies: { database: "ok", code_runner: "ok" } } }));
  await page.route("**/api/jobs/watch", r => r.fulfill({ json: { settings: null, latest: null } }));
  await page.route("**/api/jobs", r => r.fulfill({ json: { jobs: [], total: 0, sources: [], unavailable: [], closed: [] } }));
  await page.route("**/api/v1/analysis/resume/review", r => {
    expect(r.request().postDataJSON()).toMatchObject({ provider_configs: [], resume_text: resume, job_description: target });
    return r.fulfill({ json: { edits: [{ section: "Experience", change: "Lead with customer onboarding.", reason: "The role emphasizes onboarding.", repository: "" }], latex: "resume" } });
  });
  await page.route("**/api/v1/analysis/jd", r => {
    expect(r.request().postDataJSON()).toMatchObject({ provider_configs: [], jd_text: target });
    return r.fulfill({ json: { analysis: { job_title: "Customer Success Manager", responsibilities: [], required_skills: [], preferred_skills: [], technical_competencies: [], tools_and_technologies: [], likely_interview_categories: ["behavioral"] } } });
  });
  await page.goto("/");
  await expect(page.getByText("Free early access", { exact: true })).toBeVisible();
  await page.screenshot({ path: info.outputPath("home.png") });
  for (const [name, path] of [["Find your role", "/jobs"], ["Check your resume", "/resume-review"], ["Practice with Quill", "/practice"], ["Find jobs", "/jobs"]]) {
    await page.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(path + "$"));
    await expect(page.locator("main")).not.toBeEmpty();
    await page.goBack();
  }
  await page.goto("/dashboard");
  const hub = page.getByRole("region", { name: "Your job search" });
  await expect(hub.getByText("0", { exact: true })).toHaveCount(4);
  for (const [name, path] of [["Find a role", "/jobs"], ["Check a resume", "/resume-review"], ["Mock interview", "/practice"]]) {
    await hub.getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(path + "$"));
    await expect(page.locator("main")).not.toBeEmpty();
    await page.goBack();
  }
  await hub.getByRole("link", { name: /Manage saved/ }).click();
  await page.getByLabel("Role title").fill("Customer Success Manager");
  await page.getByLabel("Job description", { exact: true }).fill(target);
  await page.getByRole("button", { name: "Save target role" }).click();
  await page.getByLabel("Status of Customer Success Manager").selectOption("interview");
  await page.getByRole("button", { name: "Review resume for this role" }).click();
  await expect(page.getByLabel(/Target job description/)).toHaveValue(target);
  await page.getByLabel("Resume text", { exact: true }).fill(resume);
  await page.getByRole("button", { name: "Review Resume" }).click();
  await expect(page.getByText("Lead with customer onboarding.")).toBeVisible();
  await page.getByRole("button", { name: "Practice this role" }).click();
  await expect(page.getByLabel("Job Description Text")).toHaveValue(target);
  await page.getByRole("button", { name: /Analyze JD & Continue/ }).click();
  await expect(page.getByLabel("Resume / Background Text")).toHaveValue(resume);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");
  await expect(hub.getByText("1", { exact: true })).toHaveCount(2);
  await expect(hub.getByText("0", { exact: true })).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.screenshot({ path: info.outputPath("dashboard.png") });
});
