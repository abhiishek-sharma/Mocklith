import { expect, test } from "@playwright/test";

test("Granite stays visible with saved providers and can recover a missing capability", async ({ page }) => {
  await page.route("**/health", route => route.fulfill({ json: { status: "ok", dependencies: { database: "ok", code_runner: "ok" } } }));
  let available = false;
  await page.route("**/api/v1/interview/capabilities", route => route.fulfill({ json: { cloud_followups: available } }));
  await page.goto("/settings/providers");
  await page.getByLabel(/API Key/i).fill("sk-mock-setup-only");
  await page.getByRole("button", { name: /Save Configuration/i }).click();
  await expect(page.getByText(/Saved "OpenAI Primary" locally/i)).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/practice");
  const consent = page.getByRole("checkbox", { name: /Use Granite for follow-ups/ });
  await expect(consent).toBeDisabled();
  await expect(page.getByText(/Granite isn’t configured/)).toBeVisible();
  available = true;
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(consent).toBeEnabled();
  const saved = page.getByRole("link", { name: /AI provider OpenAI Primary/ });
  await expect(saved).toBeVisible();
  await consent.check();
  await expect(saved).toBeHidden();
  await consent.uncheck();
  await expect(saved).toBeVisible();
  await consent.check();
  const attempted: string[] = [];
  await page.route("**/api/v1/analysis/**", route => { attempted.push(route.request().url()); return route.abort(); });
  await page.getByLabel("Job Description Text").fill("Senior Python Engineer\nRequired skills: Python, SQL");
  await page.getByRole("button", { name: "Analyze JD & Continue" }).click();
  await expect(page.getByLabel("Target job title")).toHaveValue("Senior Python Engineer");
  await expect(consent).toBeInViewport();
  await page.getByLabel("Target job title").fill("Data Engineer");
  await page.getByLabel("Resume / Background Text").fill("Skills: Python, SQL\nI wrote data quality checks.");
  await page.getByRole("button", { name: "Review Analysis" }).click();
  await expect(page.getByText(/JD Analysis: Data Engineer/)).toBeVisible();
  await expect(page.getByText(/I wrote data quality checks/)).toBeVisible();
  expect(attempted).toEqual([]);
});

test("a first connection failure during planning safely retries without model credentials", async ({ page }) => {
  let calls = 0;
  await page.route("**/api/v1/interview/plan", route => {
    const payload = route.request().postDataJSON();
    expect(payload.instant_opening).toBe(true);
    expect(payload.provider_configs).toEqual([]);
    expect(payload.candidate_profile.skipped).toBe(true);
    if (++calls === 1) return route.abort();
    return route.fulfill({ json: { plan: {
      role_title: "Backend Engineer", interview_type: "technical",
      stages: [{ id: "s", title: "REST", category: "technical", competencies: ["REST"] }],
    } } });
  });
  await page.goto("/interview/new");
  await page.getByLabel("Job Description Text").fill("Backend Engineer\nBuild reliable APIs in Python.");
  await page.getByRole("button", { name: "Analyze JD & Continue" }).click();
  await page.getByRole("button", { name: "Skip Experience Submission" }).click();
  await page.getByRole("button", { name: "Configure Interview & Generate Plan" }).click();
  await expect(page.getByText(/Interview Plan: Backend Engineer/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Start Interview" })).toBeEnabled();
  expect(calls).toBe(2);
});
