import type { InterviewTurn } from "@/types/mocklith";

/** Local transcript review stays available when the grading server is busy. */
export function AnswerRecap({ turns }: { turns: InterviewTurn[] }) {
  const pairs = turns.flatMap((answer, index) => {
    const question = turns[index - 1];
    return answer.role === "candidate" && question?.role === "interviewer" && question.questionType !== "wrap_up"
      ? [{ question, answer }] : [];
  });
  if (!pairs.length) return null;
  return (
    <details className="rounded-xl border border-edge bg-white p-4 text-sm [overflow-wrap:anywhere]">
      <summary className="cursor-pointer font-bold text-brand">Review your answers now</summary>
      <p className="my-3 text-body">Self-review on this device. Open a question to compare your response with the prompt. No AI score is needed.</p>
      {pairs.map(({ question, answer }, i) => {
        const skipped = answer.evaluationSnapshot?.evidenceSummary === "Question skipped. No answer to assess.";
        return (
          <details className="border-t border-edge py-2" key={answer.id}>
            <summary className="cursor-pointer py-1 font-semibold text-ink">
              {i + 1}. {question.competency || "Question"}{question.questionType === "follow_up" && " · Follow-up"}{skipped && " · Skipped"}
            </summary>
            <p className="my-2 font-semibold">{question.content}</p>
            {skipped ? <p className="text-body">Try this question again in your next practice session.</p> : (
              <>
                <p className="whitespace-pre-wrap rounded-xl bg-sand p-3 text-ink">{answer.content}</p>
                {answer.codeSubmission && <pre className="mt-2 max-h-48 overflow-auto rounded-xl bg-sand p-3 text-ink">{answer.codeSubmission.code}</pre>}
                <p className="mt-2 text-body">{answer.codeSubmission
                  ? "Which edge case could break this solution? Walk through the expected result."
                  : "What action did you choose, why did it fit the situation, and how would you check the result?"}</p>
              </>
            )}
          </details>
        );
      })}
    </details>
  );
}
