import { expect, test } from "@playwright/test";

test("saved resumes and job descriptions are reusable after reload", async ({ page }) => {
  const resume = "Backend engineer who built an event relay with Python and FastAPI.";
  const jd = "We're hiring a Python Engineer to build and maintain event processing services.";
  await page.route("**/health", (route) =>
    route.fulfill({ json: { status: "ok", dependencies: { database: "ok", code_runner: "ok" } } }),
  );
  await page.route("**/api/v1/analysis/extract-document", (route) =>
    route.fulfill({ json: { source_type: "txt", text: resume } }),
  );
  await page.route("**/api/v1/analysis/jd", (route) =>
    route.fulfill({
      json: { analysis: { job_title: "Python Engineer", seniority: "Mid-level", raw_summary: jd } },
    }),
  );
  await page.route("**/api/jobs/watch", (route) =>
    route.fulfill({ json: { settings: null, latest: null, nextCheckAt: null, error: null } }),
  );

  await page.route("**/api/jobs", (route) => route.fulfill({ json: { jobs: [], total: 0, sources: ["Employer career sites"], unavailable: [] } }));

  await page.goto("/resume");
  await page.getByLabel("Upload PDF, DOCX, or TXT").setInputFiles({
    name: "engineering-resume.txt", mimeType: "text/plain", buffer: Buffer.from(resume),
  });
  await expect(page.getByLabel("Resume text")).toHaveValue(resume);
  await page.getByRole("button", { name: "Save resume", exact: true }).click();
  await expect(page.getByText("Saved resume on this device.")).toBeVisible();

  await page.goto("/interview/new");
  await expect(page.getByText("Online", { exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByLabel("Interview source").selectOption("resume");
  await page.getByLabel("Saved resumes").selectOption({ label: "engineering-resume" });
  await page.getByRole("button", { name: "Load saved resume" }).click();
  await expect(page.getByLabel("Resume Text")).toHaveValue(resume);
  const original = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download original" }).click();
  expect((await original).suggestedFilename()).toBe("engineering-resume.txt");

  await page.route("**/api/v1/coach/curriculum", (route) => route.fulfill({ json: { topics: [], tracks: [{
    id: "python", title: "Python", group: "languages", summary: "", aliases: ["Python"], minutes: 0, lessons: [],
  }] } }));
  await page.goto("/learn");
  await page.getByLabel("Saved resumes").selectOption({ label: "engineering-resume" });
  await page.getByRole("button", { name: "Load saved resume" }).click();
  await expect(page.getByText("1 subject from your resume is in your plan now.")).toBeVisible();
  await page.goto("/jobs");
  await page.getByRole("button", { name: "Match my resume" }).click();
  await page.getByLabel("Saved resumes").selectOption({ label: "engineering-resume" });
  await page.getByRole("button", { name: "Load saved resume" }).click();
  await expect(page.getByRole("button", { name: "Matches my resume" })).toHaveAttribute("aria-pressed", "true");

  await page.goto("/settings/providers");
  await expect(page.getByText("Online", { exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByLabel(/API Key/i).fill("sk-mock-library-test");
  await page.getByRole("button", { name: "Save Configuration" }).click();
  await expect(page.getByText(/Saved "OpenAI Primary" locally/)).toBeVisible();

  await page.goto("/interview/new");
  await expect(page.getByLabel("Resume Text")).toHaveValue(resume);
  await page.getByLabel("Interview source").selectOption("jd");
  await page.getByLabel("Job Description Text").fill(jd);
  await page.getByRole("button", { name: "Analyze JD & Continue" }).click();
  await expect(page.getByRole("heading", { name: "Candidate Background (Optional)" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Candidate Background (Optional)" })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Start over" }).click();
  await page.getByLabel("Saved job descriptions").selectOption({ label: "Python Engineer" });
  await page.getByRole("button", { name: "Load saved job description" }).click();
  await expect(page.getByLabel("Job Description Text")).toHaveValue(jd);
  await page.getByRole("button", { name: "Save job description", exact: true }).click();
  await expect(page.getByText("Saved job description on this device.")).toBeVisible();
  await expect(page.getByLabel("Saved job descriptions").locator("option")).toHaveCount(2);
});

test("job descriptions from older saved interviews appear in the library", async ({ page }) => {
  await page.route("**/__saved_docs_legacy_fixture", (route) =>
    route.fulfill({ contentType: "text/html", body: "Legacy database fixture" }),
  );
  await page.goto("/__saved_docs_legacy_fixture");
  const oldJD = "Maintain Python services and improve reliability for the backend team.";
  await page.evaluate(async (description) => {
    const connected = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("mocklith_local_db", 20);
      request.onupgradeneeded = () => {
        const legacy = {
          providerConfigs: ["providerId", "isDefault", "enabled", "updatedAt"],
          preferences: [], candidateProfiles: ["updatedAt"],
          sessions: ["status", "updatedAt", "completedAt"],
          reports: ["sessionId", "generatedAt"],
          jobSearch: [], jobApplications: ["updatedAt"],
        };
        for (const [name, indexes] of Object.entries(legacy)) {
          const store = request.result.createObjectStore(name, { keyPath: "id" });
          for (const index of indexes) store.createIndex(index, index);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = connected.transaction("sessions", "readwrite");
      const sessions = transaction.objectStore("sessions");
      for (const id of ["older-session", "duplicate-session"]) {
        sessions.put({
          id, title: "Backend Engineer (technical)", jdRawText: description, jdSourceType: "text",
          jdAnalysis: { source: "jd", jobTitle: "Backend Engineer" },
          updatedAt: "2026-12-01T10:00:00.000Z",
        });
      }
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    connected.close();
  }, oldJD);

  await page.goto("/interview/new");
  await page.getByLabel("Saved job descriptions").selectOption({ label: "Backend Engineer" });
  await page.getByRole("button", { name: "Load saved job description" }).click();
  await expect(page.getByLabel("Job Description Text")).toHaveValue(oldJD);
  await expect(page.getByLabel("Saved job descriptions").locator("option")).toHaveCount(2);
});
