"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Check, Loader2, RotateCcw } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { CodePad } from "@/components/learn/code-pad";
import { BackLink, Loading, MarkIcon, Prose } from "@/components/learn/parts";
import { Button, buttonVariants } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { Select, Textarea } from "@/components/ui/input";
import { postJson } from "@/lib/api-client";
import { useGrader } from "@/lib/grader";
import { type Lesson, lessonKey, levelNames, type Subject, useCurriculum } from "@/lib/learn";
import { useProgress } from "@/lib/learn-progress";
import { cn } from "@/lib/utils";
import type { CoachFeedback } from "@/types/mocklith";

const ratings = { needs_work: "Needs practice", developing: "Almost there", ready: "Ready for the interview" };

/** Keeps a half-written answer through a refresh, for this tab. */
function useDraft(key: string) {
  const [text, setText] = useState("");
  useEffect(() => setText(sessionStorage.getItem(key) ?? ""), [key]);
  return [text, (next: string) => {
    setText(next);
    if (next) sessionStorage.setItem(key, next);
    else sessionStorage.removeItem(key);
  }] as const;
}

function LessonView({ subject, lesson }: { subject: Subject<Lesson>; lesson: Lesson }) {
  const router = useRouter();
  const key = lessonKey(subject.id, lesson.id);
  const { marks, mark } = useProgress();
  const grader = useGrader();
  const [answer, setAnswer] = useDraft(`mocklith-answer-${key}`);
  const [shown, setShown] = useState(false);
  const [grading, setGrading] = useState(false);
  const [feedback, setFeedback] = useState<CoachFeedback>();
  const [error, setError] = useState("");
  const position = subject.lessons.indexOf(lesson);
  const following = subject.lessons[position + 1];
  const nextHref = following ? `/learn/${subject.id}/${following.id}` : `/learn/${subject.id}`;

  async function grade() {
    setGrading(true);
    setError("");
    try {
      const result = await postJson<CoachFeedback>("/api/v1/coach/check", {
        ...grader.payload, track: subject.id, lesson: lesson.id, answer: answer.trim(),
      }, "The answer could not be graded");
      setFeedback(result);
      setShown(true);
      await mark(key, result.rating === "ready" ? "done" : "again", result.grade);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The answer could not be graded.");
    } finally {
      setGrading(false);
    }
  }

  async function finish(status: "done" | "again") {
    await mark(key, status);
    if (status === "done") setAnswer("");
    router.push(nextHref);
  }

  return (
    <article className="max-w-3xl space-y-8">
      <div className="flex items-center gap-3 text-sm text-slate-600">
        <MarkIcon mark={marks?.[key]} />
        <span>{levelNames[lesson.level]} · lesson {position + 1} of {subject.lessons.length}</span>
      </div>

      <Prose text={lesson.teach} className="text-base leading-relaxed sm:text-lg sm:leading-relaxed" />
      {lesson.code && <CodePad language={lesson.language} code={lesson.code} output={lesson.output} />}

      <section aria-labelledby="question" className="space-y-4 rounded-2xl border bg-white p-4 sm:p-6">
        <h2 id="question" className="text-sm font-semibold text-brand">Interview question</h2>
        <Prose text={lesson.question} className="text-lg leading-snug font-semibold" />
        <label className="block space-y-1.5 text-sm font-medium">
          <span>Your answer</span>
          <Textarea value={answer} maxLength={6500} rows={4} disabled={grading} onChange={(event) => setAnswer(event.target.value)} />
        </label>
        <div className="flex flex-wrap gap-2">
          {!shown && <Button variant="outline" size="lg" onClick={() => setShown(true)}>Show the answer</Button>}
          {grader.available && (
            <Button size="lg" disabled={grading || !answer.trim()} onClick={() => void grade()}>
              {grading && <Loader2 className="size-4 animate-spin" />} {grading ? "Grading…" : feedback ? "Grade again" : "Grade my answer"}
            </Button>
          )}
        </div>
        {grader.ready && !grader.available && (
          <p className="text-sm text-slate-600">
            Add a model in <Link href="/settings/providers" className="font-medium text-brand underline">AI Providers</Link> to have your answer graded, or check it yourself.
          </p>
        )}
        {error && <Alert variant="error">{error}</Alert>}

        {feedback && (
          <div className="space-y-3 border-t pt-4" aria-live="polite">
            <p className="flex items-baseline gap-2"><span className="text-3xl font-bold tabular-nums text-brand">{feedback.grade}</span><span className="text-sm text-slate-600">out of 100 · {ratings[feedback.rating]}</span></p>
            <p><strong className="font-semibold">Good:</strong> {feedback.worked}</p>
            <p><strong className="font-semibold">Change:</strong> {feedback.improve}</p>
            {feedback.gaps.length > 0 && <ul className="list-disc space-y-1 pl-5">{feedback.gaps.map((gap, index) => <li key={index}>{gap}</li>)}</ul>}
          </div>
        )}
        {shown && (
          <div className="space-y-2 border-t pt-4">
            <h3 className="text-sm font-semibold">What a good answer says</h3>
            <Prose text={lesson.answer} className="leading-relaxed" />
          </div>
        )}
      </section>

      <div className="flex flex-col gap-2 sm:flex-row">
        {shown && !feedback ? (
          <>
            <Button size="lg" onClick={() => void finish("done")}><Check className="size-4" /> I knew this, next lesson</Button>
            <Button size="lg" variant="outline" onClick={() => void finish("again")}><RotateCcw className="size-4" /> Show it again later</Button>
          </>
        ) : (
          <Link href={nextHref} className={cn(buttonVariants({ size: "lg", variant: feedback ? "default" : "outline" }), "py-2.5 whitespace-normal")}>
            {following ? `Next: ${following.title}` : `Back to ${subject.title}`} <ArrowRight className="size-4 shrink-0" />
          </Link>
        )}
      </div>

      {grader.options.length > 2 && (
        <details className="border-t pt-3 text-sm">
          <summary className="cursor-pointer font-medium text-slate-700">Model that grades answers</summary>
          <Select aria-label="Model that grades answers" className="mt-2 max-w-md" value={grader.chosen} disabled={!grader.ready || grading}
            onChange={(event) => void grader.choose(event.target.value)}>
            {grader.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </Select>
        </details>
      )}
    </article>
  );
}

export default function LessonPage() {
  const params = useParams<{ track: string; lesson: string }>();
  const { data, error, retry } = useCurriculum<Subject<Lesson>>(`curriculum/${encodeURIComponent(params.track)}`);
  const lesson = data?.lessons.find((item) => item.id === params.lesson);
  return (
    <AppShell title={lesson?.title ?? "Learn"} back={<BackLink href={`/learn/${params.track}`}>{data?.title ?? "Back"}</BackLink>}>
      {data && lesson ? <LessonView key={lesson.id} subject={data} lesson={lesson} />
        : <Loading error={data ? "This lesson is not in the curriculum." : error} retry={retry} />}
    </AppShell>
  );
}
