import { postJson } from "@/lib/api-client";
import type { CodingLanguage } from "@/types/mocklith";

export interface CodeTest { id: string; name: string; stdin: string; expected_stdout: string }

export interface ExecutionOutput {
  status: string;
  stdout: string;
  stderr: string;
  exit_code: number;
  execution_time_ms: number;
  timed_out: boolean;
  passed_tests: number;
  total_tests: number;
  test_results: Array<{
    id: string;
    name: string;
    passed: boolean;
    stdout: string;
    stderr: string;
    expected_stdout: string;
    exit_code: number;
    execution_time_ms: number;
  }>;
  /** The code runner was not there, so the browser ran the code itself. */
  in_browser?: boolean;
}

interface BrowserRun { stdout: string; stderr: string; ms: number; failed_run?: boolean }

const PYODIDE = "https://cdn.jsdelivr.net/npm/pyodide@314.0.8/pyodide.mjs";
const LIMIT_MS = 5000;
const PYTHON_START_MS = 90000;

/** Runs in a worker. It must stand alone, because it is sent there as text. */
const WORKER = `
const MAX = 20000;
let out = "", err = "", broke = false;
const add = (text) => { if (out.length < MAX) out += text; };
const show = (value) => typeof value === "string" ? value : value === undefined ? "undefined"
  : typeof value === "bigint" ? value + "n" : typeof value === "function" ? "[Function]"
  : value instanceof Error ? String(value) : JSON.stringify(value) ?? String(value);
async function javascript(code, stdin) {
  const line = (...items) => add(items.map(show).join(" ") + "\\n");
  const console = { log: line, info: line, debug: line, error: (...items) => { err += items.map(show).join(" ") + "\\n"; } };
  console.warn = console.error;
  const files = { readFileSync: () => stdin };
  const process = { stdin: {}, argv: [], env: {}, exit: () => { throw { stop: true }; }, stdout: { write: (text) => add(String(text)) } };
  const require = (name) => { if (/^(node:)?fs$/.test(name)) return files; throw new Error("This browser cannot load " + name + "."); };
  const Body = Object.getPrototypeOf(async function () {}).constructor;
  try { await new Body("require", "console", "process", code)(require, console, process); }
  catch (cause) { if (!cause?.stop) { broke = true; err += String(cause) + "\\n"; } }
}
let python;
async function runPython(code, stdin) {
  let position = 0;
  const bytes = new TextEncoder().encode(stdin);
  python.setStdin({ read: (buffer) => { const part = bytes.subarray(position, position + buffer.length); buffer.set(part); position += part.length; return part.length; } });
  const decode = new TextDecoder();
  python.setStdout({ write: (part) => { add(decode.decode(part, { stream: true })); return part.length; } });
  const names = python.toPy({ __name__: "__main__" });
  try { python.runPython(code, { globals: names }); python.runPython("import sys; sys.stdout.flush()"); }
  catch (cause) { if (cause.type !== "SystemExit") broke = true, err += String(cause.message).split("\\n").filter((line) => !line.includes("_pyodide")).join("\\n"); }
  finally { names.destroy(); }
}
onmessage = async ({ data }) => {
  try {
    if (data.language === "python") {
      const { loadPyodide } = await import(data.pyodide);
      python = await loadPyodide();
    }
  } catch { postMessage({ failed: true }); return; }
  for (const stdin of data.inputs) {
    postMessage({ started: true });
    out = ""; err = ""; broke = false;
    const from = performance.now();
    await (data.language === "python" ? runPython : javascript)(data.code, stdin);
    postMessage({ stdout: out, stderr: err, ms: Math.round(performance.now() - from), failed_run: broke });
  }
};
`;

/**
 * Run code in a worker made from a data address. Such a worker has no origin of its own, so the code
 * cannot reach saved interviews or keys, and ending the worker stops even an endless loop.
 */
function runInBrowser(language: "python" | "javascript", code: string, inputs: string[]): Promise<Array<BrowserRun | "timeout">> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(`data:text/javascript;charset=utf-8,${encodeURIComponent(WORKER)}`, { type: "module" });
    const results: Array<BrowserRun | "timeout"> = [];
    let timer = 0;
    const finish = (outcome: () => void) => {
      window.clearTimeout(timer);
      worker.terminate();
      outcome();
    };
    const wait = (limit: number, late: () => void) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(late, limit);
    };
    const unavailable = () => finish(() => reject(new Error(language === "python"
      ? "Python could not be loaded. Check your connection and try again."
      : "This browser could not run the code.")));
    worker.onerror = unavailable;
    worker.onmessage = ({ data }) => {
      if (data.failed) return unavailable();
      if (data.started) {
        return wait(LIMIT_MS, () => {
          while (results.length < inputs.length) results.push("timeout");
          finish(() => resolve(results));
        });
      }
      results.push(data);
      if (results.length === inputs.length) finish(() => resolve(results));
    };
    wait(PYTHON_START_MS, unavailable);
    worker.postMessage({ pyodide: PYODIDE, language, code, inputs });
  });
}

/** Ignore trailing spaces on each line and blank lines around the output, as the code runner does. */
const comparable = (output: string) => output.trim().split("\n").map((line) => line.trimEnd()).join("\n");

function toOutput(runs: Array<BrowserRun | "timeout">, tests: CodeTest[]): ExecutionOutput {
  const view = runs.map((run) => run === "timeout"
    ? { stdout: "", stderr: "The code ran for more than 5 seconds and was stopped.", ms: LIMIT_MS, exit_code: 124 }
    : { ...run, exit_code: run.failed_run ? 1 : 0 });
  const test_results = tests.map((test, index) => ({
    ...test,
    ...view[index],
    execution_time_ms: view[index].ms,
    passed: view[index].exit_code === 0 && comparable(view[index].stdout) === comparable(test.expected_stdout),
  }));
  const passed_tests = test_results.filter((result) => result.passed).length;
  const shown = view.find((_, index) => test_results[index] && !test_results[index].passed) ?? view[0];
  const timed_out = runs.includes("timeout");
  const ok = tests.length ? passed_tests === tests.length : shown.exit_code === 0;
  return {
    status: ok ? "ok" : timed_out ? "timeout" : "runtime_error",
    stdout: shown.stdout, stderr: shown.stderr, exit_code: shown.exit_code,
    execution_time_ms: view.reduce((sum, run) => sum + run.ms, 0),
    timed_out, passed_tests, total_tests: tests.length, test_results, in_browser: true,
  };
}

/** Run code with the code runner. Without one, the browser can still run Python and JavaScript. */
export async function runCode(language: CodingLanguage, code: string, stdin: string, tests: CodeTest[] = []): Promise<ExecutionOutput> {
  let failure: Error;
  try {
    const result = await postJson<ExecutionOutput>("/api/v1/coding/execute", {
      language, code, stdin: tests.length ? "" : stdin, test_cases: tests,
    }, "Execution failed");
    if (result.status !== "unavailable") return result;
    failure = new Error(result.stderr || "This language is not installed in the code runner.");
  } catch (cause) {
    failure = cause instanceof Error ? cause : new Error("The code could not be run.");
    // A refused or busy request says so itself. Only a runner that is not there needs another way.
    if (!/not answering|Could not reach/.test(failure.message)) throw failure;
  }
  if (language !== "python" && language !== "javascript") {
    throw new Error(`${failure.message} Python and JavaScript run in your browser without it.`);
  }
  return toOutput(await runInBrowser(language, code, tests.length ? tests.map((test) => test.stdin) : [stdin]), tests);
}
