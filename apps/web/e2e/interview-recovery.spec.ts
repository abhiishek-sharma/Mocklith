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

async function openRoom(page: Page, session: object, hosted = false) {
  await page.route("**/health", (route) =>
    route.fulfill({ json: { status: "ok", dependencies: { database: "ok", code_runner: "ok" } } }),
  );
  // The editor comes from a CDN. Without it the room falls back to a plain text box.
  await page.route("https://cdn.jsdelivr.net/**", (route) => route.abort());
  await page.goto("/dashboard");
  await expect(page.getByRole("region", { name: "Your job search" })).toBeVisible();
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
        enabled: !hosted,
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

test("hosted answer review is optional and leaves the follow-up active", async ({ page }, info) => {
  let reviews = 0;
  await page.route("**/api/v1/interview/assessment", async (route) => {
    reviews++;
    const payload = route.request().postDataJSON();
    expect(payload.state.turns[1].content).toBe("I used a running total.");
    if (reviews === 1) return route.fulfill({ status: 503, json: { detail: "Try again shortly." } });
    await route.fulfill({ json: {
      evidence_summary: "You described a running total.",
      gaps_detected: ["Explain the space complexity."],
      incorrect_claims: [], score_hint: 80,
    } });
  });
  const follow = "How much memory does your running total require?";
  await openRoom(page, {
    status: "in_progress", currentQuestion: follow, currentCompetency: "Coding",
    competencyCoverage: [
      { competency: "Coding", targetDepth: 2, assessedCount: 1, evidenceStrength: "none", notes: [] },
    ],
    turns: [QUESTION,
      { ...QUESTION, id: "answer", role: "candidate", turnIndex: 2, content: "I used a running total." },
      { ...QUESTION, id: "probe", turnIndex: 3, content: follow, questionType: "follow_up" },
    ],
  }, true);
  await expect(page.getByText("covered", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Open feedback" }).click();
  const drawer = page.getByRole("dialog", { name: "Interview feedback" });
  await expect(drawer.getByText(/Review your latest answer/)).toBeVisible();
  expect(reviews).toBe(0);
  await drawer.getByRole("button", { name: "Review this answer" }).click();
  await expect(drawer.getByRole("alert")).toBeVisible();
  await drawer.getByText("Review your answers now").click();
  await drawer.locator("details details summary").first().click();
  await expect(drawer.getByText("I used a running total.", { exact: true })).toBeVisible();
  await expect(drawer.getByText(/What action did you choose/)).toBeVisible();
  console.log(await drawer.locator("details details").first().innerText());
  expect(reviews).toBe(1);
  await drawer.getByRole("button", { name: "Review this answer" }).click();
  await expect(drawer.getByText("You described a running total.")).toBeVisible();
  await expect(drawer.getByText("Explain the space complexity.")).toBeVisible();
  await page.screenshot({ path: info.outputPath("live-review.png") });
  await drawer.getByRole("button", { name: "Close feedback" }).click();
  await expect(drawer).not.toBeVisible();
  await expect(page.getByText(follow).first()).toBeVisible();
  await page.getByRole("button", { name: "Open feedback" }).click();
  await expect(drawer.getByText("You described a running total.")).toBeVisible();
  expect(reviews).toBe(2);
});

test("pilot feedback sends only an explicit choice and survives a retry", async ({ page }, info) => {
  const received: unknown[] = [];
  const keys: string[] = [];
  await page.route("**/api/v1/pilot/feedback", route => {
    keys.push(route.request().headers()["idempotency-key"]);
    received.push(route.request().postDataJSON());
    return route.fulfill({ status: received.length === 1 ? 503 : 202, json: { recorded: received.length > 1 } });
  });
  await openRoom(page, { status: "completed", turns: [QUESTION,
    { ...QUESTION, role:"candidate", turnIndex:2, id:"answer", content:"Private answer" },
    { ...QUESTION, turnIndex:3, id:"end", content:"Interview finished." },
  ]}, true);
  const panel=page.getByRole("region",{name:"Optional interview rating"});
  const send=panel.getByRole("button",{name:"Send rating"});
  await expect(send).toBeDisabled();
  for (const name of ["Useful practice","Off-topic questions","Unclear feedback","Long waits"]) {
    const button=panel.getByRole("button",{name});
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed","true");
    await expect(panel.locator('[aria-pressed="true"]')).toHaveCount(1);
    await expect(send).toBeEnabled();
  }
  expect(received).toEqual([]);
  await panel.screenshot({path:info.outputPath("pilot-rating.png")});
  await send.click();
  await expect(panel.getByRole("alert")).toBeVisible();
  await send.click();
  await expect(page.getByText(/Thanks for helping us improve interviews/)).toBeVisible();
  expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
  expect(keys[1]).toBe(keys[0]);
  expect(received).toEqual(Array(2).fill({choice:"slow",consent:true}));
});

test("Granite follow-ups need consent on this session and reset after reload", async ({ page }, info) => {
  await page.route("**/api/v1/interview/capabilities", (route) =>
    route.fulfill({ json: { cloud_followups: true } }));
  const submitted: boolean[] = [];
  await page.route("**/api/v1/interview/turn/stream", (route) => {
    submitted.push(route.request().postDataJSON().cloud_followups);
    return route.fulfill({ status: 503, json: { detail: "Test interruption" } });
  });
  await openRoom(page, {
    status: "in_progress", currentQuestion: QUESTION.content, currentCompetency: "Coding", turns: [QUESTION],
  }, true);
  const consent = page.getByRole("checkbox", { name: /Use Granite for follow-ups/ });
  await expect(consent).toBeVisible();
  await expect(consent).not.toBeChecked();
  await page.getByLabel("Your Response").fill("I used a running total.");
  const submit = page.getByRole("button", { name: "Submit Answer" });
  await submit.click();
  await expect.poll(() => submitted.length).toBe(1);
  await page.setViewportSize({ width: 390, height: 844 });
  await consent.check();
  await expect(consent).toBeChecked();
  await expect(page.getByText(/900 characters/)).toBeVisible();
  await page.screenshot({ path: info.outputPath("granite-mobile.png") });
  await submit.click();
  await expect.poll(() => submitted.length).toBe(2);
  await consent.uncheck();
  await expect(consent).not.toBeChecked();
  await submit.click();
  await expect.poll(() => submitted).toEqual([false, true, false]);
  await consent.check();
  await page.reload();
  await expect(consent).toBeVisible();
  await expect(consent).not.toBeChecked();
});

test("opt-in synthetic Granite smoke test through the live interview stream", async ({ page }) => {
  test.skip(process.env.MOCKLITH_TEST_GRANITE !== "1", "Requires a configured local API and a Workers AI request");
  await openRoom(page, {
    status: "in_progress", currentQuestion: QUESTION.content, currentCompetency: "Coding", turns: [QUESTION],
  }, true);
  const consent = page.getByRole("checkbox", { name: /Use Granite for follow-ups/ });
  await expect(consent).not.toBeChecked();
  await consent.check();
  await page.getByLabel("Your Response").fill("I used a running total to sum each incoming number in a single pass.");
  const stream = page.waitForResponse((res) => res.url().endsWith("/api/v1/interview/turn/stream") && res.request().method() === "POST");
  await page.getByRole("button", { name: "Submit Answer" }).click();
  const events = await (await stream).text();
  const result = JSON.parse(events.split("event: state\ndata: ")[1].split("\n")[0]);
  await expect(page.getByText(result.interviewer_message, { exact: true }).first()).toBeVisible();
  console.log("Synthetic interview", result.meta?.provider_id ?? "local fallback", result.interviewer_message);
  expect(result.meta?.provider_id).toBe("cloudflare");
});

for (const long of [false, true]) {
  test(long ? "long feedback scrolls below a fixed header on phones" : "skipped feedback fits a short laptop viewport", async ({ page }, info) => {
    const follow = "What would you try next?";
    const evaluationSnapshot = {
      evidenceSummary: long ? "You described a running total." : "Question skipped. No answer to assess.",
      gapsDetected: long ? ["x".repeat(120), ...Array(20).fill("Explain the space complexity.")] : ["Python"],
      incorrectClaims: [],
      scoreHint: long ? 70 : 0,
    };
    await openRoom(page, {
      status: "in_progress", currentQuestion: follow, currentCompetency: "Coding",
      turns: [QUESTION,
        { ...QUESTION, id: "answer", role: "candidate", turnIndex: 2, content: long ? "A running total." : "Skip", evaluationSnapshot },
        { ...QUESTION, id: "probe", turnIndex: 3, content: follow, questionType: "follow_up" },
      ],
    }, true);
    const drawer = page.getByRole("dialog", { name: "Interview feedback" });
    const close = drawer.getByRole("button", { name: "Close feedback" });
    const details = drawer.getByRole("region", { name: "Feedback details" });
    for (const [width, height] of long ? [[390, 600], [844, 340]] : [[1048, 359]]) {
      await page.setViewportSize({ width, height });
      await page.getByRole("button", { name: "Open feedback" }).click();
      await expect(details.getByText(evaluationSnapshot.evidenceSummary)).toBeVisible();
      await drawer.evaluate(async el => { await Promise.all(el.getAnimations().map(a => a.finished)); });
      const box = await drawer.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(15);
      expect(box!.y).toBeGreaterThanOrEqual(15);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width - 15);
      expect(box!.y + box!.height).toBeLessThanOrEqual(height - 15);
      expect(await details.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      expect(await details.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(long);
      const initial = await close.boundingBox();
      if (long) await details.evaluate(el => { el.scrollTop = el.scrollHeight; });
      await expect(details.getByText(/Stronger answer examples/)).toBeInViewport({ ratio: 1 });
      expect(await close.boundingBox()).toEqual(initial);
      await page.screenshot({ path: info.outputPath(`feedback-${width}.png`) });
      if (width === 390) await page.keyboard.press("Escape");
      else await close.click();
      await expect(drawer).toBeHidden();
    }
  });
}
