"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { BackLink, Loading, MarkIcon } from "@/components/learn/parts";
import { Progress } from "@/components/ui/feedback";
import { type Catalog, countDone, levelNames, LEVELS, problemKey, type Topic, useCurriculum } from "@/lib/learn";
import { useProgress } from "@/lib/learn-progress";
import { cn } from "@/lib/utils";
import type { LessonLevel } from "@/types/mocklith";

const levelColors: Record<LessonLevel, string> = {
  basic: "text-emerald-800", intermediate: "text-amber-800", advanced: "text-red-800",
};

function Problems({ topics }: { topics: Topic[] }) {
  const { marks } = useProgress();
  const [level, setLevel] = useState<LessonLevel | "all">("all");
  const keys = topics.flatMap((topic) => topic.problems.map((problem) => problemKey(problem.id)));
  const solved = countDone(marks, keys);

  return (
    <div className="max-w-4xl space-y-8">
      <div className="space-y-4">
        <div className="space-y-2">
          <p className="text-sm font-medium">{solved} of {keys.length} solved</p>
          <Progress label="Problems solved" value={100 * solved / keys.length} />
        </div>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Level">
          {(["all", ...LEVELS] as const).map((id) => (
            <button key={id} type="button" aria-pressed={level === id} onClick={() => setLevel(id)}
              className={cn("min-h-11 shrink-0 cursor-pointer rounded-full border px-4 whitespace-nowrap sm:min-h-10 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                level === id ? "border-brand bg-brand text-white" : "bg-white text-slate-700 hover:border-brand")}>
              {id === "all" ? "All levels" : levelNames[id]}
            </button>
          ))}
        </div>
      </div>

      {topics.map((topic) => {
        const problems = topic.problems.filter((problem) => level === "all" || problem.level === level);
        if (!problems.length) return null;
        return (
          <section key={topic.id} aria-labelledby={topic.id}>
            <h2 id={topic.id} className="text-lg font-semibold">{topic.title}</h2>
            <p className="mt-0.5 text-sm text-slate-600">{topic.summary}</p>
            <ul className="mt-2 divide-y border-y">
              {problems.map((problem) => (
                <li key={problem.id}>
                  <Link href={`/learn/problems/${problem.id}`} className="flex min-h-14 items-center gap-3 py-2 hover:text-brand">
                    <MarkIcon mark={marks?.[problemKey(problem.id)]} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium break-words">{problem.title}</span>
                      <span className={cn("block text-xs", levelColors[problem.level])}>{levelNames[problem.level]}</span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-slate-500" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

export default function ProblemsPage() {
  const { data, error, retry } = useCurriculum<Catalog>("curriculum");
  return (
    <WorkspacePage guidance="Choose a pattern, try the problem, and use the tests to check your answer." title="DSA problems" subtitle="The patterns interviewers use most. Write one function, then run the tests."
      back={<BackLink href="/learn">Learn</BackLink>}>
      {data ? <Problems topics={data.topics} /> : <Loading error={error} retry={retry} />}
    </WorkspacePage>
  );
}
