import { afterEach, expect, it, vi } from "vitest";
import { runCode } from "./run-code";

afterEach(() => vi.unstubAllGlobals());

const answer = (status: number, body: object) => vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status })));

it("returns what the code runner says", async () => {
  answer(200, { status: "ok", stdout: "3\n", test_results: [] });
  expect(await runCode("java", "class Main {}", "")).toMatchObject({ status: "ok", stdout: "3\n" });
});

it("does not hide a busy code runner behind the browser", async () => {
  answer(503, { detail: "Many people are running code right now. Your code is safe, try again in a moment." });
  await expect(runCode("python", "print(1)", "")).rejects.toThrow("Many people");
});

it("says which languages still run when the code runner is off", async () => {
  answer(503, { detail: "The code runner is not answering." });
  await expect(runCode("java", "class Main {}", "")).rejects.toThrow("Python and JavaScript run in your browser");
});
