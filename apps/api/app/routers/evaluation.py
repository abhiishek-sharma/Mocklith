"""REST endpoint for generating structured post-interview evaluation reports."""

from fastapi import APIRouter, Depends, HTTPException, status

from app.core.security import enforce_rate_limit
from app.evaluation.schemas import GenerateReportRequest, GenerateReportResponse
from app.evaluation.service import generate_interview_report
from app.providers.adapters import ProviderError

router = APIRouter(prefix="/api/v1/evaluation", tags=["evaluation"])


@router.post(
    "/report",
    response_model=GenerateReportResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def create_evaluation_report(payload: GenerateReportRequest) -> GenerateReportResponse:
    """Generate a competency-anchored evaluation report for a completed interview session."""
    try:
        return await generate_interview_report(payload)
    except ProviderError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"[{exc.category}] {exc}",
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
