import { expect, test } from "@playwright/test";

test("workspace navigation fits a phone and returns focus on Escape", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  const preview = page.getByRole("region", { name: "Product preview" });
  await expect(preview.getByRole("heading", { name: "Interview feedback" })).toBeVisible();
  await preview.getByRole("tab", { name: "Resume edit" }).click();
  await expect(preview.getByRole("heading", { name: "Suggested resume edit" })).toBeVisible();
  await expect(preview.getByText("Example GitHub evidence")).toBeVisible();

  await page.getByRole("link", { name: "Open Dashboard" }).click();
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
  const toggle = page.getByLabel("Settings and navigation");
  await toggle.click();
  const menu = page.getByRole("navigation", { name: "Workspace settings and pages" });
  await expect(menu).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Dashboard" })).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(toggle).toBeFocused();
  await toggle.click();
  await menu.getByRole("link", { name: "Resume review", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Resume Review", level: 1 })).toBeVisible();
  await expect(menu).toBeHidden();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("resume upload opens resume-only analysis and GitHub review exports both files", async ({ page }) => {
  const resumeText = "Built Event Relay, a FastAPI service for delivering events.";
  const repository = "candidate/event-relay";

  await page.route("**/api/v1/analysis/extract-document", (route) =>
    route.fulfill({ json: { source_type: "txt", text: resumeText } }),
  );
  await page.route("**/api/v1/analysis/resume", (route) => {
    const request = route.request().postDataJSON();
    expect(request.raw_text).toBe(resumeText);
    expect(request.jd_text).toBeUndefined();
    return route.fulfill({
      json: {
        analysis: { source: "resume", job_title: "Backend Engineer", technical_competencies: ["Event Relay"] },
        profile: { skills: ["FastAPI"], summary: resumeText },
      },
    });
  });
  await page.route("**/api/v1/analysis/github", (route) =>
    route.fulfill({
      json: {
        profile: { login: "candidate" },
        repositories: [{ history_complete: true, commits: [{ message: "Add retries" }] }],
        commit_count: 1,
        complete: true,
        warnings: [],
        review_evidence: [{ repository, authored_commits: 1 }],
      },
    }),
  );
  await page.route("**/api/v1/analysis/resume/review", (route) => {
    const request = route.request().postDataJSON();
    expect(request.resume_text).toBe(resumeText);
    expect(request.evidence).toEqual([{ repository, authored_commits: 1 }]);
    expect(request.token).toBeUndefined();
    return route.fulfill({
      json: {
        edits: [{ section: "Projects", change: "Explain retry handling.", reason: "GitHub shows retries.", repository }],
        latex: "\\documentclass{article}\n\\begin{document}Event Relay\\end{document}",
      },
    });
  });

  await page.goto("/settings/providers");
  await page.getByLabel(/API Key/i).fill("sk-mock-resume-test");
  await page.getByRole("button", { name: "Save Configuration" }).click();
  await expect(page.getByText(/Saved "OpenAI Primary" locally/)).toBeVisible();

  await page.goto("/interview/new");
  await expect(page.getByRole("link", { name: /AI provider OpenAI Primary/ })).toBeVisible();
  await page.getByLabel("Interview source").selectOption("resume");
  await expect(page.getByLabel("Resume Text")).toBeVisible();
  await page.getByLabel("Upload Resume").setInputFiles({
    name: "resume.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(resumeText),
  });
  await expect(page.getByLabel("Resume Text")).toHaveValue(resumeText);
  await page.getByRole("button", { name: "Analyze Resume & Continue" }).click();
  await expect(page.getByText("Resume Interview Focus")).toBeVisible();
  await expect(page.getByText("Event Relay", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Resume review", exact: true }).click();
  await page.getByLabel("GitHub username or profile URL").fill("candidate");
  await page.getByRole("button", { name: "Import GitHub" }).click();
  await expect(page.getByRole("status")).toHaveText("candidate · 1 repositories · 1 authored commits");

  const githubFile = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export GitHub JSON" }).click();
  expect((await githubFile).suggestedFilename()).toBe("github-candidate.json");

  await page.getByLabel("Resume text").fill(resumeText);
  await page.getByRole("button", { name: "Review Resume" }).click();
  await expect(page.getByRole("link", { name: repository })).toHaveAttribute("href", `https://github.com/${repository}`);

  const resumeFile = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download sb2nov LaTeX" }).click();
  expect((await resumeFile).suggestedFilename()).toBe("main.tex");
});

test("desktop workspace navigation tracks the active page and opens settings by keyboard", async ({ page }) => {
  await page.route("**/api/jobs/watch", r => r.fulfill({ json: { settings: null, latest: null } }));
  await page.route("**/api/jobs", r => r.fulfill({ json: { jobs: [], total: 0, sources: [], unavailable: [] } }));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByRole("link", { name: "Open Dashboard" })).toHaveAttribute("aria-current", "page");
  await nav.getByRole("link", { name: "Jobs", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Find your next role" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Jobs", exact: true })).toHaveAttribute("aria-current", "page");

  const trigger = page.getByLabel("Settings and navigation");
  await trigger.focus();
  await trigger.press("Enter");
  const settings = page.getByRole("navigation", { name: "Workspace settings and pages" });
  const providers = settings.getByRole("link", { name: "AI providers" });
  await expect(providers).toBeVisible();
  await providers.focus();
  await providers.press("Escape");
  await expect(settings).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await providers.click();
  await expect(page).toHaveURL(/\/settings\/providers$/);
  await expect(page.getByRole("heading", { name: "AI Providers", exact: true })).toBeVisible();
  await expect(settings).toBeHidden();
});
