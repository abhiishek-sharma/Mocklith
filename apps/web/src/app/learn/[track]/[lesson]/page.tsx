"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, List, RotateCcw, X } from "lucide-react";
import { WorkspacePage } from "@/components/layout/workspace-page";
import { exerciseLanguage, PracticePad } from "@/components/learn/code-pad";
import { ChapterFold } from "@/components/learn/contents";
import { BackLink, Inline, Loading, MarkIcon } from "@/components/learn/parts";
import { QuestionCard } from "@/components/learn/question-card";
import { headingId, Reader } from "@/components/learn/reader";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { useGrader } from "@/lib/grader";
import { type Exercise, type Lesson, lessonKey, levelNames, type Outline, useCurriculum } from "@/lib/learn";
import { useProgress } from "@/lib/learn-progress";
import { cn } from "@/lib/utils";

function ExerciseCard({ exercise, title }: { exercise: Exercise; title: string }) {
  const [shown, setShown] = useState(false);
  const language = exerciseLanguage(exercise.solution);
  return (
    <section aria-label={title} className="space-y-4 rounded-2xl border bg-white p-4 sm:p-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <Reader blocks={exercise.task} className="text-base" />
      <div className="flex flex-wrap gap-2">
        {language && <PracticePad language={language} />}
        {!shown && <Button variant="outline" size="lg" onClick={() => setShown(true)}>Show the solution</Button>}
      </div>
      {shown && (
        <div className="space-y-3 border-t pt-4">
          <h3 className="text-sm font-semibold text-brand">Solution</h3>
          <Reader blocks={exercise.solution} className="text-base" />
        </div>
      )}
    </section>
  );
}

function LessonView({ track, lesson, outline }: { track: string; lesson: Lesson; outline?: Outline }) {
  const router = useRouter();
  const key = lessonKey(track, lesson.id);
  const { marks, mark } = useProgress();
  const grader = useGrader();
  const contents = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(0);
  const chapter = outline?.chapters.find((item) => item.lessons.some(({ id }) => id === lesson.id));
  const headings = lesson.blocks.flatMap((block, index) => block.kind === "heading" ? [{ index, text: block.text }] : []);
  const nextHref = lesson.next ? `/learn/${track}/${lesson.next.id}` : `/learn/${track}`;

  async function finish(status: "done" | "again") {
    await mark(key, status);
    router.push(nextHref);
  }

  return (
    <div className="grid gap-12 xl:grid-cols-[minmax(0,42rem)_minmax(0,17rem)]">
      <article className="min-w-0 max-w-2xl space-y-9">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3 text-sm text-slate-600">
            <MarkIcon mark={marks?.[key]} />
            <span className="min-w-0">
              <span className="block font-medium break-words text-slate-800">{lesson.chapter}</span>
              <span className="block">Lesson {lesson.position} of {lesson.total}<span className="max-sm:hidden"> · {levelNames[lesson.level]}</span> · {lesson.minutes} min</span>
            </span>
          </div>
          <Button variant="outline" className="shrink-0 xl:hidden" disabled={!outline} onClick={() => contents.current?.showModal()}><List className="size-4" /> Contents</Button>
        </div>

        <Reader blocks={lesson.blocks} />

        {lesson.exercises.map((exercise, index) => (
          <ExerciseCard key={index} exercise={exercise} title={lesson.exercises.length > 1 ? `Try it yourself ${index + 1}` : "Try it yourself"} />
        ))}

        <section aria-labelledby="points" className="rounded-2xl bg-brand p-5 text-white sm:p-6">
          <h2 id="points" className="text-lg font-semibold">Key points</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-relaxed marker:text-white/70 [&_code]:bg-white/15 [&_strong]:text-white">
            {lesson.points.map((point) => <li key={point} className="break-words"><Inline text={point} /></li>)}
          </ul>
        </section>

        <section aria-labelledby="questions">
          <h2 id="questions" className="text-lg font-semibold">Interview questions</h2>
          <p className="mt-1 text-sm leading-relaxed text-slate-600">
            Answer in your own words before you look.
            {grader.ready && !grader.available && <> Grading is temporarily unavailable. You can still compare your answer below.</>}
          </p>
          <div className="mt-3 divide-y border-y">
            {lesson.questions.map((item, index) => (
              <QuestionCard key={index} track={track} lesson={lesson.id} index={index} item={item} grader={grader}
                open={open === index} onToggle={() => setOpen(open === index ? -1 : index)}
                onGraded={(feedback) => void mark(key, feedback.rating === "ready" ? "done" : "again", feedback.grade)} />
            ))}
          </div>
          {grader.options.length > 2 && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-medium text-slate-700">Model that grades answers</summary>
              <Select aria-label="Model that grades answers" className="mt-2 max-w-md" value={grader.chosen} disabled={!grader.ready}
                onChange={(event) => void grader.choose(event.target.value)}>
                {grader.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </Select>
            </details>
          )}
        </section>

        <div className="space-y-5 border-t pt-6">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button size="lg" className="text-base" onClick={() => void finish("done")}><Check className="size-4" /> {lesson.next ? "I've learned this, next lesson" : "I've learned this"}</Button>
            <Button size="lg" variant="outline" className="text-base" onClick={() => void finish("again")}><RotateCcw className="size-4" /> Show it again later</Button>
          </div>
          <nav aria-label="Lessons before and after" className="grid gap-3 sm:grid-cols-2">
            {lesson.previous ? (
              <Link href={`/learn/${track}/${lesson.previous.id}`} className="flex min-h-14 items-center gap-3 rounded-lg border bg-white px-4 py-2 hover:border-brand">
                <ArrowLeft className="size-4 shrink-0 text-slate-500" aria-hidden="true" />
                <span className="min-w-0"><span className="block text-xs text-slate-600">Previous</span><span className="block font-medium break-words">{lesson.previous.title}</span></span>
              </Link>
            ) : <span className="hidden sm:block" />}
            {lesson.next && (
              <Link href={nextHref} className="flex min-h-14 items-center justify-between gap-3 rounded-lg border bg-white px-4 py-2 hover:border-brand sm:text-right">
                <span className="min-w-0 flex-1"><span className="block text-xs text-slate-600">Next</span><span className="block font-medium break-words">{lesson.next.title}</span></span>
                <ArrowRight className="size-4 shrink-0 text-slate-500" aria-hidden="true" />
              </Link>
            )}
          </nav>
        </div>
      </article>

      <aside aria-label="Contents" className="hidden xl:block">
        <div className="sticky top-9 max-h-[calc(100dvh-4.5rem)] space-y-7 overflow-y-auto pb-4 text-sm">
          {headings.length > 0 && (
            <nav aria-label="In this lesson">
              <h2 className="font-semibold">In this lesson</h2>
              <ul className="mt-2 border-l">
                {headings.map(({ index, text }) => (
                  <li key={index}><a href={`#${headingId(index)}`} className="block py-1.5 pl-3 leading-snug text-slate-700 hover:text-brand">{text.replaceAll("`", "")}</a></li>
                ))}
              </ul>
            </nav>
          )}
          {chapter && (
            <nav aria-label="In this chapter">
              <h2 className="font-semibold">{chapter.title}</h2>
              <ol className="mt-2 space-y-0.5">
                {chapter.lessons.map((item) => (
                  <li key={item.id}>
                    <Link href={`/learn/${track}/${item.id}`} aria-current={item.id === lesson.id ? "page" : undefined}
                      className={cn("flex items-center gap-2.5 rounded-md py-1.5 pr-1 leading-snug hover:text-brand", item.id === lesson.id ? "font-semibold text-brand" : "text-slate-700")}>
                      <MarkIcon mark={marks?.[lessonKey(track, item.id)]} /> <span className="min-w-0 break-words">{item.title}</span>
                    </Link>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <Button variant="outline" disabled={!outline} onClick={() => contents.current?.showModal()}><List className="size-4" /> All chapters</Button>
        </div>
      </aside>

      <dialog ref={contents} aria-label="Contents" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
        className="fixed inset-x-0 top-auto bottom-0 m-0 mx-auto max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surface p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/40 sm:top-0 sm:my-auto sm:h-fit sm:rounded-3xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-surface py-3 pr-3 pl-5">
          <h2 className="text-lg font-semibold">{lesson.track_title}</h2>
          <Button variant="ghost" size="icon" aria-label="Close contents" onClick={() => contents.current?.close()}><X className="size-5" /></Button>
        </div>
        <div className="divide-y px-4 pb-6">
          {outline?.chapters.map((item, index) => (
            <ChapterFold key={item.title} track={track} chapter={item} number={index + 1} open={item === chapter} current={lesson.id} marks={marks} compact
              onPick={() => contents.current?.close()} />
          ))}
        </div>
      </dialog>
    </div>
  );
}

export default function LessonPage() {
  const params = useParams<{ track: string; lesson: string }>();
  const course = `curriculum/${encodeURIComponent(params.track)}`;
  const { data, error, retry } = useCurriculum<Lesson>(`${course}/${encodeURIComponent(params.lesson)}`);
  const { data: outline } = useCurriculum<Outline>(course);
  return (
    <WorkspacePage guidance="Read the worked example, then try explaining the idea in your own words." title={data?.title ?? "Learn"} back={<BackLink href={`/learn/${params.track}`}>{data?.track_title ?? outline?.title ?? "Back"}</BackLink>}>
      {data ? <LessonView key={data.id} track={params.track} lesson={data} outline={outline} /> : <Loading error={error} retry={retry} />}
    </WorkspacePage>
  );
}
