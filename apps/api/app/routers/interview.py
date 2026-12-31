"""REST and SSE streaming endpoints for interview planning and adaptive interview turns."""

import asyncio
import json
from collections.abc import AsyncIterator

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.core.config import get_settings
from app.core.security import enforce_rate_limit
from app.evaluation.compact import grade_item
from app.evaluation.incremental import eligible
from app.interview.engine import assess_answer, start_interview, submit_candidate_turn
from app.interview.planner import generate_interview_plan
from app.interview.schemas import (
    AnswerAssessmentOutput,
    CreatePlanRequest,
    CreatePlanResponse,
    InterviewStatePayload,
    InterviewTurnResponse,
    StartInterviewRequest,
    SubmitTurnRequest,
)
from app.providers import workers_ai
from app.providers.adapters import ProviderError


async def interview_rate_limit(request: Request) -> None:
    # The check only updates local counters. Avoid a thread hop on every turn.
    enforce_rate_limit(request)


router = APIRouter(prefix="/api/v1/interview", tags=["interview"])

HEARTBEAT_SECONDS = 15.0
REVIEW_WAIT_SECONDS = 20


@router.get("/capabilities")
def capabilities() -> dict[str, bool]:
    return {"cloud_followups": workers_ai.available()}


@router.post(
    "/plan",
    response_model=CreatePlanResponse,
    dependencies=[Depends(interview_rate_limit)],
)
async def create_interview_plan(payload: CreatePlanRequest) -> CreatePlanResponse:
    """Generate a tailored multi-stage interview plan."""
    try:
        return await generate_interview_plan(payload)
    except (ProviderError, ValueError) as exc:
        if isinstance(exc, ProviderError) and exc.status_code == 503:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post(
    "/start",
    response_model=InterviewTurnResponse,
    dependencies=[Depends(interview_rate_limit)],
)
async def start_interview_session(payload: StartInterviewRequest) -> InterviewTurnResponse:
    """Start an interview session and produce the opening question."""
    try:
        return await start_interview(payload)
    except ProviderError as exc:
        raise HTTPException(
            status_code=503 if exc.status_code == 503 else status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


class ReviewRequest(BaseModel):
    state: InterviewStatePayload


@router.post("/assessment", dependencies=[Depends(interview_rate_limit)])
async def review_latest_answer(payload: ReviewRequest, request: Request) -> AnswerAssessmentOutput:
    state = payload.state
    index = next(
        (i for i in reversed(range(len(state.turns))) if state.turns[i].role == "candidate"), 0
    )
    if not index or state.turns[index - 1].role != "interviewer" or state.turns[index].skipped:
        raise HTTPException(status_code=400, detail="Answer an interview question first.")
    question, answer = state.turns[index - 1 : index + 1]
    state.current_question = question.content
    state.current_competency = question.competency or answer.competency or "General"
    state.current_difficulty = question.difficulty or state.current_difficulty
    # The active task can already belong to a different question.
    state.active_coding_task = None
    try:
        book = getattr(request.app.state, "answer_grades", None)
        if (
            get_settings().mocklith_incremental_grading
            and book is not None
            and eligible(question, answer, answer.content)
            and not any(
                t.code_submission or t.question_type == "coding" for t in state.turns[:index]
            )
        ):
            previous = None
            if index >= 3:
                prior_q, prior_a = state.turns[index - 3 : index - 1]
                if prior_q.role == "interviewer" and prior_a.role == "candidate":
                    previous = (prior_q, prior_a, prior_a.content)
            # Optional feedback should never hold up the next answer. The shared
            # task is shielded, so the report or a subsequent review can reuse it.
            async with asyncio.timeout(
                min(REVIEW_WAIT_SECONDS, get_settings().mocklith_assessment_seconds)
            ):
                mark, _ = await grade_item(
                    book,
                    state.id,
                    state.jd_analysis.job_title,
                    (question, answer, answer.content),
                    previous,
                )
            return AnswerAssessmentOutput(
                evidence_strength={
                    "excellent": "strong",
                    "good": "strong",
                    "partial": "partial",
                    "incorrect": "weak",
                    "off_topic": "none",
                }[mark.quality],
                evidence_summary=mark.feedback,
                gaps_detected=[mark.next_step],
                score_hint=mark.score,
                off_topic=mark.quality == "off_topic",
            )
        assessment, _ = await assess_answer(
            SubmitTurnRequest(
                state=state,
                provider_configs=[],
                candidate_answer=answer.content,
                code_submission=answer.code_submission,
            )
        )
        return assessment
    except TimeoutError as exc:
        raise HTTPException(
            status_code=503,
            detail="The review is still running. Keep practicing or try again shortly.",
        ) from exc
    except ProviderError as exc:
        raise HTTPException(
            status_code=503, detail="Answer review is unavailable. Try again shortly."
        ) from exc


async def _accept_answer(payload: SubmitTurnRequest, request: Request) -> InterviewTurnResponse:
    result = await submit_candidate_turn(payload)
    if (
        get_settings().mocklith_incremental_grading
        and not payload.provider_configs
        and not payload.skip_question
        and not payload.code_submission
        and payload.candidate_answer.strip()
    ):
        book = getattr(request.app.state, "answer_grades", None)
        if book is not None:
            book.prime(result.state)
    return result


@router.post(
    "/turn",
    response_model=InterviewTurnResponse,
    dependencies=[Depends(interview_rate_limit)],
)
async def process_interview_turn(
    payload: SubmitTurnRequest, request: Request
) -> InterviewTurnResponse:
    """Process one candidate answer and transition to follow-up, next question, or completion."""
    try:
        return await _accept_answer(payload, request)
    except ProviderError as exc:
        raise HTTPException(
            status_code=503 if exc.status_code == 503 else status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post(
    "/turn/stream",
    dependencies=[Depends(interview_rate_limit)],
)
async def stream_interview_turn(payload: SubmitTurnRequest, request: Request) -> StreamingResponse:
    """Stream the adaptive interviewer's response and emit the updated structured state."""

    async def event_stream() -> AsyncIterator[str]:
        turn = asyncio.create_task(_accept_answer(payload, request))
        try:
            # A slow model stays silent for minutes, and proxies close connections that do.
            while not (await asyncio.wait({turn}, timeout=HEARTBEAT_SECONDS))[0]:
                yield ": waiting\n\n"
            result = turn.result()
            words = (
                result.interviewer_message.split(" ")
                if payload.provider_configs
                else [result.interviewer_message]
            )
            pause = min(0.01, 1 / len(words))
            for idx, word in enumerate(words):
                chunk = word if idx == 0 else f" {word}"
                yield f"event: token\ndata: {json.dumps({'text': chunk})}\n\n"
                if payload.provider_configs:
                    await asyncio.sleep(pause)
            yield f"event: state\ndata: {result.model_dump_json()}\n\n"
            yield "event: done\ndata: {}\n\n"
        except ProviderError as exc:
            err_payload = json.dumps({"category": exc.category, "detail": str(exc)})
            yield f"event: error\ndata: {err_payload}\n\n"
        except ValueError as exc:
            err_payload = json.dumps({"category": "bad_request", "detail": str(exc)})
            yield f"event: error\ndata: {err_payload}\n\n"
        finally:
            # The candidate may have left, and the model call costs them money.
            turn.cancel()

    return StreamingResponse(event_stream(), media_type="text/event-stream")
