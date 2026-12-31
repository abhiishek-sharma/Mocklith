"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowRight, ListChecks, Minus, Plus } from "lucide-react";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { ChapterFold } from "@/components/learn/contents";
import { BackLink, Loading } from "@/components/learn/parts";
import { Stage } from "@/components/learn/stage";
import { Button, buttonVariants } from "@/components/ui/button";
import { GOALS, isDone, lessonKey, levelNames, LEVELS, type Outline, studyTime, subjectProgress, useCurriculum } from "@/lib/learn";
import { useProgress } from "@/lib/learn-progress";
import { cn } from "@/lib/utils";

function CourseView({ course }: { course: Outline }) {
  const { coach, marks, save } = useProgress();
  const lessons = course.chapters.flatMap((chapter) => chapter.lessons);
  const progress = subjectProgress({ id: course.id, lessons }, marks);
  const next = lessons.find((lesson) => !isDone(marks, lessonKey(course.id, lesson.id)));
  const current = course.chapters.find((chapter) => next && chapter.lessons.includes(next));
  const inGoal = GOALS[coach?.goal ?? ""]?.subjects.includes(course.id);
  const added = coach?.subjects?.includes(course.id);

  return (
    <div className="max-w-4xl space-y-8">
      <div className="overflow-hidden rounded-2xl border border-edge bg-sage p-4 shadow-tactile sm:p-7">
        <Stage levels={progress.levels} standing={progress.current} pickLabel="Go to"
          onPick={(level) => document.getElementById(LEVELS[level])?.scrollIntoView({
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
          })} />
        <div className="mx-auto mt-5 flex max-w-lg flex-col gap-2 sm:flex-row sm:justify-center">
          {next && (
            <Link href={`/learn/${course.id}/${next.id}`} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-white px-5 font-semibold text-brand hover:bg-neutral-100 focus-visible:outline-brand">
              {progress.done ? "Continue" : "Start the first lesson"} <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          )}
          {!inGoal && (
            <Button size="lg" variant="ghost" className="border border-brand/25 text-base text-brand hover:bg-white" onClick={() => void save((state) => ({
              ...state,
              subjects: added ? state.subjects?.filter((id) => id !== course.id) : [...(state.subjects ?? []), course.id],
            }))}>
              {added ? <><Minus className="size-4" /> Remove from my plan</> : <><Plus className="size-4" /> Add to my plan</>}
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-slate-700">
          {course.chapters.length} chapters, {lessons.length} lessons, {studyTime(course.minutes)}
          {progress.done > 0 && <span className="font-semibold text-slate-950"> · {progress.done} done</span>}
        </p>
        <Link href={`/learn/${course.id}/revise`} className={cn(buttonVariants({ variant: "outline" }), "self-start")}>
          <ListChecks className="size-4" aria-hidden="true" /> Revision sheet
        </Link>
      </div>

      {LEVELS.map((level) => (
        <section key={level} id={level} aria-labelledby={`${level}-title`} className="scroll-mt-20">
          <h2 id={`${level}-title`} className="text-lg font-semibold">{levelNames[level]}</h2>
          <div className="mt-2 divide-y border-y">
            {course.chapters.map((chapter, index) => chapter.level === level && (
              <ChapterFold key={chapter.title} track={course.id} chapter={chapter} number={index + 1} marks={marks} open={chapter === current} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function CoursePage() {
  const { track } = useParams<{ track: string }>();
  const { data, error, retry } = useCurriculum<Outline>(`curriculum/${encodeURIComponent(track)}`);
  return (
    <WorkspacePage title={data?.title ?? "Learn"} subtitle={data?.summary}
      back={<BackLink href="/learn">Learn</BackLink>}>
      {data ? <CourseView course={data} /> : <Loading error={error} retry={retry} />}
    </WorkspacePage>
  );
}
