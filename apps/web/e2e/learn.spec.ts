import { expect, test, type Page } from "@playwright/test";

const lesson = (id: string, title: string, level: string, extra = {}) => ({
  id, title, level, teach: `${title}. Use \`print\` to show a value.`, language: "javascript",
  code: "console.log(1 + 2);", output: "3", question: `Why does ${title.toLowerCase()} matter?`, answer: "It explains what the program does.", ...extra,
});
const python = {
  id: "python", title: "Python", group: "languages", summary: "Write clear Python.", aliases: ["Python"],
  lessons: [lesson("names", "Names", "basic"), lesson("loops", "Loops", "basic"), lesson("generators", "Generators", "intermediate"), lesson("threads", "Threads", "advanced")],
};
const docker = { ...python, id: "docker", title: "Docker", group: "devops", summary: "Pack an app.", aliases: ["Docker"] };
const problem = {
  id: "double-it", title: "Double it", level: "basic", topic: "arrays", function: "double_it(number: int) -> int",
  statement: "Return twice the number that you get.", examples: [{ input: "number = 2", output: "4" }],
  test_cases: [
    { id: "1", name: "Example 1", stdin: "2\n", expected_stdout: "4", hidden: false },
    { id: "2", name: "Hidden case 2", stdin: "-3\n", expected_stdout: "-6", hidden: true },
  ],
  hints: ["Add the number to itself."], approach: "Multiply by two.", solution: "def double_it(number):\n    return number * 2",
  starters: Object.fromEntries(["python", "javascript", "typescript", "java", "cpp", "go"].map((name) => [name,
    "function doubleIt(number) {\n  // Write your code here.\n}\nconst line = require('fs').readFileSync(0, 'utf8');\nconsole.log(String(doubleIt(Number(line))));\n"])),
};

async function serve(page: Page) {
  await page.route("**/health", (route) => route.fulfill({ json: { status: "ok", dependencies: { database: "ok", code_runner: "ok" } } }));
  await page.route("**/api/v1/coach/local-model", (route) => route.fulfill({ json: { model: "", installed: false } }));
  await page.route("**/api/v1/coach/curriculum", (route) => route.fulfill({ json: {
    tracks: [python, docker].map((track) => ({ ...track, lessons: track.lessons.map(({ id, title, level }) => ({ id, title, level })) })),
    topics: [{ id: "arrays", title: "Arrays", summary: "Lists of values.", problems: [{ id: problem.id, title: problem.title, level: problem.level }] }],
  } }));
  await page.route("**/api/v1/coach/curriculum/python", (route) => route.fulfill({ json: python }));
  await page.route("**/api/v1/coach/problems/double-it", (route) => route.fulfill({ json: problem }));
  // Without a code runner, the browser runs JavaScript itself. The editor falls back to a text box.
  await page.route("**/api/v1/coding/execute", (route) => route.fulfill({ status: 503, json: { detail: "The code runner is not answering." } }));
  await page.route("https://cdn.jsdelivr.net/**", (route) => route.abort());
}

test("a student follows a plan, runs a lesson's code and gets the answer graded", async ({ page }) => {
  await serve(page);
  await page.route("**/api/v1/coach/check", (route) => {
    const request = route.request().postDataJSON();
    expect(request).toMatchObject({ track: "python", lesson: "loops", answer: "A loop repeats work for each value." });
    expect(request).not.toHaveProperty("teach");
    return route.fulfill({ json: {
      rating: "ready", grade: 88, scores: { understanding: 4, reasoning: 3, clarity: 3 }, gaps: [],
      worked: "You said what repeats.", improve: "Name the end of the loop.", example: "A loop repeats.", next_step: "Try a while loop.",
    } });
  });

  await page.goto("/coach");
  await expect(page).toHaveURL(/\/learn$/);
  await page.getByLabel("Job you are preparing for").selectOption("fresher");
  await page.getByRole("link", { name: /Next in Python/ }).click();
  await expect(page.getByRole("heading", { name: "Names", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByText(/in your browser/)).toBeVisible();
  await expect(page.getByLabel("Output")).toHaveText(/3/);
  await expect(page.getByRole("button", { name: "Grade my answer" })).toBeHidden();
  await page.getByRole("button", { name: "Show the answer" }).click();
  await page.getByRole("button", { name: /I knew this/ }).click();
  await expect(page.getByRole("heading", { name: "Loops", level: 1 })).toBeVisible();

  await page.goto("/settings/providers");
  await expect(page.getByText("Online", { exact: true }).filter({ visible: true })).toBeVisible();
  await page.getByLabel("Provider", { exact: true }).selectOption("groq");
  await page.getByLabel(/API Key/i).fill("gsk-mock-learn-test");
  await page.getByRole("button", { name: "Save Configuration" }).click();
  await expect(page.getByText(/Saved "Groq Config" locally/)).toBeVisible();
  await page.goto("/learn/python/loops");
  await page.getByLabel("Your answer").fill("A loop repeats work for each value.");
  await page.reload();
  await expect(page.getByLabel("Your answer")).toHaveValue("A loop repeats work for each value.");
  await page.getByRole("button", { name: "Grade my answer" }).click();
  await expect(page.getByText("88", { exact: true })).toBeVisible();

  await page.goto("/learn/python");
  await expect(page.getByRole("button", { name: "Basic 2 of 2 done, Go to" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/learn/python/generators");
});

test("a student solves a problem, and a wrong or endless answer is caught", async ({ page }) => {
  await serve(page);
  await page.goto("/learn/problems");
  await page.getByRole("link", { name: /Double it/ }).click();
  await page.getByLabel("Coding language").selectOption("javascript");
  const editor = page.getByLabel("Code editor");
  const answer = (body: string) => editor.fill(problem.starters.javascript.replace("// Write your code here.", body));

  await answer("return number + 2;");
  await page.getByRole("button", { name: "Run the tests" }).click();
  await expect(page.getByText("Tests Passed: 1/2")).toBeVisible();
  await expect(page.getByText("Failed on a hidden case")).toBeVisible();

  await answer("while (true) {}");
  await page.getByRole("button", { name: "Run the tests" }).click();
  await expect(page.getByText(/more than 5 seconds/).first()).toBeVisible({ timeout: 15000 });

  await answer("return number * 2;");
  await page.getByRole("button", { name: "Run the tests" }).click();
  await expect(page.getByText("Tests Passed: 2/2")).toBeVisible();
  await expect(page.getByText(/Every test passed/)).toBeVisible();
  await page.waitForTimeout(500);
  await page.reload();
  await expect(editor).toHaveValue(/return number \* 2;/);
  await page.getByRole("link", { name: "All problems" }).first().click();
  await expect(page.getByText("1 of 1 solved")).toBeVisible();
});

test("a resume adds its subjects to the plan without leaving the browser", async ({ page }) => {
  await serve(page);
  await page.goto("/resume");
  await page.getByLabel("Resume text").fill("Asha Rao\nTechnical skills: Python, Docker\nBuilt a service.");
  await page.getByRole("button", { name: "Study these skills" }).click();
  await expect(page.getByText("2 subjects from your resume are in your plan now.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Your plan" }).getByRole("link")).toHaveCount(2);
  await page.getByRole("button", { name: "Remove the subjects I added" }).click();
  await expect(page.getByRole("region", { name: "Your plan" })).toBeHidden();
});
