import { expect, type Page, test } from "@playwright/test";

const SESSION_ID = "11111111-1111-4111-8111-111111111111";
const NOW = "2026-01-01T00:00:00.000Z";
const TASK = {
  id: "task-1",
  title: "Sum the numbers",
  prompt: "Print the sum.",
  competency: "Coding",
  recommendedLanguage: "python",
  starterCode: { python: "# start here\n" },
  testCases: [{ id: "1", name: "small", stdin: "1 2", expectedStdout: "3" }],
};
const QUESTION = {
  id: "turn-1",
  turnIndex: 1,
  stageId: "stage-1",
  role: "interviewer",
  content: "How would you add the numbers?",
  competency: "Coding",
  createdAt: NOW,
};

async function openRoom(page: Page, session: object) {
  await page.route("**/health", (route) =>
    route.fulfill({ json: { status: "ok", dependencies: { database: "ok", code_runner: "ok" } } }),
  );
  // The editor comes from a CDN. Without it the room falls back to a plain text box.
  await page.route("https://cdn.jsdelivr.net/**", (route) => route.abort());
  await page.goto("/dashboard");
  await expect(page.getByRole("link", { name: "Connect provider" })).toBeVisible();
  await page.evaluate(
    ([sessionRecord, providerRecord]) =>
      new Promise<void>((resolve, reject) => {
        const request = indexedDB.open("mocklith_local_db");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const transaction = db.transaction(["sessions", "providerConfigs"], "readwrite");
          transaction.objectStore("sessions").put(sessionRecord);
          transaction.objectStore("providerConfigs").put(providerRecord);
          transaction.oncomplete = () => {
            db.close();
            resolve();
          };
        };
      }),
    [
      {
        id: SESSION_ID,
        title: "Backend Engineer (coding)",
        status: "ready",
        jdRawText: "",
        jdSourceType: "text",
        jdAnalysis: {
          jobTitle: "Backend Engineer",
          companyContext: "",
          seniority: "Senior",
          roleType: "Backend",
          responsibilities: [],
          requiredSkills: [],
          preferredSkills: [],
          technicalCompetencies: ["Coding"],
          domainRequirements: [],
          experienceExpectations: [],
          toolsAndTechnologies: [],
          likelyInterviewCategories: ["coding"],
          assessmentCriteria: [],
          rawSummary: "",
        },
        candidateProfile: {
          id: "profile-1",
          headline: "",
          summary: "",
          skills: [],
          inferredSkills: [],
          experiences: [],
          projects: [],
          education: [],
          discoveryNotes: [],
          skipped: true,
        },
        interviewPlan: {
          id: "plan-1",
          roleTitle: "Backend Engineer",
          interviewType: "coding",
          intensity: "standard",
          companyEnvironment: "",
          estimatedTotalMinutes: 20,
          stages: [
            {
              id: "stage-1",
              title: "Coding",
              category: "coding",
              competencies: ["Coding"],
              assessmentObjectives: [],
              questionCategories: [],
              estimatedMinutes: 20,
              expectedDifficulty: "intermediate",
              evaluationCriteria: [],
              requiresCoding: true,
            },
          ],
        },
        currentStageIndex: 0,
        currentDifficulty: "intermediate",
        turns: [],
        followUpStreak: 0,
        competencyCoverage: [
          { competency: "Coding", targetDepth: 2, assessedCount: 0, evidenceStrength: "none", notes: [] },
        ],
        modelHistory: [],
        updatedAt: NOW,
        ...session,
      },
      {
        id: "cfg-1",
        name: "Local model",
        providerId: "custom",
        baseUrl: "http://localhost:9/v1",
        apiKey: "",
        selectedModel: "m",
        availableModels: ["m"],
        isDefault: true,
        enabled: true,
        createdAt: NOW,
        updatedAt: NOW,
      },
    ] as const,
  );
  await page.goto(`/interview/${SESSION_ID}`);
}

test("an interview that failed to start can be started again", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/v1/interview/start", async (route) => {
    attempts += 1;
    if (attempts === 1) return route.fulfill({ status: 502, json: { detail: "[quota] Quota exceeded" } });
    const { state } = route.request().postDataJSON();
    return route.fulfill({
      json: {
        state: {
          ...state,
          status: "in_progress",
          current_question: QUESTION.content,
          turns: [{ id: "turn-1", turn_index: 1, stage_id: "stage-1", role: "interviewer", content: QUESTION.content, created_at: NOW }],
        },
        meta: null,
      },
    });
  });
  await openRoom(page, {});

  await page.getByRole("button", { name: "Begin Interview" }).click();
  await expect(page.getByText(/Quota exceeded/)).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Begin Interview" }).click();
  await expect(page.getByText(QUESTION.content)).toBeVisible();
  await expect(page.getByText(/Provider interruption/)).toBeHidden();
});

test("unsent answers and code survive a refresh, and only tested code counts as tested", async ({ page }) => {
  await page.route("**/api/v1/coding/execute", (route) =>
    route.fulfill({
      json: {
        status: "ok",
        stdout: "3",
        stderr: "",
        exit_code: 0,
        execution_time_ms: 5,
        timed_out: false,
        passed_tests: 1,
        total_tests: 1,
        test_results: [
          { id: "1", name: "small", passed: true, stdout: "3", stderr: "", expected_stdout: "3", exit_code: 0, execution_time_ms: 5 },
        ],
      },
    }),
  );
  await openRoom(page, { status: "in_progress", turns: [QUESTION], activeCodingTask: TASK });

  const editor = page.getByLabel("Code editor");
  await editor.fill("print(1 + 2)");
  await page.getByLabel("Your Response").fill("I would add them up.");
  await page.reload();
  await expect(editor).toHaveValue("print(1 + 2)");
  await page.reload();
  await expect(editor).toHaveValue("print(1 + 2)");
  await expect(page.getByLabel("Your Response")).toHaveValue("I would add them up.");

  // Sending without the code asks first.
  await page.getByRole("button", { name: "Submit Answer" }).click();
  await expect(page.getByText(/Your code is not attached yet/)).toBeVisible();

  await page.getByRole("button", { name: /Run Test Cases/ }).click();
  await page.getByRole("button", { name: /Attach Solution/ }).click();
  await expect(page.getByText("Code attached (python) · Passed 1/1 tests")).toBeVisible();
  await editor.fill("print(4)");
  await expect(page.getByText("Code attached (python) · Tests not run")).toBeVisible();
});

test("ending without an answer is refused and long answers are named", async ({ page }) => {
  await openRoom(page, { status: "paused", turns: [QUESTION] });

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: /End & Evaluate/ }).click();
  await expect(page.getByText(/Answer at least one question first/)).toBeVisible();
  await page.getByLabel("Your Response").fill("x".repeat(25_001));
  await page.getByRole("button", { name: "Submit Answer" }).click();
  await expect(page.getByText(/25,001 characters long/)).toBeVisible();
});
