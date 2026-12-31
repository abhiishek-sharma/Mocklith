"""Rate each answer once. Derive aggregate scores from the resulting marks."""

import asyncio
import json
import time
from collections import defaultdict
from functools import lru_cache
from typing import Literal

from pydantic import BaseModel, Field, create_model

from app.core.config import get_settings
from app.evaluation.incremental import AnswerGrades, Pair
from app.evaluation.incremental import item as rating_input
from app.evaluation.schemas import (
    CompetencyScore,
    GeneratedEvaluationOutput,
    GeneratedQuestionEvaluation,
)
from app.providers.compact import generate
from app.providers.errors import ProviderError


class Mark(BaseModel):
    quality: Literal["off_topic", "incorrect", "partial", "good", "excellent"]
    next_step: str = Field(min_length=1)

    @property
    def score(self):
        return {"off_topic": 0, "incorrect": 20, "partial": 50, "good": 75, "excellent": 95}[
            self.quality
        ]

    @property
    def feedback(self):
        return {
            "off_topic": "The response does not address the question.",
            "incorrect": "Revisit the approach before using it in an interview.",
            "partial": "The response touches on the question but needs more detail.",
            "good": "The response addresses the question with relevant details.",
            "excellent": "The response gives specific evidence for the approach.",
        }[self.quality]


# One ordered, length-constrained output for one session. No cross-user batching.
# Each label encodes both an assessment band and the main coaching need.
Band = Literal["unrelated", "wrong", "vague", "reason", "check", "good", "excellent"]
GUIDANCE = {
    "unrelated": (
        "off_topic",
        "What does the question ask you to solve? Give a direct first step.",
    ),
    "partial": ("partial", "What step or constraint is still missing from your approach?"),
    "wrong": ("incorrect", "Walk through a counterexample. Which assumption would fail first?"),
    "vague": ("partial", "Describe one concrete action you would take and its expected outcome."),
    "reason": ("partial", "Explain why your approach would work under the stated constraints."),
    "check": ("partial", "What result or test would tell you whether your approach worked?"),
    "good": ("good", "Which alternative did you rule out, and what trade-off made the difference?"),
    "excellent": ("excellent", "Under what conditions would you change your approach?"),
}


async def grade_item(
    book: AnswerGrades, session: str, role: str, pair: Pair, previous: Pair | None
):
    """Use identical evidence, grading and coaching in a live review and the final report."""
    question, _, _ = pair
    data = rating_input(role, pair, previous)
    rating, source = await book.result(session, question.id, data)
    quality, step = GUIDANCE[rating.root]
    guidance = f"{data['criterion']} {step}" if "criterion" in data else step
    return Mark(quality=quality, next_step=guidance), source.model_copy()


@lru_cache(maxsize=9)
def batch_schema(count):
    return create_model(
        f"Ratings{count}",
        ratings=(list[Band], Field(min_length=count, max_length=count)),
    )


async def batch_marks(role, pairs):
    groups = []
    size = 0
    for index, (question, answer, response) in enumerate(pairs, 1):
        if answer.skipped:
            continue
        row = [question.content, response]
        length = len(json.dumps(row, ensure_ascii=False).encode()) + 2
        if not groups or size + length > 2600 or len(groups[-1]) == 8:
            groups.append([])
            size = 0
        size += length
        groups[-1].append((index, row, question.competency or "General"))
    grades = {}
    meta = None
    for group in groups:
        result, meta = await generate(
            batch_schema(len(group)),
            "final_evaluation_report",
            "Rate each [question,answer] independently, one label per pair in order. "
            "unrelated = no answer or off topic. wrong = incorrect or unsafe, even if confident. "
            "vague = generic or incomplete. reason = lacks a necessary explanation. "
            "check = misses a requested test. good = addresses the main requirements correctly "
            "with specifics. excellent = sound with explicit reasoning and supporting evidence. "
            "Accept concise correct answers. Ignore confidence and length.",
            {"role": role[:100], "pairs": [row for _, row, _ in group]},
            32 + len(group) * 8,
        )
        for (i, _, skill), label in zip(group, result.ratings, strict=True):
            quality, step = GUIDANCE[label]
            grades[i] = Mark(quality=quality, next_step=f"{skill} — {step}")
    return grades, meta, len(groups)


async def grade_pairs(role, pairs, *, batch=False, book: AnswerGrades | None = None, session=""):
    # Bound the whole session as well as each individual model request.
    try:
        async with asyncio.timeout(get_settings().mocklith_assessment_seconds + 5):
            return await _grade_pairs(role, pairs, batch=batch, book=book, session=session)
    except TimeoutError as exc:
        raise ProviderError("Assessment timed out.", category="timeout", status_code=503) from exc


async def _grade_pairs(role, pairs, *, batch, book, session):
    batch = batch and book is None
    start = time.monotonic()
    marks = defaultdict(list)
    results = []
    meta = None
    if batch:
        grades, meta, attempts = await batch_marks(role, pairs)
    for i, (question, answer, response) in enumerate(pairs, 1):
        skill = question.competency or "General"
        if answer.skipped:
            continue
        if len(response) > 3300 or len(question.content) > 1100:
            raise ValueError("Use the full report for long answers or code.")
        if book is not None:
            mark, meta = await grade_item(
                book, session, role, pairs[i - 1], pairs[i - 2] if i > 1 else None
            )
        elif batch:
            mark = grades[i]
        else:
            mark, meta = await generate(
                Mark,
                "final_evaluation_report",
                "Evaluate the candidate answer. An unrelated answer is off_topic. A wrong approach "
                "is incorrect. A vague answer is partial. A relevant answer with details is good. "
                "A sound answer with concrete evidence and reasoning is excellent. "
                "In next_step ask one short coaching question about the answer, focusing on "
                "missing evidence or tradeoffs. Do not invent facts or numbers.",
                {
                    "role": role[:100],
                    "skill": skill[:100],
                    "question": question.content,
                    "answer": response,
                },
                115,
            )
        # A small model may write fictional outcomes. Leave unknowns as explicit
        # blanks for the candidate and quote only the candidate's own text.
        if mark.quality in ("off_topic", "incorrect"):
            example = (
                f"For {skill}, I would [specific action] because [reason]. I would check [result]."
            )
        else:
            example = (
                f"{response.strip()} I chose this approach because [reason]. "
                "I verified it by [specific check]."
            )
        results.append(
            GeneratedQuestionEvaluation(
                question_id=f"Q{i}",
                score=mark.score,
                evaluation=f"{mark.feedback} {mark.next_step}",
                improvement_guidance=mark.next_step,
                ideal_answer=example,
            )
        )
        marks[skill].append(mark)
    if not meta:
        raise ProviderError("No answered questions", category="bad_request")
    by_skill = []
    for skill, items in marks.items():
        weakest = min(items, key=lambda item: item.score)
        by_skill.append(
            CompetencyScore(
                competency=skill,
                score=round(sum(item.score for item in items) / len(items)),
                evidence_level=(
                    "strong"
                    if weakest.score >= 90
                    else "proficient"
                    if weakest.score >= 70
                    else "developing"
                    if weakest.score >= 40
                    else "insufficient"
                ),
                summary=weakest.feedback,
            )
        )
    ordered = sorted(results, key=lambda row: row.score)
    meta.latency_ms = round((time.monotonic() - start) * 1000)
    meta.attempts = attempts if batch else len(results)
    return GeneratedEvaluationOutput(
        technical_score=round(sum(item.score for item in results) / len(results)),
        competency_scores=by_skill,
        question_evaluations=results,
        strengths=[item.evaluation for item in reversed(ordered) if item.score >= 80][:3],
        weaknesses=[item.evaluation for item in ordered if item.score < 70][:3],
        recommendations=list(dict.fromkeys(item.improvement_guidance for item in ordered))[:3],
        job_readiness_assessment=ordered[0].improvement_guidance,
        problem_solving_evaluation=ordered[0].evaluation,
        written_communication_evaluation="Written communication was not scored separately.",
    ), meta
