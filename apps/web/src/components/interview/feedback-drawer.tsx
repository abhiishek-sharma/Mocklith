"use client";

import { useId, useRef, useState } from "react";
import { X } from "lucide-react";
import { QuillMascot } from "@/components/QuillMascot";
import { TactileButton } from "@/components/ui/button";
import { AssessmentWait } from "@/components/ui/assessment-wait";
import { AnswerRecap } from "@/components/interview/answer-recap";
import { ScoreRing, SkillBar } from "@/components/ui/score";
import { StrongerAnswer } from "@/components/workspace/score-overview";
import type { InterviewReport, InterviewTurn } from "@/types/mocklith";

export function FeedbackDrawer({ assessment: saved, report, onGenerate, onReview, completed, turns }: {
  turns: InterviewTurn[];
  assessment?: InterviewTurn["evaluationSnapshot"];
  report?: InterviewReport;
  onGenerate: () => Promise<void>;
  onReview?: () => Promise<InterviewTurn["evaluationSnapshot"]>;
  completed: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [generating, setGenerating] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [review, setReview] = useState<InterviewTurn["evaluationSnapshot"]>();
  const assessment = saved ?? review;
  const [error, setError] = useState("");

  return (
    <>
      <TactileButton variant="secondary" onClick={() => dialog.current?.showModal()}>Open feedback</TactileButton>
      <dialog ref={dialog} aria-labelledby={title}
        className="editorial-panel fixed inset-0 m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-2xl overflow-hidden p-0 text-ink backdrop:bg-ink/45 open:flex open:flex-col open:motion-safe:animate-[drawer-rise_.22s_ease-out]"
        onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <div className="flex shrink-0 items-center justify-between gap-3 px-4 pt-4 pb-3 sm:px-6 sm:pt-5">
          <h2 id={title} className="display-title text-xl sm:text-2xl">Interview feedback</h2>
          <TactileButton variant="ghost" size="icon" aria-label="Close feedback" onClick={() => dialog.current?.close()}>
            <X className="size-5" aria-hidden="true" />
          </TactileButton>
        </div>
        <div role="region" aria-label="Feedback details" tabIndex={0}
          className="min-h-0 space-y-4 overflow-y-auto overscroll-contain px-4 pb-4 [overflow-wrap:anywhere] sm:px-6 sm:pb-6">
          {report ? (
            <>
              <div className="flex items-center gap-3">
                <ScoreRing value={report.overallScore} label="Interview score" />
                <div><p className="font-bold">{report.roleTitle}</p><p className="text-sm text-body">{report.simulatedAssessmentNotice}</p></div>
              </div>
              {report.competencyScores.map(({ competency, score }, index) => <SkillBar key={index} label={competency} value={score} />)}
              <StrongerAnswer report={report} />
            </>
          ) : assessment ? (
            <>
              <div className="flex items-center gap-3">
                <ScoreRing value={assessment.scoreHint} label="Latest answer score" />
                <div><p className="font-bold">Latest answer</p><p className="text-sm text-body">{assessment.evidenceSummary}</p></div>
              </div>
              {assessment.gapsDetected.length > 0 && (
                <ul className="list-disc space-y-1 rounded-xl bg-sand p-4 pl-8 text-sm text-body">
                  {assessment.gapsDetected.map((gap, index) => <li key={index}>{gap}</li>)}
                </ul>
              )}
            </>
          ) : onReview ? (
            <div className="space-y-3">
              <p className="text-sm text-body">Review your latest answer now or keep practicing and get a full report at the end.</p>
              <TactileButton variant="secondary" disabled={reviewing || generating} onClick={async () => {
                setReviewing(true);
                setError("");
                try { setReview(await onReview()); }
                catch (cause) { setError(cause instanceof Error ? cause.message : "Could not review this answer."); }
                finally { setReviewing(false); }
              }}>
                {reviewing ? "Reviewing answer…" : "Review this answer"}
              </TactileButton>
            </div>
          ) : <p className="text-sm text-body">No individual answers were scored in this session.</p>}
          {!report && (completed ? (
            <TactileButton variant="primary" disabled={generating || reviewing} onClick={async () => {
              setGenerating(true);
              setError("");
              try { await onGenerate(); }
              catch (cause) { setError(cause instanceof Error ? cause.message : "Could not generate the report."); }
              finally { setGenerating(false); }
            }}>
              {generating ? "Generating report…" : "Generate full feedback"}
            </TactileButton>
          ) : <p className="text-sm text-body">Stronger answer examples are available in the report after you finish.</p>)}
          {generating && <QuillMascot mood="thinking" message="I’m reviewing your answers for the full report." />}
          {(generating || reviewing) && <AssessmentWait />}
          {error && <p className="text-sm text-red-800" role="alert">{error}</p>}
          {!report && (completed || reviewing || error) && <AnswerRecap turns={turns} />}
        </div>
      </dialog>
    </>
  );
}
