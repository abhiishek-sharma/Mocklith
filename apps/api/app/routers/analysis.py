"""REST routes for document upload extraction, JD analysis, and candidate profile processing."""

import math
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pydantic import BaseModel

from app.analysis.github import GitHubError, GitHubImportRequest, import_github
from app.analysis.resume_review import ResumeReviewRequest, review_resume
from app.analysis.schemas import (
    AnalyzeJDRequest,
    AnalyzeJDResponse,
    AnalyzeProfileRequest,
    AnalyzeProfileResponse,
    AnalyzeResumeRequest,
    AnalyzeResumeResponse,
    DiscoveryQuestionOutput,
    DiscoveryQuestionRequest,
)
from app.analysis.service import (
    analyze_job_description,
    analyze_resume,
    build_candidate_profile,
    generate_discovery_question,
)
from app.core.security import enforce_rate_limit
from app.documents.extractor import extract_text_from_upload
from app.providers.adapters import ProviderError
from app.providers.schemas import ProviderInvocationMeta

router = APIRouter(prefix="/api/v1/analysis", tags=["analysis"])


@router.post("/github", dependencies=[Depends(enforce_rate_limit)])
async def github_snapshot(payload: GitHubImportRequest) -> dict:
    try:
        return await import_github(payload)
    except GitHubError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/resume/review", dependencies=[Depends(enforce_rate_limit)])
async def resume_review(payload: ResumeReviewRequest) -> dict:
    try:
        return await review_resume(payload)
    except ProviderError as exc:
        if exc.status_code == 503:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        if exc.category == "rate_limit":
            headers = None
            detail = "Your AI provider reached its rate limit. Try again in a moment."
            if exc.retry_after_seconds is not None:
                seconds = math.ceil(exc.retry_after_seconds)
                headers = {"Retry-After": str(seconds)}
                detail = f"Your AI provider reached its rate limit. Try again in {seconds} seconds."
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=detail, headers=headers
            ) from exc
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


class DocumentExtractResponse(BaseModel):
    source_type: str
    filename: str
    char_count: int
    text: str


class DiscoveryQuestionResponse(BaseModel):
    output: DiscoveryQuestionOutput
    meta: ProviderInvocationMeta


@router.post("/extract-document", response_model=DocumentExtractResponse)
async def extract_document(
    file: Annotated[UploadFile, File(...)],
) -> DocumentExtractResponse:
    """Validate and extract normalized plain text from PDF, DOCX, or TXT upload."""
    source_type, text = await extract_text_from_upload(file)
    return DocumentExtractResponse(
        source_type=source_type,
        filename=file.filename or "document",
        char_count=len(text),
        text=text,
    )


@router.post(
    "/jd",
    response_model=AnalyzeJDResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def analyze_jd(payload: AnalyzeJDRequest) -> AnalyzeJDResponse:
    """Analyze a job description into structured competencies and requirements."""
    try:
        return await analyze_job_description(payload)
    except (ProviderError, ValueError) as exc:
        if isinstance(exc, ProviderError) and exc.status_code == 503:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post(
    "/resume",
    response_model=AnalyzeResumeResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def analyze_resume_for_interview(payload: AnalyzeResumeRequest) -> AnalyzeResumeResponse:
    try:
        return await analyze_resume(payload)
    except (ProviderError, ValueError) as exc:
        if isinstance(exc, ProviderError) and exc.status_code == 503:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post(
    "/profile",
    response_model=AnalyzeProfileResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def analyze_profile(payload: AnalyzeProfileRequest) -> AnalyzeProfileResponse:
    """Structure a candidate profile without fabricating unsupported experience."""
    try:
        return await build_candidate_profile(payload)
    except (ProviderError, ValueError) as exc:
        if isinstance(exc, ProviderError) and exc.status_code == 503:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post(
    "/profile/discovery-question",
    response_model=DiscoveryQuestionResponse,
    dependencies=[Depends(enforce_rate_limit)],
)
async def profile_discovery_question(
    payload: DiscoveryQuestionRequest,
) -> DiscoveryQuestionResponse:
    """Generate a targeted conversational discovery question for candidate onboarding."""
    try:
        output, meta = await generate_discovery_question(payload)
        return DiscoveryQuestionResponse(output=output, meta=meta)  # type: ignore[arg-type]
    except (ProviderError, ValueError) as exc:
        if isinstance(exc, ProviderError) and exc.status_code == 503:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
