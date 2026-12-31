"use client";

import { useState } from "react";
import { CheckCircle2, Code2, Loader2, Play, XCircle } from "lucide-react";
import { Alert } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CodeEditor } from "@/components/code-editor";
import { Select, Textarea } from "@/components/ui/input";
import { runCode as execute, type ExecutionOutput } from "@/lib/run-code";
import type { CodingLanguage, CodingTask, InterviewDraft } from "@/types/mocklith";

const DEFAULT_TEMPLATES: Record<CodingLanguage, string> = {
  python: "import sys\n\ndef solve():\n    data = sys.stdin.read().strip()\n    print(data)\n\nif __name__ == '__main__':\n    solve()\n",
  javascript: "const fs = require('fs');\nconst input = fs.readFileSync(0, 'utf8').trim();\nconsole.log(input);\n",
  typescript: "import * as fs from 'fs';\nconst input: string = fs.readFileSync(0, 'utf8').trim();\nconsole.log(input);\n",
  java: "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        if (sc.hasNextLine()) System.out.println(sc.nextLine());\n    }\n}\n",
  cpp: "#include <iostream>\n#include <string>\nusing namespace std;\n\nint main() {\n    string s;\n    if (getline(cin, s)) cout << s << endl;\n    return 0;\n}\n",
  go: "package main\n\nimport (\n\t\"bufio\"\n\t\"fmt\"\n\t\"os\"\n)\n\nfunc main() {\n\tscanner := bufio.NewScanner(os.Stdin)\n\tif scanner.Scan() {\n\t\tfmt.Println(scanner.Text())\n\t}\n}\n",
};

const STATUS_LABELS: Record<string, string> = {
  ok: "Finished",
  compile_error: "Did not compile",
  runtime_error: "Runtime error",
  timeout: "Timed out",
  unavailable: "Language not installed",
};

export interface CodeSubmission {
  language: CodingLanguage;
  code: string;
  stdout: string;
  stderr: string;
  passedTests: number;
  /** 0 when the attached code has not been run against the test cases. */
  totalTests: number;
}

/** The code a task opens with, before the candidate types anything. */
export function starterCode(task: CodingTask, language: CodingLanguage): string {
  return task.starterCode[language] || DEFAULT_TEMPLATES[language];
}

export function initialLanguage(task: CodingTask, defaultLanguage: CodingLanguage): CodingLanguage {
  // Python is the unset default, so only another choice overrides the interviewer's suggestion.
  return defaultLanguage !== "python" ? defaultLanguage : task.recommendedLanguage || "python";
}

function describeCase(tc: ExecutionOutput["test_results"][number], hidden: boolean): string {
  if (tc.passed) return "Passed";
  if (tc.exit_code !== 0) return tc.stderr.startsWith("Not run") ? "Not run" : "Stopped with an error";
  return hidden
    ? "Failed on a hidden case"
    : `Expected "${tc.expected_stdout.trim()}", got "${tc.stdout.trim()}"`;
}

export function CodingWorkspace({
  task,
  defaultLanguage = "python",
  draft,
  attached = false,
  editorHeight = 320,
  onDraftChange,
  onAttachSolution,
  onTested,
  onRunningChange,
}: {
  task: CodingTask;
  defaultLanguage?: CodingLanguage;
  draft?: InterviewDraft;
  attached?: boolean;
  editorHeight?: number;
  onDraftChange: (draft: Pick<InterviewDraft, "language" | "code">) => void;
  /** Given in an interview, where the code goes along with an answer. */
  onAttachSolution?: (submission: CodeSubmission) => void;
  onTested?: (result: ExecutionOutput) => void;
  onRunningChange?: (running: boolean) => void;
}) {
  const [language, setLanguage] = useState<CodingLanguage>(
    draft?.language ?? initialLanguage(task, defaultLanguage),
  );
  // Each language keeps its own code, so looking at another one loses nothing.
  const [codeByLanguage, setCodeByLanguage] = useState(draft?.code ?? {});
  const code = codeByLanguage[language] ?? starterCode(task, language);
  const [customStdin, setCustomStdin] = useState(onAttachSolution ? "" : task.testCases[0]?.stdin ?? "");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<ExecutionOutput | null>(null);
  const [testedCode, setTestedCode] = useState<{ code: string; result: ExecutionOutput } | null>(null);
  const [execError, setExecError] = useState<string | null>(null);

  function attach(nextLanguage: CodingLanguage, nextCode: string) {
    // Results only count for the exact code they came from.
    const tested = testedCode?.code === nextCode ? testedCode.result : null;
    onAttachSolution?.({
      language: nextLanguage,
      code: nextCode,
      stdout: tested?.stdout ?? "",
      stderr: tested?.stderr ?? "",
      passedTests: tested?.passed_tests ?? 0,
      totalTests: tested?.total_tests ?? 0,
    });
  }

  function handleLanguageChange(nextLanguage: CodingLanguage) {
    setLanguage(nextLanguage);
    setResult(null);
    onDraftChange({ language: nextLanguage, code: codeByLanguage });
    if (attached) attach(nextLanguage, codeByLanguage[nextLanguage] ?? starterCode(task, nextLanguage));
  }

  function handleCodeChange(nextCode: string) {
    const next = { ...codeByLanguage, [language]: nextCode };
    setCodeByLanguage(next);
    onDraftChange({ language, code: next });
    // An attached solution follows later edits, so an old version is never sent by mistake.
    if (attached) attach(language, nextCode);
  }

  async function runCode(withTests: boolean) {
    if (!code.trim()) {
      setExecError("Write some code before running it.");
      return;
    }
    setRunning(true);
    onRunningChange?.(true);
    setExecError(null);
    try {
      const data = await execute(language, code, customStdin, withTests ? task.testCases.map((tc) => ({
        id: tc.id, name: tc.name, stdin: tc.stdin, expected_stdout: tc.expectedStdout,
      })) : []);
      setResult(data);
      if (data.total_tests > 0) {
        setTestedCode({ code, result: data });
        onTested?.(data);
        if (attached) {
          onAttachSolution?.({
            language,
            code,
            stdout: data.stdout,
            stderr: data.stderr,
            passedTests: data.passed_tests,
            totalTests: data.total_tests,
          });
        }
      }
    } catch (err) {
      setExecError(err instanceof Error ? err.message : "Code execution error");
    } finally {
      setRunning(false);
      onRunningChange?.(false);
    }
  }

  const wrongAnswer =
    result?.status === "runtime_error" &&
    result.test_results.length > 0 &&
    result.test_results.every((tc) => tc.exit_code === 0);
  const hiddenCases = new Set(task.testCases.filter((tc) => tc.hidden).map((tc) => tc.id));

  return (
    <Card>
      <CardHeader className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Code2 className="h-4 w-4 text-brand" />
            {task.title}
          </CardTitle>
          <CardDescription className="mt-1 whitespace-pre-wrap">{task.prompt}</CardDescription>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Select
            aria-label="Coding language"
            className="w-36"
            value={language}
            onChange={(e) => handleLanguageChange(e.target.value as CodingLanguage)}
          >
            <option value="python">Python</option>
            <option value="javascript">JavaScript</option>
            <option value="typescript">TypeScript</option>
            <option value="java">Java</option>
            <option value="cpp">C++</option>
            <option value="go">Go</option>
          </Select>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        <div className="overflow-hidden rounded-lg border border-slate-300">
          <CodeEditor key={language} language={language} code={code} onChange={handleCodeChange} height={editorHeight} />
        </div>

        {onAttachSolution ? (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="customStdin">
                Standard input for Run Code
              </label>
              <Textarea
                id="customStdin"
                rows={2}
                value={customStdin}
                onChange={(e) => setCustomStdin(e.target.value)}
                placeholder="Optional stdin passed to your program..."
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={running}
                  onClick={() => void runCode(false)}
                >
                  {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                  Run Code
                </Button>
                {task.testCases.length > 0 && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={running}
                    onClick={() => void runCode(true)}
                  >
                    Run Test Cases ({task.testCases.length})
                  </Button>
                )}
              </div>

              <Button type="button" variant="primary" size="sm" onClick={() => attach(language, code)}>
                {attached ? "Solution Attached ✓" : "Attach Solution to Answer"}
              </Button>
            </div>
          </>
        ) : (
          <>
            <Button type="button" size="lg" className="w-full sm:w-auto" disabled={running} onClick={() => void runCode(true)}>
              {running ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4" />} Run the tests
            </Button>
            <details>
              <summary className="cursor-pointer text-sm font-medium text-brand">Try your own input</summary>
              <div className="mt-2 space-y-2">
                <Textarea aria-label="Your own input" rows={3} className="font-mono" value={customStdin} onChange={(event) => setCustomStdin(event.target.value)} />
                <Button type="button" variant="outline" disabled={running} onClick={() => void runCode(false)}><Play className="size-4" /> Run once</Button>
              </div>
            </details>
          </>
        )}

        {execError && <Alert variant="error">{execError}</Alert>}

        {result && (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant={result.status === "ok" ? "success" : "destructive"}>
                  {wrongAnswer ? "Wrong answer" : STATUS_LABELS[result.status] ?? result.status}
                </Badge>
                <span className="text-slate-600">
                  Exit {result.exit_code} · {result.execution_time_ms} ms{result.in_browser && " · ran in your browser"}
                </span>
              </div>
              {result.total_tests > 0 && (
                <span className="font-semibold text-slate-800">
                  Tests Passed: {result.passed_tests}/{result.total_tests}
                </span>
              )}
            </div>

            {result.stdout && (
              <div>
                <p className="font-semibold text-slate-700">Stdout</p>
                <pre className="mt-1 overflow-x-auto rounded bg-neutral-900 p-2 text-slate-100">
                  {result.stdout}
                </pre>
              </div>
            )}

            {result.stderr && (
              <div>
                <p className="font-semibold text-red-700">Stderr</p>
                <pre className="mt-1 overflow-x-auto rounded bg-red-950 p-2 text-red-100">
                  {result.stderr}
                </pre>
              </div>
            )}

            {result.test_results.length > 0 && (
              <div className="space-y-1.5">
                {wrongAnswer && onAttachSolution && (
                  <p className="text-slate-600">
                    The AI wrote these tests, so a test can be wrong. You can still submit your code and explain why.
                  </p>
                )}
                {result.test_results.map((tc, index) => (
                  <div
                    key={index}
                    className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded border border-slate-200 bg-white px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      {tc.passed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-600" />
                      )}
                      <span className="font-medium text-slate-800">{tc.name}</span>
                    </div>
                    <span className="min-w-0 break-words text-slate-600">
                      {describeCase(tc, hiddenCases.has(tc.id))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
