"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { Inline } from "@/components/learn/parts";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { AssessmentWait } from "@/components/ui/assessment-wait";
import { Textarea } from "@/components/ui/input";
import { postJson } from "@/lib/api-client";
import type { useGrader } from "@/lib/grader";
import type { Question } from "@/lib/learn";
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

/** One interview question: answer it, then compare or have it graded. */
export function QuestionCard({ track, lesson, index, item, open, onToggle, grader, onGraded }: {
  track: string;
  lesson: string;
  index: number;
  item: Question;
  open: boolean;
  onToggle: () => void;
  grader: ReturnType<typeof useGrader>;
  onGraded: (feedback: CoachFeedback) => void;
}) {
  const [answer, setAnswer] = useDraft(`mocklith-answer-${track}/${lesson}-${index}`);
  const [shown, setShown] = useState(false);
  const [grading, setGrading] = useState(false);
  const [feedback, setFeedback] = useState<CoachFeedback>();
  const [error, setError] = useState("");
  const id = `question-${index}`;

  async function grade() {
    setGrading(true);
    setError("");
    try {
      const result = await postJson<CoachFeedback>("/api/v1/coach/check", {
        ...grader.payload, track, lesson, question: index, answer: answer.trim(),
      }, "The answer could not be graded", undefined, grader.payload.use_local_model ? AbortSignal.timeout(165_000) : undefined);
      setFeedback(result);
      setShown(true);
      onGraded(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The answer could not be graded.");
    } finally {
      setGrading(false);
    }
  }

  return (
    <div>
      <h3>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle}
          className="flex min-h-14 w-full cursor-pointer items-start gap-3 py-3.5 text-left leading-snug font-semibold hover:text-brand focus-visible:outline-2 focus-visible:outline-brand">
          <span className="min-w-0 flex-1 break-words"><Inline text={item.question} /></span>
          {feedback && !open && <span className="shrink-0 text-sm text-brand tabular-nums">{feedback.grade}</span>}
          <ChevronDown className={`mt-0.5 size-4 shrink-0 text-slate-500 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </h3>
      {open && (
        <div id={id} className="space-y-4 pb-5">
          <label className="block space-y-1.5 text-sm font-medium">
            <span>Your answer</span>
            <Textarea value={answer} maxLength={6500} rows={4} disabled={grading} onChange={(event) => {
              setAnswer(event.target.value);
              setFeedback(undefined);
              setError("");
            }} />
          </label>
          <div className="flex flex-wrap gap-2">
            {!shown && <Button variant="outline" size="lg" onClick={() => setShown(true)}>Show the answer</Button>}
            {grader.available && (
              <Button size="lg" disabled={grading || !answer.trim()} onClick={() => void grade()}>
                {grading && <Loader2 className="size-4 animate-spin" />} {grading ? "Grading…" : error ? "Retry grading" : feedback ? "Grade again" : "Grade my answer"}
              </Button>
            )}
          </div>
          {grading && <AssessmentWait lesson />}
          {error && <Alert variant="error">{error} Your draft is still here.</Alert>}
          {feedback && (
            <div className="space-y-3 border-t pt-4" aria-live="polite">
              <p className="flex items-baseline gap-2"><span className="text-3xl font-bold tabular-nums text-brand">{feedback.grade}</span><span className="text-sm text-slate-600">out of 100 · {ratings[feedback.rating]}</span></p>
              <dl aria-label="Score breakdown" className="space-y-2 rounded-xl bg-sand p-4">
                {(["understanding", "reasoning", "clarity"] as const).map(dimension => (
                  <div key={dimension} className="flex items-center justify-between gap-3">
                    <dt className="capitalize">{dimension}</dt>
                    <dd className="font-bold tabular-nums text-brand">{feedback.scores[dimension]}/4</dd>
                  </div>
                ))}
              </dl>
              <p>{feedback.worked}</p>
              <p className="font-semibold text-brand">Try this next</p>
              <p>{feedback.improve}</p>
              {feedback.gaps.some(gap => gap !== feedback.improve) && (
                <ul className="list-disc space-y-1 pl-5">
                  {feedback.gaps.filter(gap => gap !== feedback.improve).map((gap, place) => <li key={place}>{gap}</li>)}
                </ul>
              )}
            </div>
          )}
          {shown && (
            <div className="space-y-2 border-t pt-4">
              <h4 className="text-sm font-semibold text-brand">What a good answer says</h4>
              <p className="leading-relaxed"><Inline text={item.answer} /></p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
