"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { CheckCircle2, Code2, Loader2, Play, XCircle } from "lucide-react";
import { Alert } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, Textarea } from "@/components/ui/input";
import { API_BASE_URL } from "@/lib/api-client";
import { readBrandColor } from "@/lib/theme";
import type { CodingLanguage, CodingTask } from "@/types/mocklith";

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
    execution_time_ms: number;
  }>;
}

export function CodingWorkspace({
  task,
  defaultLanguage = "python",
  onAttachSolution,
}: {
  task: CodingTask;
  defaultLanguage?: CodingLanguage;
  onAttachSolution: (submission: {
    language: CodingLanguage;
    code: string;
    stdout: string;
    stderr: string;
    passedTests: number;
    totalTests: number;
  }) => void;
}) {
  const initialLang = task.recommendedLanguage || defaultLanguage;
  const [language, setLanguage] = useState<CodingLanguage>(initialLang);
  const [code, setCode] = useState<string>(
    task.starterCode[initialLang] || DEFAULT_TEMPLATES[initialLang],
  );
  const [customStdin, setCustomStdin] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<ExecutionOutput | null>(null);
  const [execError, setExecError] = useState<string | null>(null);
  const [attached, setAttached] = useState(false);

  function handleLanguageChange(nextLang: CodingLanguage) {
    setLanguage(nextLang);
    setCode(task.starterCode[nextLang] || DEFAULT_TEMPLATES[nextLang]);
    setResult(null);
    setAttached(false);
  }

  async function runCode(withTests: boolean) {
    setRunning(true);
    setExecError(null);
    try {
      const resp = await fetch(`${API_BASE_URL}/api/v1/coding/execute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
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
        }),
      });
      if (!resp.ok) {
        const body = await resp.json().catch(() => ({}));
        throw new Error(body.detail || `Execution failed (${resp.status})`);
      }
      const data = (await resp.json()) as ExecutionOutput;
      setResult(data);
    } catch (err) {
      setExecError(err instanceof Error ? err.message : "Code execution error");
    } finally {
      setRunning(false);
    }
  }

  function handleAttach() {
    onAttachSolution({
      language,
      code,
      stdout: result?.stdout ?? "",
      stderr: result?.stderr ?? "",
      passedTests: result?.passed_tests ?? 0,
      totalTests: result?.total_tests ?? task.testCases.length,
    });
    setAttached(true);
  }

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
          <MonacoEditor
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
            value={code}
            onChange={(val) => {
              setCode(val ?? "");
              setAttached(false);
            }}
            options={{
              minimap: { enabled: false },
              fontSize: 13,
              scrollBeyondLastLine: false,
              automaticLayout: true,
            }}
          />
        </div>

        {task.testCases.length === 0 && (
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700" htmlFor="customStdin">
              Standard Input (stdin)
            </label>
            <Textarea
              id="customStdin"
              rows={2}
              value={customStdin}
              onChange={(e) => setCustomStdin(e.target.value)}
              placeholder="Optional stdin passed to your program..."
            />
          </div>
        )}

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

          <Button type="button" variant="primary" size="sm" onClick={handleAttach}>
            {attached ? "Solution Attached ✓" : "Attach Solution to Answer"}
          </Button>
        </div>

        {execError && <Alert variant="error">{execError}</Alert>}

        {result && (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant={result.status === "ok" ? "success" : "destructive"}>
                  {result.status}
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
                {result.test_results.map((tc) => (
                  <div
                    key={tc.id}
                    className="flex items-center justify-between rounded border border-slate-200 bg-white px-3 py-2"
                  >
                    <div className="flex items-center gap-2">
                      {tc.passed ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      ) : (
                        <XCircle className="h-4 w-4 text-red-600" />
                      )}
                      <span className="font-medium text-slate-800">{tc.name}</span>
                    </div>
                    <span className="text-slate-500">
                      {tc.passed ? "Passed" : `Expected "${tc.expected_stdout.trim()}", got "${tc.stdout.trim()}"`}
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
