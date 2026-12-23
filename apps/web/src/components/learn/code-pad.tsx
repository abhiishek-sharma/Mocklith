"use client";

import { useState } from "react";
import { Loader2, Pencil, Play, RotateCcw } from "lucide-react";
import { CodeEditor } from "@/components/code-editor";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { runCode, type ExecutionOutput } from "@/lib/run-code";
import type { CodingLanguage } from "@/types/mocklith";

const RUNNABLE = new Set(["python", "javascript", "typescript", "java", "cpp", "go"]);
const names: Record<string, string> = {
  python: "Python", javascript: "JavaScript", typescript: "TypeScript", java: "Java", cpp: "C++", c: "C",
  go: "Go", csharp: "C#", fsharp: "F#", vbnet: "Visual Basic", rust: "Rust", sql: "SQL", bash: "Terminal", yaml: "YAML",
  json: "JSON", jsx: "JSX", tsx: "TSX", css: "CSS", html: "HTML", php: "PHP", http: "HTTP", hcl: "HCL", nasm: "Assembly",
  objectivec: "Objective-C", ocaml: "OCaml", matlab: "MATLAB", cobol: "COBOL", powershell: "PowerShell", graphql: "GraphQL",
  promql: "PromQL", ini: "INI", xml: "XML", toml: "TOML", cmake: "CMake", jcl: "JCL", jql: "JQL", dax: "DAX", text: "Text",
};

const block = "overflow-x-auto p-4 font-mono text-[13px] leading-relaxed text-neutral-100";

/** A lesson's example. Complete programs in a language Mocklith can run open in an editor. */
export function CodePad({ language, code, output }: { language: string; code: string; output: string }) {
  const [draft, setDraft] = useState(code);
  const [editing, setEditing] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<ExecutionOutput>();
  const [error, setError] = useState("");
  const runnable = RUNNABLE.has(language) && output !== "";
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
              {editing ? (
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
