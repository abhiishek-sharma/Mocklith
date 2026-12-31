"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import { CodingWorkspace } from "@/components/interview/coding-workspace";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { BackLink, Loading, MarkIcon, Prose } from "@/components/learn/parts";
import { buttonVariants } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { type Catalog, isDone, levelNames, type Problem, problemKey, useCurriculum } from "@/lib/learn";
import { useProgress } from "@/lib/learn-progress";
import { cn } from "@/lib/utils";
import { useAppStore } from "@/stores/app-store";
import type { CodingTask, InterviewDraft } from "@/types/mocklith";

function readDraft(key: string): InterviewDraft | undefined {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? undefined;
  } catch {
    return undefined;
  }
}

function ProblemView({ problem, next }: { problem: Problem; next?: { id: string; title: string } }) {
  const defaultLanguage = useAppStore((state) => state.preferences.defaultCodingLanguage);
  const { marks, mark } = useProgress();
  const key = problemKey(problem.id);
  const draftKey = `mocklith-code-${problem.id}`;
  const [draft] = useState(() => readDraft(draftKey));
  const [solved, setSolved] = useState(false);
  const [hints, setHints] = useState(0);
  const saving = useRef(0);
  const task = useMemo<CodingTask>(() => ({
    id: problem.id,
    title: "Your code",
    prompt: "Fill in the function. The rest reads the input and prints your answer.",
    competency: "",
    recommendedLanguage: "python",
    starterCode: problem.starters,
    testCases: problem.test_cases.map((test) => ({ ...test, expectedStdout: test.expected_stdout })),
  }), [problem]);

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:grid-rows-[auto_1fr]">
      <section aria-label="Problem" className="min-w-0 space-y-5">
        <p className="flex items-center gap-3 text-sm text-slate-600"><MarkIcon mark={marks?.[key]} /> {levelNames[problem.level]}</p>
        <Prose text={problem.statement} className="text-base leading-relaxed" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
          {problem.examples.map((example, index) => (
            <div key={index} className="min-w-0 rounded-xl border bg-white p-4">
              <h2 className="text-sm font-semibold">Example {index + 1}</h2>
              <dl className="mt-2 space-y-1 font-mono text-[13px] leading-relaxed break-words">
                <div><dt className="sr-only">Input</dt><dd>{example.input}</dd></div>
                <div><dt className="mr-1 inline text-slate-600">returns</dt><dd className="inline font-semibold">{example.output}</dd></div>
              </dl>
            </div>
          ))}
        </div>
      </section>

      <div className="min-w-0 space-y-4 xl:col-start-2 xl:row-span-2 xl:row-start-1">
      <CodingWorkspace task={task} defaultLanguage={defaultLanguage} draft={draft} editorHeight={440}
        onDraftChange={(change) => {
          window.clearTimeout(saving.current);
          saving.current = window.setTimeout(() => {
            try {
              localStorage.setItem(draftKey, JSON.stringify(change));
            } catch {
              // A full or blocked storage only costs the draft.
            }
          }, 300);
        }}
        onTested={(result) => {
          const passed = result.total_tests > 0 && result.passed_tests === result.total_tests;
          setSolved(passed);
          if (passed) void mark(key, "done");
          else if (!isDone(marks, key)) void mark(key, "again");
        }} />

      {solved && (
        <Alert variant="success" className="flex flex-wrap items-center justify-between gap-3">
          <span className="font-semibold">Every test passed. Say out loud how it works and what it costs in time and memory.</span>
          <Link href={next ? `/learn/problems/${next.id}` : "/learn/problems"} className={cn(buttonVariants(), "whitespace-normal")}>
            {next ? `Next: ${next.title}` : "All problems"} <ArrowRight className="size-4" />
          </Link>
        </Alert>
      )}
      </div>

      <section aria-label="Help" className="min-w-0 self-start divide-y border-y">
        <div className="py-3">
          {problem.hints.slice(0, hints).map((hint, index) => <p key={index} className="mb-3 leading-relaxed"><strong className="font-semibold">Hint {index + 1}:</strong> {hint}</p>)}
          {hints < problem.hints.length && (
            <button type="button" className="min-h-10 cursor-pointer text-sm font-medium text-brand hover:underline" onClick={() => setHints(hints + 1)}>
              Show {hints ? "another" : "a"} hint
            </button>
          )}
        </div>
        <details className="py-3">
          <summary className="cursor-pointer text-sm font-medium text-brand">Show the solution</summary>
          <Prose text={problem.approach} className="mt-3 leading-relaxed" />
          <pre tabIndex={0} aria-label="Solution in Python" className="mt-4 overflow-x-auto rounded-xl bg-sand p-4 font-mono text-[13px] leading-relaxed text-ink"><code>{problem.solution}</code></pre>
        </details>
      </section>
    </div>
  );
}

export default function ProblemPage() {
  const { problem: id } = useParams<{ problem: string }>();
  const { data, error, retry } = useCurriculum<Problem>(`problems/${encodeURIComponent(id)}`);
  const { data: catalog } = useCurriculum<Catalog>("curriculum");
  const all = catalog?.topics.flatMap((topic) => topic.problems) ?? [];
  const next = all[all.findIndex((problem) => problem.id === id) + 1];
  return (
    <WorkspacePage guidance="Run your solution against the tests, then use the hints if you get stuck." title={data?.title ?? "DSA problem"} back={<BackLink href="/learn/problems">All problems</BackLink>}>
      {data ? <ProblemView key={data.id} problem={data} next={all.length ? next : undefined} /> : <Loading error={error} retry={retry} />}
    </WorkspacePage>
  );
}
