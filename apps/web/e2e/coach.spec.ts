import { expect, test } from "@playwright/test";

test("one coach curriculum covers the resume and revisits weak checkpoints", async ({ page }) => {
  const project = "Built Event Relay, a FastAPI service for delivering events.";
  const resume = [project, "Technical skills: TypeScript", "Education: BSc in Computer Science"].join("\n");
  let graded = 0;
  await page.route("**/api/v1/coach/local-model", (route) =>
    route.fulfill({ json: { model: "qwen3.5:mocklith-coach", installed: false } }),
  );
  await page.route("**/health", (route) =>
    route.fulfill({ json: { status: "ok", dependencies: { database: "ok", code_runner: "ok" } } }),
  );
  await page.route("**/api/v1/coach/resume", (route) => {
    const request = route.request().postDataJSON();
    expect(request.resume).toBe(resume);
    expect(request.provider_configs[0].selected_model).toBe("qwen/qwen3.8-27b");
    expect(request.allow_fallback).toBe(true);
    expect(request.provider_configs.map((config: { selected_model: string }) => config.selected_model))
      .toEqual(["qwen/qwen3.8-27b", "openai/gpt-oss-20b"]);
    return route.fulfill({ json: { claims: [{
      label: "Event Relay", evidence: project, area: "projects",
      mastery: ["Explain why retries need deduplication.", "Explain how you tested duplicate deliveries."],
    }, {
      label: "TypeScript", evidence: "TypeScript", area: "skills",
      mastery: ["Explain union types.", "Trace a code snippet that narrows a union.", "Explain where you used narrowing."],
    }, {
      label: "Computer Science degree", evidence: "BSc in Computer Science", area: "education",
      mastery: ["Explain a course that helps in your work."],
    }] } });
  });
  await page.route("**/api/v1/coach/drill", (route) => {
    const request = route.request().postDataJSON();
    expect(request.resume_checkpoint).toBe(true);
    if (request.lane === "concepts") {
      expect(request.focus).toContain("TypeScript");
      expect(request.language).toBe("typescript");
      return route.fulfill({ json: {
        title: "Types and values",
        why: "Learn how TypeScript checks an assumption.",
        lesson: "A union lets a value be one of several types. Narrow it before using type-specific operations.",
        prompt: "Why would you check typeof before calling toUpperCase?",
        code: "",
        success_check: "Describe which type supports the method.",
      } });
    }
    if (request.lane === "read_code") {
      expect(request.focus).toContain("Trace a code snippet");
      return route.fulfill({ json: {
        title: "Trace a narrowing check", why: "Practise reading TypeScript.",
        lesson: "Follow the branches.", prompt: "Which branch runs?",
        code: 'typeof value === "string"', success_check: "Explain the condition.",
      } });
    }
    return route.fulfill({
      json: {
        title: "Explain Event Relay",
        why: "Practise describing your contribution.",
        lesson: "Connect your decision to what you verified.",
        prompt: "How did you check that a retry could not deliver an event twice?",
        code: "",
        success_check: "Explain your change and how you tested it.",
      },
    });
  });
  await page.route("**/api/v1/coach/check", (route) => {
    expect(route.request().postDataJSON().resume_checkpoint).toBe(true);
    const ready = graded++ > 0;
    return route.fulfill({ json: {
      rating: ready ? "ready" : "needs_work", grade: ready ? 88 : 25,
      scores: ready ? { understanding: 4, reasoning: 3, clarity: 3 } : { understanding: 1, reasoning: 1, clarity: 1 },
      gaps: ["Give the expected result of the duplicate request."],
      worked: "You explained the verification step.", improve: "Keep the setup brief.",
      example: "I tested by submitting the same event twice.", next_step: "Try tracing a retry loop.",
    } });
  });

  await page.goto("/settings/providers");
  await expect(page.getByText("Online", { exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByLabel("Provider", { exact: true }).selectOption("groq");
  await expect(page.getByLabel("Model ID")).toHaveValue("openai/gpt-oss-120b");
  await page.getByLabel(/API Key/i).fill("gsk-mock-coach-test");
  await page.getByRole("button", { name: "Save Configuration" }).click();
  await expect(page.getByText(/Saved "Groq Config" locally/)).toBeVisible();

  await page.goto("/resume");
  await page.getByLabel("Resume text").fill(resume);
  await page.getByRole("button", { name: "Practise this resume" }).click();
  await expect(page.getByLabel("Resume text")).toHaveValue(resume);
  await expect(page.getByLabel("Coaching model")).toHaveValue("device-coach-hosted-bridge");
  await page.getByLabel("Language to study").selectOption("typescript");
  await page.getByRole("button", { name: "Build curriculum" }).click();
  await expect(page.getByRole("heading", { name: "Event Relay" })).toBeVisible();
  const assessmentStatus = page.getByText(/^\d+ of \d+ checkpoints assessed$/);
  const initialStatus = await assessmentStatus.textContent();
  expect(initialStatus).toMatch(/^0 of \d+ checkpoints assessed$/);
  const openLesson = () => page.getByRole("button", { name: "Continue curriculum" }).click();
  const grade = async (answer: string) => {
    await page.getByRole("button", { name: "Check my understanding" }).click();
    await page.getByLabel("Explain in your own words").fill(answer);
    await page.getByRole("button", { name: "Grade my answer" }).click();
  };

  await openLesson();
  await expect(page.getByText("Connect your decision to what you verified.")).toBeVisible();
  await expect(page.getByLabel("Explain in your own words")).toBeHidden();
  await grade("I don't know yet.");
  await expect(page.getByText("25/100", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("heading", { name: "TypeScript" })).toBeVisible();
  await openLesson();
  await expect(page.getByRole("heading", { name: "Types and values" })).toBeVisible();
  await grade("Checking typeof lets TypeScript narrow the value to a string.");
  await expect(page.getByRole("heading", { name: "Computer Science degree" })).toBeVisible();

  await page.reload();
  await expect(assessmentStatus).toHaveText(initialStatus!.replace(/^0/, "2"));
  await expect(page.getByRole("heading", { name: "Latest grade" })).toBeVisible();
  await page.getByText("Technical skills", { exact: false }).filter({ visible: true }).first().click();
  await page.getByText("TypeScript 1/3 met", { exact: true }).click();
  await page.getByRole("button", { name: /Trace a code snippet that narrows a union/ }).click();
  await openLesson();
  await expect(page.getByRole("heading", { name: "Trace a narrowing check" })).toBeVisible();
  await expect(page.getByText('typeof value === "string"', { exact: true })).toBeVisible();
});
