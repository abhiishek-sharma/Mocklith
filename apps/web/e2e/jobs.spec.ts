import { expect, test } from "@playwright/test";

const job = (id: number, title: string, board: string) => ({
  id: `https://job-boards.greenhouse.io/${board.toLowerCase()}/jobs/${id}`, title, board, source: "Employer career sites",
  locations: ["Bengaluru, India"], workplaceType: "Hybrid", minimumYears: 2, annualSalaries: [], publishedAt: Date.now() - 86_400_000,
  description: "Build payment services in Python.", skills: ["Python"],
  jobUrl: `https://job-boards.greenhouse.io/${board.toLowerCase()}/jobs/${id}`, applyUrl: `https://job-boards.greenhouse.io/${board.toLowerCase()}/jobs/${id}`,
});

test("find a job, save it, and see when it closes", async ({ page }) => {
  const jobs = [job(1, "Backend Engineer", "Groww"), job(2, "Data Scientist", "Razorpay")];
  const searches: { filters: { keywords: string; roles?: string[]; experience: string } }[] = [];
  let closed: string[] = [];
  await page.route("**/health", (route) => route.fulfill({ json: { status: "ok", dependencies: { database: "ok", code_runner: "ok" } } }));
  await page.route("**/api/jobs/watch", (route) => route.fulfill({ json: { settings: null, latest: null, nextCheckAt: null, error: null } }));
  await page.route("**/api/jobs", (route) => {
    const request = route.request();
    if (request.method() === "PUT") return route.fulfill({ json: { closed } });
    const search = request.postDataJSON();
    searches.push(search);
    const found = jobs.filter(({ title }) => !search.filters.roles || title.startsWith("Data"));
    return route.fulfill({ json: {
      jobs: found, total: found.length, sources: ["Employer career sites"], unavailable: [], employers: { read: 420, total: 490, loading: false },
    } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/jobs");
  await expect(page.getByRole("heading", { name: "2 jobs" })).toBeVisible();
  await expect(page.getByText("From 420 company career pages")).toBeVisible();

  await page.getByLabel("Kind of work").selectOption("data");
  await expect(page.getByRole("heading", { name: "1 job", exact: true })).toBeVisible();
  await page.getByLabel("Experience", { exact: true }).selectOption("3");
  await page.getByLabel("Job title, skill or company").fill("payments");
  await page.keyboard.press("Enter");
  await expect.poll(() => searches.at(-1)?.filters).toMatchObject({ keywords: "payments", roles: ["data"], experience: "3" });
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.getByRole("heading", { name: "2 jobs" })).toBeVisible();

  await page.getByRole("button", { name: "Save Backend Engineer" }).click();
  await expect(page.getByRole("button", { name: "Saved: Backend Engineer" })).toBeDisabled();
  closed = [jobs[0].id];
  await page.getByRole("button", { name: /^Saved\s*1$/ }).click();
  await expect(page.getByText("1 saved job has closed.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Apply/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Remove it" }).click();
  await expect(page.getByText("No saved jobs yet")).toBeVisible();

  await page.getByRole("button", { name: "Find jobs" }).first().click();
  await page.getByText("Details").first().click();
  await page.getByRole("button", { name: "Practice an interview for this job" }).click();
  await expect(page).toHaveURL(/\/interview\/new$/);
  await page.getByLabel("Saved job descriptions").selectOption({ label: "Backend Engineer · Groww" });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});
