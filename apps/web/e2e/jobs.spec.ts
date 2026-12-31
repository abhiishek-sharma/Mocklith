import { expect, test } from "@playwright/test";

const job = (id: number, title: string, board: string) => ({
  id: `https://job-boards.greenhouse.io/${board.toLowerCase()}/jobs/${id}`, title, board, source: "Employer career sites",
  locations: ["Bengaluru, India"], workplaceType: "Hybrid", minimumYears: 2, annualSalaries: [], publishedAt: Date.now() - 86_400_000,
  description: "Build payment services in Python.", skills: ["Python"],
  jobUrl: `https://job-boards.greenhouse.io/${board.toLowerCase()}/jobs/${id}`, applyUrl: `https://job-boards.greenhouse.io/${board.toLowerCase()}/jobs/${id}`,
});

test("find a job, save it, and see when it closes", async ({ page }) => {
  const jobs = [job(1, "Backend Engineer", "Groww"),
    { ...job(2, "Data Scientist", "Razorpay"), publishedAt: undefined, firstSeenAt: Date.now() }];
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
  await expect(page.getByRole("heading", { name: "2 matching jobs" })).toBeVisible();
  await expect(page.getByText("From 420 company career pages, refreshed daily.")).toBeVisible();
  await expect(page.getByText(/^First indexed /)).toBeVisible();
  await expect(page.getByRole("link", { name: "Apply for Backend Engineer at Groww" })).toHaveAttribute("href", jobs[0].applyUrl);

  expect(searches.at(-1)?.filters).toMatchObject({ locations: [], currency: "" });
  expect(searches.at(-1)?.filters).not.toHaveProperty("workFromCountry");
  const more = page.getByRole("button", { name: /^More filters/ });
  await more.click();
  const country = page.getByLabel(/Country you work from/);
  const pay = page.getByLabel("Lowest yearly pay", { exact: true });
  await expect(country).toHaveValue("");
  await expect(pay).toBeDisabled();
  await country.fill("Canada");
  await page.getByLabel("Currency").selectOption("CAD");
  await pay.fill("70000");
  await expect.poll(() => searches.at(-1)?.filters).toMatchObject({ workFromCountry: "Canada", currency: "CAD", salary: "70000" });
  await page.reload();
  await more.click();
  await expect(country).toHaveValue("Canada");
  await expect(pay).toHaveValue("70000");
  await expect(page.getByLabel("Currency")).toHaveValue("CAD");
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(country).toHaveValue("");
  await expect(page.getByLabel("Currency")).toHaveValue("");
  await expect(pay).toBeDisabled();
  await more.click();

  const roles = page.getByRole("group", { name: "Browse by role" });
  for (const role of ["AI & ML", "Engineering", "Data Science", "Data"]) {
    await roles.getByRole("button", { name: role, exact: true }).click();
  }
  await expect.poll(() => searches.at(-1)?.filters.roles).toEqual(["ai", "software", "science", "data"]);
  await page.reload();
  await expect(roles.getByRole("button", { name: "AI & ML" })).toHaveAttribute("aria-pressed", "true");
  await page.getByText("4 roles", { exact: true }).click();
  for (const role of ["AI & ML", "Engineering", "Data Science"]) {
    await page.getByRole("checkbox", { name: role, exact: true }).uncheck();
  }
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "1 matching job", exact: true })).toBeVisible();
  await page.getByLabel("Experience", { exact: true }).selectOption("3");
  await page.getByLabel("Job title, skill or company").fill("payments");
  await page.keyboard.press("Enter");
  await expect.poll(() => searches.at(-1)?.filters).toMatchObject({ keywords: "payments", roles: ["data"], experience: "3" });
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.getByRole("heading", { name: "2 matching jobs" })).toBeVisible();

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
  await expect(page).toHaveURL(/\/practice$/);
  await expect(page.getByLabel("Job Description Text")).toHaveValue(/Backend Engineer/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
});

test("daily fit, exact resume bullets and manual job outcomes", async ({ page }) => {
  const role = { ...job(3, "Backend Engineer", "Testlabs"), matchedSkills: ["Python", "SQL"],
    assessment: { method: "Semantic", label: "Strong fit", reason: "Role and skills align with your profile." } };
  await page.route("**/api/jobs", route => route.fulfill({ json: { jobs: [role], total: 1, sources: ["Employer career sites"], unavailable: [] } }));
  let settings: unknown = null;
  await page.route("**/api/jobs/watch", route => {
    if (route.request().method() === "PUT") settings = route.request().postDataJSON();
    return route.fulfill({ json: { settings, latest: settings ? { jobs: [role], sources: [], unavailable: [], checkedAt: new Date().toISOString() } : null } });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/jobs");
  await page.getByRole("button", { name: /^Daily shortlist/ }).click();
  await page.locator('input[type=file]').first().setInputFiles({ name: "profile.txt", mimeType: "text/plain",
    buffer: Buffer.from("Backend engineer\n- Designed Figma prototypes.\n- Built Python services with SQL.") });
  await expect(page.getByText(/Detected skills/)).toBeVisible();
  await page.getByLabel("Required keywords").fill("Python");
  await expect(page.getByLabel("Country you work from")).toHaveValue("");
  await page.getByLabel("Country you work from").fill("India");
  await page.getByLabel("Currency").selectOption("INR");
  await page.getByLabel(/Include configured/).check();
  await page.getByLabel(/Send role names/).check();
  await page.getByRole("button", { name: "Start daily shortlist" }).click();
  await expect(page.getByText("Strong fit")).toBeVisible();
  expect(settings).toMatchObject({ filters: { keywords: "Python", workFromCountry: "India", currency: "INR", shortlist: { morning: true, semantic: true, web: true } } });
  await page.getByText("Review tailored résumé bullets").click();
  const download = page.waitForEvent("download");
  await page.getByText("Download these exact lines").click();
  const stream = await (await download).createReadStream();
  let content = "";
  for await (const chunk of stream) content += chunk.toString();
  expect(content).toBe("• Built Python services with SQL.");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const full = page.waitForEvent("download");
  await page.getByText("Download full résumé").click();
  let resume = "";
  for await (const chunk of await (await full).createReadStream()) resume += chunk.toString();
  expect(resume).toBe("Backend engineer\n- Built Python services with SQL.\n- Designed Figma prototypes.");
  await page.getByRole("button", { name: /^Saved\s*$/ }).click();
  await page.getByLabel("Role title").fill("Data Scientist");
  await page.getByLabel("Company (optional)").fill("Testlabs");
  await page.getByLabel("Job link (optional)").fill("https://example.com/job/22");
  await page.getByLabel("Job description", { exact: true }).fill("Build data models.");
  await page.getByRole("button", { name: "Save target role" }).click();
  await expect(page.getByRole("link", { name: "Apply", exact: true })).toHaveAttribute("href", "https://example.com/job/22");
  await page.getByLabel("Status of Data Scientist").selectOption("interview");
  await expect(page.getByText("Data Science · 1 / 1")).toBeVisible();
  await page.getByLabel("Status of Data Scientist").selectOption("rejected");
  await expect(page.getByLabel("Status of Data Scientist")).toHaveValue("rejected");
  await expect(page.getByText("Data Science · 1 / 1")).toBeVisible();

});
