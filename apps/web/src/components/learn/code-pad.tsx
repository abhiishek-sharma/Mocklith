"use client";

import { useState } from "react";
import { Loader2, Pencil, Play, RotateCcw } from "lucide-react";
import { CodeEditor } from "@/components/code-editor";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { runCode, type ExecutionOutput } from "@/lib/run-code";
import type { Block } from "@/lib/learn";
import type { CodingLanguage } from "@/types/mocklith";

/** Mocklith runs programs that need nothing but the language itself. */
const PACKAGES = /^\s*(?:import|from)\s+(?:numpy|pandas|scipy|sklearn|fastapi|flask|django|sqlalchemy|pytest|pydantic|torch|requests|httpx)\b/m;
const RUNNABLE = new Set(["python", "javascript", "typescript", "java", "cpp", "go"]);
const names: Record<string, string> = {
  python: "Python", javascript: "JavaScript", typescript: "TypeScript", java: "Java", cpp: "C++", c: "C",
  go: "Go", csharp: "C#", fsharp: "F#", vbnet: "Visual Basic", rust: "Rust", sql: "SQL", bash: "Terminal", yaml: "YAML",
  json: "JSON", jsx: "JSX", tsx: "TSX", css: "CSS", html: "HTML", php: "PHP", http: "HTTP", hcl: "HCL", nasm: "Assembly",
  objectivec: "Objective-C", ocaml: "OCaml", matlab: "MATLAB", cobol: "COBOL", powershell: "PowerShell", graphql: "GraphQL",
  promql: "PromQL", ini: "INI", xml: "XML", toml: "TOML", cmake: "CMake", jcl: "JCL", jql: "JQL", dax: "DAX", text: "Text", dockerfile: "Dockerfile",
  kotlin: "Kotlin", swift: "Swift", ruby: "Ruby", perl: "Perl", makefile: "Makefile", diff: "Diff", nginx: "Nginx", svg: "SVG", csv: "CSV",
};

/** What an empty program needs before the student's first line. */
const STARTERS: Record<string, string> = {
  python: "# Write your code here.\n",
  javascript: "// Write your code here.\n",
  typescript: "// Write your code here.\n",
  java: "import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        // Write your code here.\n    }\n}\n",
  cpp: "#include <iostream>\n#include <string>\n#include <vector>\nusing namespace std;\n\nint main() {\n    // Write your code here.\n}\n",
  go: "package main\n\nimport \"fmt\"\n\nfunc main() {\n\t// Write your code here.\n\tfmt.Println()\n}\n",
};

/** The language to try an exercise in, when its solution is a program that Mocklith can run. */
export function exerciseLanguage(solution: Block[]): string | undefined {
  return solution.find((block) => block.kind === "code" && block.output && canRun(block.language, block.text))?.language;
}

function canRun(language: string, code: string): boolean {
  return RUNNABLE.has(language) && !(language === "python" && PACKAGES.test(code));
}

const block = "overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-neutral-100";

/** An empty editor under an exercise. */
export function PracticePad({ language }: { language: string }) {
  const [open, setOpen] = useState(false);
  return open ? <div className="w-full min-w-0"><CodePad language={language} code={STARTERS[language]} output="" practice /></div>
    : <Button variant="outline" size="lg" onClick={() => setOpen(true)}><Pencil className="size-4" /> Write it in {names[language]}</Button>;
}

/** A lesson's example. Complete programs in a language Mocklith can run open in an editor. */
export function CodePad({ language, code, output, practice }: { language: string; code: string; output: string; practice?: boolean }) {
  const [draft, setDraft] = useState(code);
  const [editing, setEditing] = useState(!!practice);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<ExecutionOutput>();
  const [error, setError] = useState("");
  const runnable = practice || (output !== "" && canRun(language, code));
  const shown = result ? result.stdout : draft === code ? output : "";

  async function run() {
    setRunning(true);
    setError("");
    try {
      setResult(await runCode(language as CodingLanguage, draft, ""));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The code could not be run.");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-xl bg-[#202020]">
        <div className="flex min-h-11 items-center justify-between gap-2 border-b border-white/10 py-1 pr-1.5 pl-4 text-xs text-neutral-300">
          <span>{names[language] ?? language[0].toUpperCase() + language.slice(1)}</span>
          {runnable && (
            <span className="flex gap-1">
              {practice ? null : editing ? (
                <Button variant="ghost" size="sm" className="min-h-9 text-neutral-200 hover:bg-white/10 hover:text-white" onClick={() => {
                  setDraft(code);
                  setEditing(false);
                  setResult(undefined);
                }}><RotateCcw className="size-3.5" /> Reset</Button>
              ) : (
                <Button variant="ghost" size="sm" className="min-h-9 text-neutral-200 hover:bg-white/10 hover:text-white" onClick={() => setEditing(true)}>
                  <Pencil className="size-3.5" /> Edit
                </Button>
              )}
              <Button size="sm" className="min-h-9 bg-white text-slate-900 hover:bg-neutral-200" disabled={running || !draft.trim()} onClick={() => void run()}>
                {running ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />} Run
              </Button>
            </span>
          )}
        </div>
        {editing
          ? <CodeEditor language={language} code={draft} onChange={(next) => { setDraft(next); setResult(undefined); }}
              height={Math.min(460, Math.max(180, 36 + 19 * code.split("\n").length))} />
          : <pre tabIndex={0} aria-label="Example code" className={block}><code>{draft}</code></pre>}
        {(shown || result) && (
          <div className="border-t border-white/10" aria-live="polite">
            <p className="px-4 pt-3 text-xs text-neutral-300">
              Output{result && ` · ${result.execution_time_ms} ms${result.in_browser ? ", in your browser" : ""}`}
            </p>
            <pre tabIndex={0} aria-label="Output" className={block}><code>{shown || (result?.stderr ? "" : "The program printed nothing.")}</code>
              {result?.stderr && <code className="block whitespace-pre-wrap text-red-300">{result.stderr}</code>}</pre>
          </div>
        )}
      </div>
      {error && <Alert variant="error">{error}</Alert>}
    </div>
  );
}
