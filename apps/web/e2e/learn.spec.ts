import { expect, test, type Page } from "@playwright/test";

const block = (kind: string, extra = {}) => ({ kind, text: "", items: [], rows: [], language: "", output: "", ...extra });
const lesson = (id: string, title: string, level: string) => ({ id, title, level, minutes: 6 });
const chapters = [
  { title: "First steps", level: "basic", lessons: [lesson("names", "Names", "basic"), lesson("loops", "Loops", "basic")] },
  { title: "Lazy values", level: "intermediate", lessons: [lesson("generators", "Generators", "intermediate")] },
  { title: "Concurrency", level: "advanced", lessons: [lesson("threads", "Threads", "advanced")] },
];
const lines = chapters.flatMap((chapter) => chapter.lessons.map((item) => ({ ...item, chapter: chapter.title })));
const summary = ({ id, title, level }: { id: string; title: string; level: string }) => ({ id, title, level });
const lessonPage = (index: number) => ({
  ...lines[index], track_title: "Python", position: index + 1, total: lines.length,
  previous: lines[index - 1] ? summary(lines[index - 1]) : null, next: lines[index + 1] ? summary(lines[index + 1]) : null,
  blocks: [
    block("text", { text: `${lines[index].title}. Use \`print\` to show a **value**.` }),
    block("heading", { text: "How it works" }),
    block("table", { rows: [["Part", "Meaning"], ["`x`", "a name"]] }),
    block("code", { language: "javascript", text: "console.log(1 + 2);", output: "3" }),
  ],
  exercises: [{ task: [block("text", { text: "Print the number 7." })], solution: [block("code", { language: "javascript", text: "console.log(7);", output: "7" })] }],
  points: ["A name points at an object."],
  questions: [
    { question: `Why does ${lines[index].title.toLowerCase()} matter?`, answer: "It explains what the program does." },
    { question: "What happens without it?", answer: "The program stops with an error." },
  ],
});
const python = {
  id: "python", title: "Python", group: "languages", summary: "Write clear Python.", aliases: ["Python"], minutes: 24,
  lessons: lines.map(summary),
};
const outline = { id: "python", title: "Python", group: "languages", summary: "Write clear Python.", minutes: 24, chapters };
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
    tracks: [python, docker],
    topics: [{ id: "arrays", title: "Arrays", summary: "Lists of values.", problems: [{ id: problem.id, title: problem.title, level: problem.level }] }],
  } }));
  await page.route("**/api/v1/coach/curriculum/python", (route) => route.fulfill({ json: outline }));
  for (const [index, { id }] of lines.entries()) {
    await page.route(`**/api/v1/coach/curriculum/python/${id}`, (route) => route.fulfill({ json: lessonPage(index) }));
  }
  await page.route("**/api/v1/coach/revision/python", (route) => route.fulfill({ json: {
    id: "python", title: "Python", chapters: chapters.map(({ title, lessons }) => ({
      title, lessons: lessons.map((item) => ({ ...summary(item), points: lessonPage(0).points, questions: lessonPage(0).questions })),
    })),
  } }));
  await page.route("**/api/v1/coach/search?*", (route) => route.fulfill({ json: route.request().url().endsWith("q=wait") ? [
    { track: "python", track_title: "Python", lesson: "threads", title: "Threads", level: "advanced", snippet: "…threads wait for each other…" },
  ] : [] }));
  await page.route("**/api/v1/coach/problems/double-it", (route) => route.fulfill({ json: problem }));
  // Without a code runner, the browser runs JavaScript itself. The editor falls back to a text box.
  await page.route("**/api/v1/coding/execute", (route) => route.fulfill({ status: 503, json: { detail: "The code runner is not answering." } }));
  await page.route("https://cdn.jsdelivr.net/**", (route) => route.abort());
}

test("a student follows a plan, runs a lesson's code and gets the answer graded", async ({ page }) => {
  await serve(page);
  await page.route("**/api/v1/coach/check", (route) => {
    const request = route.request().postDataJSON();
    expect(request).toMatchObject({ track: "python", lesson: "loops", question: 0, answer: "A loop repeats work for each value." });
    expect(request).not.toHaveProperty("blocks");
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
  await expect(page.getByText("It explains what the program does.")).toBeVisible();
  await page.getByRole("button", { name: "What happens without it?" }).click();
  await expect(page.getByLabel("Your answer")).toHaveCount(1);
  await page.getByRole("button", { name: "Write it in JavaScript" }).click();
  await page.getByLabel("Code editor").fill("console.log(7);");
  await page.getByRole("region", { name: "Try it yourself" }).getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByRole("region", { name: "Try it yourself" }).getByLabel("Output")).toHaveText(/7/);
  await page.getByRole("button", { name: /I've learned this/ }).click();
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
  const breakdown = page.getByLabel("Score breakdown");
  await expect(breakdown).toContainText("understanding");
  await expect(breakdown).toContainText("4/4");
  await expect(breakdown.getByText("3/4")).toHaveCount(2);
  await page.getByLabel("Your answer").fill("A revised answer");
  await expect(breakdown).toBeHidden();
  await expect(page.getByText("88", { exact: true })).toBeHidden();

  await page.goto("/learn/python");
  await expect(page.getByRole("button", { name: /Basic 2 of 2 lessons, Go to Basic/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/learn/python/generators");
  await expect(page.getByRole("link", { name: /Generators/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Threads/ })).toBeHidden();
});

test("a busy local grader keeps the draft and lets a student retry", async ({ page }) => {
  await serve(page);
  await page.setViewportSize({ width: 375, height: 760 });
  await page.route("**/api/v1/coach/local-model", route => route.fulfill({
    json: { model: "quill", installed: true },
  }));
  let attempts = 0;
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/api/v1/coach/check", async route => {
    expect(route.request().postDataJSON().answer).toBe("I repeat an action for each item.");
    if (++attempts === 1) {
      await gate;
      return route.fulfill({ status: 503, json: { detail: "Please retry." } });
    }
    return route.fulfill({ json: {
      grade: 75, rating: "ready", scores: { understanding: 3, reasoning: 3, clarity: 3 },
      gaps: ["Explain when you stop."], worked: "You identified the action.",
      improve: "Explain when you stop.", example: "An example", next_step: "Repeat.",
    } });
  });
  await page.goto("/learn/python/loops");
  await page.getByLabel("Your answer").fill("I repeat an action for each item.");
  await page.getByRole("button", { name: "Grade my answer" }).click();
  await expect(page.getByText(/Still checking your answer/)).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "Show the answer" }).click();
  await expect(page.getByText("It explains what the program does.")).toBeVisible();
  release();
  await expect(page.getByText(/Your draft is still here/)).toBeVisible();
  await expect(page.getByLabel("Your answer")).toHaveValue("I repeat an action for each item.");
  await page.getByRole("button", { name: "Retry grading" }).click();
  await expect(page.getByLabel("Score breakdown")).toBeVisible();
  await expect(page.getByText("Explain when you stop.")).toHaveCount(1);
  await expect(page.getByText(/Your draft is still here/)).toBeHidden();
  expect(attempts).toBe(2);
  console.log(await page.getByLabel("Score breakdown").innerText());
});

test("a student finds a lesson by what it says and revises a course", async ({ page }) => {
  await serve(page);
  await page.goto("/learn");
  await expect(page.getByText("2 courses with 8 lessons")).toBeVisible();
  const search = page.getByLabel("Search courses and lessons");
  await search.fill("doc");
  await expect(page.getByRole("link", { name: /Docker/ })).toBeVisible();
  await search.fill("zzz");
  await expect(page.getByText("Nothing matches “zzz”.")).toBeVisible();
  await search.fill("wait");
  await page.getByRole("link", { name: /threads wait for each other/ }).click();
  await expect(page.getByRole("heading", { name: "Threads", level: 1 })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Contents" }).click();
  const contents = page.getByRole("dialog", { name: "Contents" });
  await contents.getByText("First steps").click();
  await contents.getByRole("link", { name: /Loops/ }).click();
  await expect(page.getByRole("heading", { name: "Loops", level: 1 })).toBeVisible();
  await expect(contents).toBeHidden();

  await page.goto("/learn/python");
  await page.getByRole("link", { name: "Revision sheet" }).click();
  await expect(page.getByRole("heading", { name: "Python revision sheet" })).toBeVisible();
  await expect(page.getByText("8 questions.")).toBeVisible();
  const answer = page.getByText("The program stops with an error.").first();
  await expect(answer).toBeHidden();
  await page.getByText("What happens without it?").first().click();
  await expect(answer).toBeVisible();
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

test("visited lessons survive a curriculum outage and fresh lessons can retry", async ({ page }) => {
  await serve(page);
  await page.goto("/learn/python/names");
  await expect(page.getByRole("heading", { name: "Names", level: 1 })).toBeVisible();
  await page.route("**/api/v1/coach/curriculum/**", (route) => route.abort());
  await page.reload();
  await expect(page.getByRole("heading", { name: "Names", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Show the answer" }).click();
  await expect(page.getByText("It explains what the program does.")).toBeVisible();
  await page.goto("/learn/python/loops");
  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeVisible();
  await page.unroute("**/api/v1/coach/curriculum/**");
  await retry.click();
  await expect(page.getByRole("heading", { name: "Loops", level: 1 })).toBeVisible();
});
