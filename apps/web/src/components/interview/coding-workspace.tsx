"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { CheckCircle2, Code2, Loader2, Play, XCircle } from "lucide-react";
import { Alert } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/input";
import { postJson } from "@/lib/api-client";
import { readBrandColor } from "@/lib/theme";
import type { CodingLanguage, CodingTask, InterviewDraft } from "@/types/mocklith";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-80 items-center justify-center rounded-lg border border-slate-200 bg-neutral-900 text-xs text-slate-300">
      Loading Monaco Editor...
    </div>
  ),
});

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

interface ExecutionOutput {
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
  attached,
  onDraftChange,
  onAttachSolution,
}: {
  task: CodingTask;
  defaultLanguage?: CodingLanguage;
  draft?: InterviewDraft;
  attached: boolean;
  onDraftChange: (draft: Pick<InterviewDraft, "language" | "code">) => void;
  onAttachSolution: (submission: CodeSubmission) => void;
}) {
  const [language, setLanguage] = useState<CodingLanguage>(
    draft?.language ?? initialLanguage(task, defaultLanguage),
  );
  // Each language keeps its own code, so looking at another one loses nothing.
  const [codeByLanguage, setCodeByLanguage] = useState(draft?.code ?? {});
  const code = codeByLanguage[language] ?? starterCode(task, language);
  const [customStdin, setCustomStdin] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<ExecutionOutput | null>(null);
  const [testedCode, setTestedCode] = useState<{ code: string; result: ExecutionOutput } | null>(null);
  const [execError, setExecError] = useState<string | null>(null);
  const [editorFailed, setEditorFailed] = useState(false);

  useEffect(() => {
    let active = true;
    // The editor itself is downloaded on first use. Offline, a plain text box still works.
    void import("@monaco-editor/react").then(({ loader }) =>
      loader.init().catch(() => {
        if (active) setEditorFailed(true);
      }),
    );
    return () => {
      active = false;
    };
  }, []);

  function attach(nextLanguage: CodingLanguage, nextCode: string) {
    // Results only count for the exact code they came from.
    const tested = testedCode?.code === nextCode ? testedCode.result : null;
    onAttachSolution({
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
    setExecError(null);
    try {
      const data = await postJson<ExecutionOutput>(
        "/api/v1/coding/execute",
        {
          language,
          code,
          stdin: withTests ? "" : customStdin,
          test_cases: withTests
            ? task.testCases.map((tc) => ({
                id: tc.id,
                name: tc.name,
                stdin: tc.stdin,
                expected_stdout: tc.expectedStdout,
              }))
            : [],
        },
        "Execution failed",
      );
      setResult(data);
      if (data.total_tests > 0) {
        setTestedCode({ code, result: data });
        if (attached) {
          onAttachSolution({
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
          {editorFailed ? (
            <Textarea
              aria-label="Code editor"
              className="h-80 rounded-none border-0 bg-neutral-900 font-mono text-neutral-100 hover:border-0 focus-visible:bg-neutral-900 sm:text-[13px]"
              spellCheck={false}
              value={code}
              onChange={(e) => handleCodeChange(e.target.value)}
            />
          ) : (
          <MonacoEditor
            key={language}
            height="320px"
            language={language}
            theme="mocklith"
            beforeMount={(monaco) => {
              const brand = readBrandColor();
              monaco.editor.defineTheme("mocklith", {
                base: "vs-dark",
                inherit: false,
                rules: [
                  { token: "comment", foreground: "a3a3a3" },
                  { token: "keyword", foreground: "e5e5e5", fontStyle: "bold" },
                  { token: "number", foreground: "d9bd87" },
                  { token: "string", foreground: "a6bf9c" },
                  { token: "type", foreground: "d4d4d4", fontStyle: "italic" },
                ],
                colors: {
                  "editor.background": "#202020",
                  "editor.foreground": "#f5f5f5",
                  "editor.selectionBackground": brand,
                  "editor.inactiveSelectionBackground": "#404040",
                  "editorSuggestWidget.selectedBackground": brand,
                  "editorSuggestWidget.highlightForeground": "#f5f5f5",
                  focusBorder: "#f5f5f5",
                },
              });
            }}
            // The editor owns its text. Feeding each edit back as `value` drops letters typed meanwhile.
            defaultValue={code}
            onChange={(val) => handleCodeChange(val ?? "")}
            options={{
              minimap: { enabled: false },
              fontSize: 13,
              scrollBeyondLastLine: false,
              automaticLayout: true,
            }}
          />
          )}
        </div>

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

        {execError && <Alert variant="error">{execError}</Alert>}

        {result && (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant={result.status === "ok" ? "success" : "destructive"}>
                  {wrongAnswer ? "Wrong answer" : STATUS_LABELS[result.status] ?? result.status}
                </Badge>
                <span className="text-slate-600">
                  Exit {result.exit_code} · {result.execution_time_ms} ms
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
                {wrongAnswer && (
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
