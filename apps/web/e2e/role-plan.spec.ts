import { expect, type Page, test } from "@playwright/test";

test.skip(!process.env.MOCKLITH_LIVE_PLAN, "Requires the local Mocklith API");
const role = `About Outmarket
Outmarket is an AI platform for insurance.
What You’ll Get
Remote-first flexibility.
About The Role
We are hiring a Software Engineer to build AI-powered features across our product and technical stack.
What You’ll Do
- Build product features powered by LLMs, including retrieval-augmented generation (RAG), embeddings and semantic search, prompt design, structured output, and tool-using agents.
- Work hands-on with the mechanics of AI systems: chunking and embedding documents, vector stores and retrieval, context construction, and evaluating output quality.
- Build the backend services, data pipelines, and product UI that turn these AI capabilities into reliable, production-grade features.
- Turn messy real-world insurance data into trustworthy, source-cited product capabilities.
- Collaborate across product, sales, and customer success to ship high-leverage work.
What We’re Looking For
- 1 to 3 years of software engineering experience.
- Proficiency in Python and/or TypeScript and comfort with SQL.
BONUS IF YOU HAVE
- Experience with React, Postgres, or cloud platforms.`;

async function configure(page: Page, jd: string) {
  await page.goto("/practice");
  await page.getByLabel("Job Description Text").fill(jd);
  await page.getByRole("button", { name: "Analyze JD & Continue" }).click();
  await page.getByRole("button", { name: "Skip Experience Submission" }).click();
  await page.getByRole("button", { name: "Configure Interview & Generate Plan" }).click();
  await expect(page.getByText(/15 primary questions across/)).toBeVisible();
}

async function begin(page: Page) {
  await page.getByRole("button", { name: "Start Interview" }).click();
  await page.getByRole("button", { name: "Begin Interview" }).click({ timeout: 20000 });
}

test("duration, role-specific plan, progress and adaptive follow-up survive navigation", async ({ page }, info) => {
  await configure(page, role);
  const duration = page.getByLabel("Interview duration");
  for (const [minutes, questions] of [[15, 4], [30, 8], [90, 21], [60, 15]]) {
    await duration.selectOption(String(minutes));
    await expect(duration).toHaveValue(String(minutes));
    await expect(page.getByRole("button", { name: "Start Interview" })).toBeDisabled();
    await page.getByRole("button", { name: "Regenerate Interview Plan" }).click();
    await expect(page.getByText(new RegExp(questions + " primary questions across"))).toBeVisible();
    await expect(page.getByText("Interview Plan: Software Engineer (~" + minutes + " min)")).toBeVisible();
  }
  await expect(page.getByText("Stage 1: Retrieval and search")).toBeVisible();
  await expect(page.getByText(/Stage \d+: Frontend engineering/)).toHaveCount(0);
  await expect(page.getByText(/Stage \d+: Applied coding/)).toBeVisible();
  await page.screenshot({ path: info.outputPath("plan.png"), fullPage: true });
  await begin(page);
  await expect(page.getByText(/A commercial insurance policy is longer/).first()).toBeVisible();
  await page.getByPlaceholder("Type your answer").fill("I would split the document into 500 token chunks and store embeddings in Pinecone.");
  await page.getByRole("button", { name: "Submit Answer" }).click();
  await expect(page.getByText("Question 1 of 15 · Follow-up")).toBeVisible();
  await expect(page.getByText(/different chunk size/).first()).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Skip question" }).click();
  await expect(page.getByText("Question 2 of 15", { exact: true })).toBeVisible();
  await expect(page.getByText(/A table spans two pages/).first()).toBeVisible();
});

test("unfamiliar job uses actual work on mobile", async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await configure(page, "Museum Curator\nResponsibilities\nInspect rare manuscripts for damage.\nCoordinate exhibitions with lenders.\nRequirements\nAttention to detail.");
  await expect(page.getByText(/Stage 1: Role responsibilities/)).toBeVisible();
  await begin(page);
  await expect(page.getByText(/Inspect rare manuscripts/).first()).toBeVisible();
  await page.getByRole("button", { name: "Skip question" }).click();
  await expect(page.getByText(/Coordinate exhibitions with lenders/).first()).toBeVisible();
  await expect(page.getByText("Question 2 of 15", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const current = page.locator("p").filter({ hasText: /Coordinate exhibitions with lenders/ }).last();
  await expect.poll(async () => {
    const question = await current.boundingBox();
    const response = await page.getByText("Your Response", { exact: true }).boundingBox();
    return question && response && question.y >= 68 && question.y + question.height < response.y - 15;
  }).toBe(true);
  await page.screenshot({ path: info.outputPath("curator.png") });
});

test("an account executive selling AI gets sales decisions, not implementation tasks", async ({ page }) => {
  await configure(page, `Enterprise Account Executive
About us
Build automated assistants with RAG, LLMs and vector databases.
Responsibilities
Demonstrate AI agents and LLMs to buyers.
Qualify leads and close deals with enterprise customers.
Collaborate with frontend engineers to prepare product demos.
Manage the sales pipeline and revenue forecasts.
Preferred skills
React and Python`);
  const stages = page.getByText(/^Stage \d+:/);
  await expect(page.getByText(/Stage \d+: Commercial decisions/)).toBeVisible();
  expect((await stages.allTextContents()).join(" ")).not.toMatch(
    /Frontend engineering|Language models|Retrieval and search|Agents and tool use|Applied coding/,
  );
  await begin(page);
  await expect(page.getByText(/pain point the buyer|twice as many leads/).first()).toBeVisible();
  await expect(page.getByText("Question 1 of 15", { exact: true })).toBeVisible();
});

test("working alongside frontend engineers does not switch a Java role to frontend", async ({ page }) => {
  await configure(page, `Java Developer
Responsibilities
Collaborate with frontend engineers to maintain backend services.
Implement caching strategies to reduce service latency.
Manage authentication and API contracts.
Required skills
Java and SQL`);
  await expect(page.getByText(/Stage \d+: Production systems/)).toBeVisible();
  await expect(page.getByText(/Stage \d+: Data and SQL/)).toBeVisible();
  await expect(page.getByText(/Stage \d+: Frontend engineering/)).toHaveCount(0);
});

test("flattened data engineering posting keeps the right duties and skips benefits", async ({ page }) => {
  await configure(page, `Job Title: Data Engineer
Job Description Responsible for daily reporting feeds.Key ResponsibilitiesDevelop and maintain data pipelines using Azure Databricks.Manage ETL workflows and data warehouse loads.Implement transformations in SQL.Collaborate with BI teams to support Tableau and reporting platforms.BenefitsLearn React and Python.`);
  await expect(page.getByText(/Stage \d+: Data engineering/)).toBeVisible();
  await expect(page.getByText(/Stage \d+: Data and SQL/)).toBeVisible();
  await expect(page.getByText(/Stage \d+: (Analytics|Production systems|Frontend engineering)/)).toHaveCount(0);
  await begin(page);
  await expect(page.locator("p").filter({ hasText: /downstream results|overnight load/ }).first()).toBeVisible();
});
