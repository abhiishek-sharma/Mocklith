"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, Minus, Plus } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { BackLink, Loading, MarkIcon } from "@/components/learn/parts";
import { Stage } from "@/components/learn/stage";
import { Button } from "@/components/ui/button";
import { GOALS, isDone, type Lesson, lessonKey, levelNames, LEVELS, type Subject, subjectProgress, useCurriculum } from "@/lib/learn";
import { useProgress } from "@/lib/learn-progress";

function SubjectView({ subject }: { subject: Subject<Lesson> }) {
  const { coach, marks, save } = useProgress();
  const progress = subjectProgress(subject, marks);
  const next = subject.lessons.find((lesson) => !isDone(marks, lessonKey(subject.id, lesson.id)));
  const inGoal = GOALS[coach?.goal ?? ""]?.subjects.includes(subject.id);
  const added = coach?.subjects?.includes(subject.id);

  return (
    <div className="max-w-4xl space-y-8">
      <div className="overflow-hidden rounded-2xl bg-brand p-4 text-white sm:p-7">
        <Stage levels={progress.levels} standing={progress.current} pickLabel="Go to"
          onPick={(level) => document.getElementById(LEVELS[level])?.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
          })} />
        <div className="mx-auto mt-5 flex max-w-lg flex-col gap-2 sm:flex-row sm:justify-center">
          {next && (
            <Link href={`/learn/${subject.id}/${next.id}`} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-white px-5 font-semibold text-brand hover:bg-neutral-100 focus-visible:outline-white">
              {progress.done ? "Continue" : "Start the first lesson"} <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          )}
          {!inGoal && (
            <Button size="lg" variant="ghost" className="border border-white/40 text-base text-white hover:bg-white/10 hover:text-white" onClick={() => void save((current) => ({
              ...current,
              subjects: added ? current.subjects?.filter((id) => id !== subject.id) : [...(current.subjects ?? []), subject.id],
            }))}>
              {added ? <><Minus className="size-4" /> Remove from my plan</> : <><Plus className="size-4" /> Add to my plan</>}
            </Button>
          )}
        </div>
      </div>

      {LEVELS.map((level) => (
        <section key={level} id={level} aria-labelledby={`${level}-title`} className="scroll-mt-20">
          <h2 id={`${level}-title`} className="text-lg font-semibold">{levelNames[level]}</h2>
          <ol className="mt-2 divide-y border-y">
            {subject.lessons.filter((lesson) => lesson.level === level).map((lesson) => (
              <li key={lesson.id}>
                <Link href={`/learn/${subject.id}/${lesson.id}`} className="flex min-h-14 items-center gap-3 py-2 hover:text-brand">
                  <MarkIcon mark={marks?.[lessonKey(subject.id, lesson.id)]} />
                  <span className="min-w-0 flex-1 font-medium break-words">{lesson.title}</span>
                  <ArrowRight className="size-4 shrink-0 text-slate-500" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}

export default function SubjectPage() {
  const { track } = useParams<{ track: string }>();
  const { data, error, retry } = useCurriculum<Subject<Lesson>>(`curriculum/${encodeURIComponent(track)}`);
  return (
    <AppShell title={data?.title ?? "Learn"} subtitle={data?.summary}
      back={<BackLink href="/learn">Learn</BackLink>}>
      {data ? <SubjectView subject={data} /> : <Loading error={error} retry={retry} />}
    </AppShell>
  );
}
