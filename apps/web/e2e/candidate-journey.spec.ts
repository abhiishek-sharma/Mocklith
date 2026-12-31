import { expect, test } from "@playwright/test";

for (const hosted of [true, false]) {
test(`full candidate journey with mocked AI and recovery · ${hosted ? "Quill" : "custom provider"}`, async ({ page }) => {
  let turnCounter = 0;
  let releaseOpeningQuestion!: () => void;
  const openingQuestion = new Promise<void>((resolve) => {
    releaseOpeningQuestion = resolve;
  });

  await page.route("**/health", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: "ok",
        service: "mocklith-api",
        version: "0.1.0",
        environment: "test",
        timestamp: new Date().toISOString(),
        dependencies: { database: "ok", code_runner: "ok" },
      }),
    });
  });

  await page.route("**/api/v1/providers/test", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        provider_id: "openai",
        model: "gpt-4o-mini",
        latency_ms: 42,
        message: "Connected successfully (42 ms).",
        discovered_models: ["gpt-4o-mini", "gpt-4.1"],
        capabilities: {
          provider_id: "openai",
          name: "OpenAI",
          default_base_url: "https://api.openai.com/v1",
          requires_api_key: true,
          supports_streaming: true,
          supports_json_schema: true,
        },
      }),
    });
  });

  await page.route("**/api/v1/analysis/jd", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        analysis: {
          job_title: "Senior Python Engineer",
          company_context: "SaaS Platform",
          seniority: "Senior",
          role_type: "Backend",
          responsibilities: ["Build FastAPI services"],
          required_skills: [
            { text: "Python & FastAPI", source: "explicit", importance: "must_have" },
            { text: "REST idempotency", source: "inferred", importance: "must_have" },
          ],
          preferred_skills: [],
          technical_competencies: ["API Design"],
          domain_requirements: ["SaaS"],
          experience_expectations: ["5+ years"],
          tools_and_technologies: ["Python", "FastAPI"],
          likely_interview_categories: ["technical"],
          assessment_criteria: ["Correctness"],
          raw_summary: "Senior Python backend engineer role.",
        },
        meta: {
          config_id: "p1",
          provider_id: "openai",
          model: "gpt-4o-mini",
          operation: "jd_analysis",
          latency_ms: 100,
        },
      }),
    });
  });

  await page.route("**/api/v1/analysis/profile", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        profile: {
          headline: "Candidate background skipped",
          summary: "Skipped",
          skills: [],
          inferred_skills: [],
          experiences: [],
          projects: [],
          education: [],
          discovery_notes: [],
          skipped: true,
        },
        meta: null,
      }),
    });
  });

  await page.route("**/api/v1/interview/plan", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        plan: {
          id: "plan-e2e-1",
          opening_question: hosted ? "How do you design an idempotent payment API endpoint?" : "",
          role_title: "Senior Python Engineer",
          interview_type: "technical",
          intensity: "standard",
          company_environment: "SaaS",
          estimated_total_minutes: 20,
          stages: [
            {
              id: "stage-1",
              title: "API Architecture",
              category: "technical",
              competencies: ["API Design"],
              assessment_objectives: ["Assess idempotency and error handling"],
              question_categories: ["Architecture"],
              estimated_minutes: 20,
              expected_difficulty: "intermediate",
              evaluation_criteria: ["Depth"],
              requires_coding: false,
            },
          ],
        },
        meta: {
          config_id: "p1",
          provider_id: "openai",
          model: "gpt-4o-mini",
          operation: "interview_planning",
          latency_ms: 90,
        },
      }),
    });
  });

  await page.route("**/api/v1/interview/start", async (route) => {
    await openingQuestion;
    const req = route.request().postDataJSON();
    const state = req.state;
    if (hosted) expect(state.interview_plan.opening_question).toContain("idempotent");
    state.status = "in_progress";
    state.current_question = "How do you design an idempotent payment API endpoint?";
    state.current_competency = "API Design";
    state.turns = [
      {
        id: "q1",
        turn_index: 1,
        stage_id: "stage-1",
        role: "interviewer",
        content: state.current_question,
        competency: "API Design",
        question_type: "primary",
        difficulty: "intermediate",
        provider_used: "openai",
        model_used: "gpt-4o-mini",
        created_at: new Date().toISOString(),
      },
    ];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        state,
        interviewer_message: state.current_question,
        transition_action: "start",
        meta: hosted ? null : {
          config_id: "p1",
          provider_id: "openai",
          model: "gpt-4o-mini",
          operation: "interview_start",
          latency_ms: 80,
        },
      }),
    });
  });

  await page.route("**/api/v1/interview/turn/stream", async (route) => {
    turnCounter += 1;
    const req = route.request().postDataJSON();
    const state = req.state;
    state.turns.push({
      id: `a${turnCounter}`,
      turn_index: state.turns.length + 1,
      stage_id: "stage-1",
      role: "candidate",
      content: req.candidate_answer,
      competency: "API Design",
      created_at: new Date().toISOString(),
    });

    let msg: string;
    let action: string;
    if (turnCounter === 1) {
      action = "follow_up";
      msg = "How do you handle concurrent retries with the same idempotency key?";
      state.follow_up_streak = 1;
      state.current_question = msg;
      state.turns.push({
        id: "q2",
        turn_index: state.turns.length + 1,
        stage_id: "stage-1",
        role: "interviewer",
        content: msg,
        competency: "API Design",
        question_type: "follow_up",
        difficulty: "intermediate",
        created_at: new Date().toISOString(),
      });
    } else {
      action = "complete";
      msg = "Thank you for completing the interview.";
      state.status = "completed";
      state.current_question = null;
      state.competency_coverage = [
        {
          competency: "API Design",
          target_depth: 2,
          assessed_count: 2,
          evidence_strength: "strong",
          notes: ["Covered atomic lock and TTL"],
        },
      ];
      state.turns.push({
        id: "wrap",
        turn_index: state.turns.length + 1,
        stage_id: "stage-1",
        role: "interviewer",
        content: msg,
        question_type: "wrap_up",
        created_at: new Date().toISOString(),
      });
    }

    const sseBody =
      `event: token\ndata: ${JSON.stringify({ text: msg })}\n\n` +
      `event: state\ndata: ${JSON.stringify({
        state,
        interviewer_message: msg,
        transition_action: action,
        meta: {
          config_id: "p1",
          provider_id: "openai",
          model: "gpt-4o-mini",
          operation: `interview_${action}`,
          latency_ms: 95,
        },
      })}\n\n` +
      "event: done\ndata: {}\n\n";

    await route.fulfill({
      status: 200,
      contentType: "text/event-stream",
      body: sseBody,
    });
  });

  await page.route("**/api/v1/evaluation/report", async (route) => {
    const req = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        report: {
          id: "rep-e2e-1",
          session_id: req.state.id,
          schema_version: "1.0.0",
          simulated_assessment_notice:
            "Simulated Interview Assessment: generated for practice and preparation only.",
          role_title: "Senior Python Engineer",
          overall_score: 86,
          technical_score: 88,
          problem_solving_evaluation: "Structured trade-off analysis.",
          written_communication_evaluation: "Concise written explanations.",
          competency_scores: [
            {
              competency: "API Design",
              score: 86,
              evidence_level: "strong",
              summary: "Solid idempotency persistence design.",
            },
          ],
          strengths: ["Atomic uniqueness constraint reasoning"],
          weaknesses: ["Could detail TTL cleanup"],
          knowledge_gaps: ["TTL eviction trade-offs"],
          recommendations: ["Practice RFC idempotency draft details"],
          hiring_recommendation: "Strong Hire",
          job_readiness_assessment: "Well prepared.",
          question_evaluations: [
            {
              question_id: "q1",
              question: "How do you design an idempotent payment API endpoint?",
              candidate_response: "Use an Idempotency-Key header.",
              competency_assessed: "API Design",
              score: 86,
              evaluation: "Good core design.",
              correct_elements: ["Idempotency-Key"],
              missing_concepts: ["TTL"],
              incorrect_claims: [],
              ideal_answer: "Store request hash and response atomically.",
              improvement_guidance: "Specify TTL.",
            },
          ],
          generated_by_provider: "openai",
          generated_by_model: "gpt-4o-mini",
          generated_at: new Date().toISOString(),
        },
        meta: {
          config_id: "p1",
          provider_id: "openai",
          model: "gpt-4o-mini",
          operation: "final_evaluation_report",
          latency_ms: 120,
        },
      }),
    });
  });

  // 1. Open application
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Practice for the role you want." })).toBeVisible();

  if (hosted) {
    page.on("request", request => {
      if (request.method() === "POST" && /api\/v1\/(analysis|interview|evaluation)\//.test(request.url())) {
        expect(request.postDataJSON().provider_configs).toEqual([]);
      }
    });
  } else {
    // 2. Configure an AI provider
    await page.goto("/settings/providers");
    await page.getByLabel(/API Key/i).fill("sk-mock-e2e-key-12345");
    await page.getByRole("button", { name: /Save Configuration/i }).click();
    await expect(page.getByText(/Saved "OpenAI Primary" locally/i)).toBeVisible();

    // 3. Test the provider
    await page.getByRole("button", { name: /^Test$/i }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Connected successfully" })).toBeVisible();
  }

  // 4. Submit a JD
  await page.goto("/interview/new");
  await page
    .getByLabel(/Job Description Text/i)
    .fill("We are hiring a Senior Python Engineer with FastAPI and REST API design experience.");
  await page.getByRole("button", { name: /Analyze JD & Continue/i }).click();

  // 5. Skip candidate experience
  await expect(page.getByText(/Candidate Background \(Optional\)/i)).toBeVisible();
  await page.getByRole("button", { name: /Skip Experience Submission/i }).click();

  // 6. Review JD analysis
  await expect(page.getByText(/JD Analysis: Senior Python Engineer/i)).toBeVisible();
  await page.getByRole("button", { name: /Configure Interview & Generate Plan/i }).click();

  // 7. Configure interview & verify generated plan
  await expect(page.getByText(/Interview Plan: Senior Python Engineer/i)).toBeVisible();
  await page.getByRole("button", { name: /Start Interview/i }).click();
  await expect(page).toHaveURL(/\/interview\/[a-f0-9-]{36}$/, { timeout: 20_000 });

  // 8. Start interview
  const quillPanel = page.getByRole("complementary", { name: "Quill interviewer" });
  await expect(quillPanel.getByText(/Ready to start/)).toBeVisible();
  const desktopViewport = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 760 });
  await expect.poll(() => quillPanel.evaluate((panel) => panel.scrollWidth <= panel.clientWidth)).toBe(true);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  await expect(page.getByRole("button", { name: "Begin Interview" })).toBeVisible();
  if (desktopViewport) await page.setViewportSize(desktopViewport);
  const figurine = quillPanel.locator('img[src*="felt-bot"]');
  await expect.poll(() => figurine.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  const mascot = quillPanel.getByRole("button", { name: "Wave to Quill" });
  await expect(mascot).toHaveAttribute("data-quill-controller", "rive");
  if (await page.evaluate(() => Boolean(document.createElement("canvas").getContext("webgl2")))) {
    await expect(mascot.locator("canvas")).toHaveAttribute("data-quill-renderer", "webgl");
  }
  await page.getByRole("button", { name: /Begin Interview/i }).click();
  try {
    await expect(quillPanel.getByText("I’m reviewing your answer.")).toBeVisible();
    await expect(mascot).toHaveAttribute("data-quill-state", "thinking");
  } finally {
    releaseOpeningQuestion();
  }
  await expect(
    page.getByText(/How do you design an idempotent payment API endpoint\?/i),
  ).toBeVisible();

  await expect(quillPanel.getByText("Pick a hint if you need a way into the question.")).toBeVisible();
  const transcript = page.getByRole("heading", { name: "Interview Transcript" });
  const transcriptBounds = await transcript.boundingBox();
  const quillBounds = await quillPanel.boundingBox();
  expect(quillBounds?.x).toBeGreaterThan(transcriptBounds?.x ?? Infinity);
  await expect(quillPanel).toHaveCSS("position", "sticky");
  await page.getByRole("button", { name: "Trade-offs", exact: true }).click();
  await expect(quillPanel.getByText(/Name one trade-off/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Trade-offs", exact: true })).toHaveAttribute("aria-pressed", "true");

  // 9. Answer question & 10. Receive follow-up
  await page
    .getByLabel(/Your Response/i)
    .fill("Clients send an Idempotency-Key header stored in PostgreSQL.");
  await page.getByRole("button", { name: /Submit Answer/i }).click();
  await expect(
    page.getByText(/How do you handle concurrent retries with the same idempotency key\?/i),
  ).toBeVisible();

  // 14. Pause & resume interrupted session from Dashboard
  await page.getByRole("button", { name: /Save & Pause/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByText(/Resume Interrupted Sessions/i)).toBeVisible();
  await page.getByRole("link", { name: /^Resume$/i }).click();
  await expect(
    page.getByText(/How do you handle concurrent retries with the same idempotency key\?/i),
  ).toBeVisible();

  // 11. Complete interview
  await page
    .getByLabel(/Your Response/i)
    .fill("Use a unique index with atomic insert and row lock.");
  await page.getByRole("button", { name: /Submit Answer/i }).click();
  await expect(page.getByText(/Interview Completed/i)).toBeVisible();
  await expect(quillPanel.getByText(/You made it through/)).toBeVisible();
  await expect(mascot).toHaveAttribute("data-quill-state", "celebrating");

  // 12. Generate feedback in the drawer and reopen it as a full report.
  await page.getByRole("button", { name: "Open feedback" }).click();
  const drawer = page.getByRole("dialog", { name: "Interview feedback" });
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "Generate full feedback" }).click();
  await expect(drawer.getByRole("img", { name: "Interview score: 86%" })).toBeVisible();
  await drawer.getByText("Example of a stronger answer", { exact: true }).click();
  await expect(drawer.locator("details[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await page.getByRole("link", { name: /Generate & View Evaluation Report/i }).click();
  await expect(page.getByText("86/100").first()).toBeVisible();
  await expect(page.getByText("Strong Hire")).toBeVisible();

  // 13. Export JSON report
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Export JSON/i }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toContain("mocklith-report-");
  if (hosted) {
    await page.goto("/dashboard");
    const hub = page.getByRole("region", { name: "Your job search" });
    await expect(hub.getByText("Practice RFC idempotency draft details")).toBeVisible();
    await hub.getByRole("link", { name: "Open your feedback" }).click();
    await expect(page.getByText("86/100").first()).toBeVisible();
  }
});

}
