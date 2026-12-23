"""REST and SSE streaming endpoints for interview planning and adaptive interview turns."""

import asyncio
import json
from collections.abc import AsyncIterator

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse

from app.core.security import enforce_rate_limit
from app.interview.engine import start_interview, submit_candidate_turn
from app.interview.planner import generate_interview_plan
from app.interview.schemas import (
    CreatePlanRequest,
    CreatePlanResponse,
    InterviewTurnResponse,
    StartInterviewRequest,
    SubmitTurnRequest,
)
from app.providers.adapters import ProviderError

router = APIRouter(prefix="/api/v1/interview", tags=["interview"])

HEARTBEAT_SECONDS = 15.0


@router.post(
    "/plan",
    response_model=CreatePlanResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def create_interview_plan(payload: CreatePlanRequest) -> CreatePlanResponse:
    """Generate a tailored multi-stage interview plan."""
    try:
        return await generate_interview_plan(payload)
    except (ProviderError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post(
    "/start",
    response_model=InterviewTurnResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def start_interview_session(payload: StartInterviewRequest) -> InterviewTurnResponse:
    """Start an interview session and produce the opening question."""
    try:
        return await start_interview(payload)
    except ProviderError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"[{exc.category}] {exc}",
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post(
    "/turn",
    response_model=InterviewTurnResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def process_interview_turn(payload: SubmitTurnRequest) -> InterviewTurnResponse:
    """Process one candidate answer and transition to follow-up, next question, or completion."""
    try:
        return await submit_candidate_turn(payload)
    except ProviderError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"[{exc.category}] {exc}",
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post(
    "/turn/stream",
    dependencies=[Depends(enforce_rate_limit)],
)
async def stream_interview_turn(payload: SubmitTurnRequest) -> StreamingResponse:
    """Stream the adaptive interviewer's response and emit the updated structured state."""

    async def event_stream() -> AsyncIterator[str]:
        turn = asyncio.create_task(submit_candidate_turn(payload))
        try:
            # A slow model stays silent for minutes, and proxies close connections that do.
            while not (await asyncio.wait({turn}, timeout=HEARTBEAT_SECONDS))[0]:
                yield ": waiting\n\n"
            result = turn.result()
            words = result.interviewer_message.split(" ")
            pause = min(0.01, 1 / len(words))
            for idx, word in enumerate(words):
                chunk = word if idx == 0 else f" {word}"
                yield f"event: token\ndata: {json.dumps({'text': chunk})}\n\n"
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
